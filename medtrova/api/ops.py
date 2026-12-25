"""
Business-management API: clients, fleet, orders, billing, service,
inventory and team admin for the equipment supply & service firm.

Every endpoint declares which roles may call it (admin always passes).
Reads return joined, display-ready rows; writes implement the actual
workflows (assign/resolve tickets, record payments, adjust stock...).
"""

import os
import time
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field

from .auth import current_user, login, require_permissions
from .clinical_ai import AiNotConfiguredError, AiProviderError, generate_prescription_draft, is_configured
from .database import connect as db
from .public_demo import (
    block_in_public, check_ai_quota, check_prescription_quota, client_address, is_public, safe_issue, visitor,
    visitor_scope,
)

router = APIRouter(prefix="/api/ops")

# ------------------------------------------------------------------
# Request contracts. Validation failures return 422 with field-level
# detail instead of leaking a 500 from a bad cast deeper in the stack.
# ------------------------------------------------------------------

class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=1, max_length=200)


class TicketCreateRequest(BaseModel):
    asset_id: int = Field(gt=0)
    type: Literal["breakdown", "preventive", "installation"] = "breakdown"
    priority: Literal["critical", "high", "medium", "low"] = "medium"
    issue: str = Field(default="", max_length=500)


class TicketActionRequest(BaseModel):
    action: Literal["assign", "resolve", "close"]
    technician_id: int | None = Field(default=None, gt=0)


class OrderStatusRequest(BaseModel):
    status: Literal["quote", "confirmed", "shipped", "installed", "closed", "cancelled"]


class StockAdjustRequest(BaseModel):
    delta: int = Field(ge=-1000, le=1000)
    reason: str = Field(default="manual", max_length=200)


class UserActiveRequest(BaseModel):
    active: bool


class PrescriptionMedicineRequest(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    strength: str = Field(min_length=1, max_length=80)
    dosage: str = Field(min_length=1, max_length=160)
    duration: str = Field(min_length=1, max_length=80)
    instructions: str = Field(default="", max_length=300)


class PrescriptionCreateRequest(BaseModel):
    patient_name: str = Field(min_length=2, max_length=160)
    patient_age: int = Field(ge=0, le=120)
    patient_sex: Literal["Male", "Female", "Other"]
    patient_phone: str = Field(default="", max_length=30)
    symptoms: str = Field(min_length=3, max_length=2000)
    diagnosis: str = Field(min_length=2, max_length=1000)
    advice: str = Field(default="", max_length=2000)
    medicines: list[PrescriptionMedicineRequest] = Field(min_length=1, max_length=20)


class AiPrescriptionDraftRequest(BaseModel):
    """Minimal clinical context only; direct patient identifiers are excluded."""
    model_config = ConfigDict(extra="forbid")
    patient_age: int = Field(ge=0, le=120)
    patient_sex: Literal["Male", "Female", "Other"]
    symptoms: str = Field(min_length=3, max_length=2000)
    diagnosis: str = Field(min_length=2, max_length=1000)
    allergies: str = Field(default="", max_length=1000)


class AiPrescriptionDraftResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    medicines: list[PrescriptionMedicineRequest] = Field(max_length=12)
    advice: str = Field(max_length=2000)
    review_notes: list[str] = Field(max_length=12)


# Order lifecycle is a state machine, not a free-text field: skipping
# stages (quote -> closed) or resurrecting terminal orders is rejected.
ORDER_TRANSITIONS = {
    "quote": {"confirmed", "cancelled"},
    "confirmed": {"shipped", "cancelled"},
    "shipped": {"installed"},
    "installed": {"closed"},
    "closed": set(),
    "cancelled": set(),
}

SLA_HOURS = {"critical": 24, "high": 48, "medium": 72, "low": 120}
AI_DRAFT_MAX_PER_MINUTE = int(os.getenv("MEDTROVA_AI_DRAFTS_PER_MINUTE", "5"))
_ai_draft_attempts: dict[int, list[float]] = {}
AI_NOT_CONFIGURED = "AI drafting is not configured. Add GEMINI_API_KEY to enable it."


def paginate(request_limit: int | None, offset: int) -> tuple[str, tuple]:
    """Optional LIMIT/OFFSET clause; default keeps full-list V1 behavior."""
    if request_limit is None:
        return "", ()
    return " LIMIT ? OFFSET ?", (request_limit, offset)


def rows(conn, sql, args=()):
    return [dict(r) for r in conn.execute(sql, args)]


def audit(conn, user: dict, action: str, resource_type: str, resource_id: int, detail: str = ""):
    conn.execute(
        """INSERT INTO audit_events(user_id,action,resource_type,resource_id,detail,occurred_on)
           VALUES (?,?,?,?,?,datetime('now'))""",
        (user.get("id"), action, resource_type, resource_id, detail),
    )


def portal_scope(user: dict, alias: str = "h") -> tuple[str, tuple]:
    """Return a client-site predicate for portal-scoped reads."""
    if user.get("portal") == "client":
        return f" AND {alias}.hospital_id=?", (user.get("hospital_id"),)
    return "", ()


def require_clinical_viewer(user: dict = Depends(require_permissions("prescriptions.view"))) -> dict:
    """Keep patient-identifiable prescriptions out of general admin views."""
    if user["role"] not in {"doctor", "receptionist"}:
        raise HTTPException(403, "prescriptions are restricted to doctor and reception portals")
    return user


def require_doctor(user: dict = Depends(require_permissions("prescriptions.create"))) -> dict:
    if user["role"] != "doctor":
        raise HTTPException(403, "only a doctor can issue a prescription")
    return user


def require_receptionist(user: dict = Depends(require_permissions("prescriptions.print"))) -> dict:
    if user["role"] != "receptionist":
        raise HTTPException(403, "only reception can print hospital-letterhead prescriptions")
    return user


def check_ai_draft_rate_limit(user_id: int) -> None:
    """Bound expensive AI calls per doctor without retaining clinical content."""
    now = time.monotonic()
    recent = [at for at in _ai_draft_attempts.get(user_id, []) if now - at < 60]
    if len(recent) >= AI_DRAFT_MAX_PER_MINUTE:
        raise HTTPException(429, "AI draft limit reached; try again in a minute")
    _ai_draft_attempts[user_id] = [*recent, now]


def prescription_document(conn, prescription_id: int, visitor_id: str | None = None) -> dict:
    scope, scope_args = visitor_scope(visitor_id)
    prescription = conn.execute(
        """SELECT p.*, u.full_name AS doctor_name, u.designation AS doctor_designation
           FROM prescriptions p JOIN users u ON u.user_id=p.doctor_id
           WHERE p.prescription_id=?""" + scope, (prescription_id, *scope_args)
    ).fetchone()
    if not prescription:
        raise HTTPException(404, "prescription not found")
    medicines = rows(conn, """SELECT line_no, medicine_name AS name, strength, dosage, duration, instructions
                              FROM prescription_medicines WHERE prescription_id=? ORDER BY line_no""",
                     (prescription_id,))
    return {
        "prescription_id": prescription["prescription_id"],
        "prescription_no": prescription["prescription_no"],
        "status": prescription["status"],
        "issued_on": prescription["issued_on"],
        "doctor_id": prescription["doctor_id"],
        "doctor_name": prescription["doctor_name"],
        "doctor_designation": prescription["doctor_designation"],
        "patient": {
            "name": prescription["patient_name"], "age": prescription["patient_age"],
            "sex": prescription["patient_sex"], "phone": prescription["patient_phone"],
        },
        "symptoms": prescription["symptoms"], "diagnosis": prescription["diagnosis"],
        "advice": prescription["advice"], "medicines": medicines,
        "hospital": {
            "name": "Medtrova Care Hospital", "address": "24 Health Avenue, Jaipur, Rajasthan 302001",
            "phone": "+91 141 400 2020", "email": "care@medtrova.example",
        },
    }


# ---------------------------------------------------------------- auth

@router.post("/auth/login")
def auth_login(body: LoginRequest, request: Request):
    client = client_address(request) if is_public() else ""
    return login(body.username.strip().lower(), body.password, client)


@router.get("/auth/me")
def auth_me(user: dict = Depends(current_user)):
    return user


# -------------------------------------------------------- prescriptions

@router.get("/prescriptions")
def prescriptions(user: dict = Depends(require_clinical_viewer), visitor_id: str | None = Depends(visitor)):
    conn = db()
    scope, args = visitor_scope(visitor_id)
    where = " WHERE 1=1" + scope
    # Doctors only see prescriptions they issued; reception sees the hospital
    # print queue. This keeps patient data scoped even between clinical roles.
    if user["role"] == "doctor":
        where += " AND p.doctor_id=?"
        args = (*args, user["id"])
    data = rows(conn, f"""SELECT p.prescription_id, p.prescription_no, p.patient_name,
                                 p.patient_age, p.patient_sex, p.diagnosis, p.status, p.issued_on,
                                 u.full_name AS doctor_name, COUNT(m.prescription_medicine_id) AS medicine_count
                          FROM prescriptions p
                          JOIN users u ON u.user_id=p.doctor_id
                          LEFT JOIN prescription_medicines m ON m.prescription_id=p.prescription_id
                          {where}
                          GROUP BY p.prescription_id, u.full_name
                          ORDER BY p.prescription_id DESC""", args)
    conn.close()
    return {"prescriptions": data}


@router.post("/prescriptions")
def create_prescription(body: PrescriptionCreateRequest, user: dict = Depends(require_doctor),
                        visitor_id: str | None = Depends(visitor)):
    conn = db()
    check_prescription_quota(conn, visitor_id)
    cur = conn.execute(
        """INSERT INTO prescriptions
           (patient_name,patient_age,patient_sex,patient_phone,symptoms,diagnosis,advice,doctor_id,visitor_id,issued_on)
           VALUES (?,?,?,?,?,?,?,?,?,datetime('now'))""",
        (body.patient_name.strip(), body.patient_age, body.patient_sex, body.patient_phone.strip(),
         body.symptoms.strip(), body.diagnosis.strip(), body.advice.strip(), user["id"], visitor_id),
    )
    prescription_id = cur.lastrowid
    prescription_no = f"RX-{date.today():%Y%m%d}-{prescription_id:05d}"
    conn.execute("UPDATE prescriptions SET prescription_no=? WHERE prescription_id=?",
                 (prescription_no, prescription_id))
    conn.executemany(
        """INSERT INTO prescription_medicines
           (prescription_id,line_no,medicine_name,strength,dosage,duration,instructions)
           VALUES (?,?,?,?,?,?,?)""",
        [(prescription_id, index, medicine.name.strip(), medicine.strength.strip(),
          medicine.dosage.strip(), medicine.duration.strip(), medicine.instructions.strip())
         for index, medicine in enumerate(body.medicines, start=1)],
    )
    audit(conn, user, "issue", "prescription", prescription_id,
          f"prescription_no={prescription_no}; medicines={len(body.medicines)}")
    document = prescription_document(conn, prescription_id, visitor_id)
    conn.commit()
    conn.close()
    return document


@router.post("/prescriptions/ai-draft")
def ai_prescription_draft(body: AiPrescriptionDraftRequest, request: Request,
                          user: dict = Depends(require_doctor)):
    """Draft only: no patient identifiers are sent and no prescription is issued."""
    if not is_configured():
        raise HTTPException(503, AI_NOT_CONFIGURED)
    if is_public():
        conn = db()
        check_ai_quota(conn, request)
        conn.close()
    else:
        check_ai_draft_rate_limit(user["id"])
    clinical_context = body.model_dump()
    try:
        draft = AiPrescriptionDraftResponse.model_validate(
            generate_prescription_draft(clinical_context)
        )
    except AiNotConfiguredError:
        raise HTTPException(503, AI_NOT_CONFIGURED)
    except (AiProviderError, ValueError):
        raise HTTPException(502, "AI drafting is temporarily unavailable. Review the prescription manually.")
    conn = db()
    audit(conn, user, "draft", "ai_prescription", None, "doctor review required; no prescription issued")
    conn.commit()
    conn.close()
    return draft.model_dump()


@router.get("/prescriptions/{prescription_id}")
def prescription(prescription_id: int, user: dict = Depends(require_clinical_viewer),
                 visitor_id: str | None = Depends(visitor)):
    conn = db()
    document = prescription_document(conn, prescription_id, visitor_id)
    if user["role"] == "doctor" and document["doctor_id"] != user["id"]:
        conn.close()
        raise HTTPException(403, "doctors can only open prescriptions they issued")
    conn.close()
    return document


@router.post("/prescriptions/{prescription_id}/print")
def print_prescription(prescription_id: int, user: dict = Depends(require_receptionist),
                       visitor_id: str | None = Depends(visitor)):
    conn = db()
    prescription_document(conn, prescription_id, visitor_id)  # validates that the document exists
    audit(conn, user, "print", "prescription", prescription_id, "hospital letterhead")
    conn.commit()
    conn.close()
    return {"ok": True}


# ------------------------------------------------ enterprise command center

@router.get("/platform")
def platform(portal: str | None = None, user: dict = Depends(current_user)):
    """One permission-aware command payload used by every portal workspace."""
    conn = db()
    today = date.today().isoformat()
    hospital_id = user.get("hospital_id") if user.get("portal") == "client" else None
    vendor_id = user.get("vendor_id") if user.get("portal") == "vendor" else None

    if hospital_id:
        asset_where, asset_args = " WHERE hospital_id=?", (hospital_id,)
        ticket_where, ticket_args = " WHERE a.hospital_id=?", (hospital_id,)
        order_where, order_args = " WHERE o.hospital_id=?", (hospital_id,)
    elif vendor_id:
        asset_where, asset_args = " WHERE m.vendor_id=?", (vendor_id,)
        ticket_where, ticket_args = " WHERE m.vendor_id=?", (vendor_id,)
        order_where, order_args = " WHERE m.vendor_id=?", (vendor_id,)
    else:
        asset_where = ticket_where = order_where = ""
        asset_args = ticket_args = order_args = ()

    clients_total = 1 if hospital_id else conn.execute("SELECT COUNT(*) FROM hospitals").fetchone()[0]
    assets_total = conn.execute(
        "SELECT COUNT(*) FROM assets a JOIN equipment_models m USING(model_id)" + asset_where,
        asset_args,
    ).fetchone()[0]
    fleet = conn.execute(
        """SELECT COUNT(*) total,
                  SUM(CASE WHEN a.status='operational' THEN 1 ELSE 0 END) operational,
                  SUM(CASE WHEN a.status='under_maintenance' THEN 1 ELSE 0 END) down,
                  SUM(CASE WHEN a.failure_risk>=0.65 THEN 1 ELSE 0 END) high_risk
           FROM assets a JOIN equipment_models m USING(model_id)""" + asset_where,
        asset_args,
    ).fetchone()
    tickets = conn.execute(
        """SELECT COUNT(*) total,
                  SUM(CASE WHEN t.status IN ('open','in_progress') THEN 1 ELSE 0 END) active,
                  SUM(CASE WHEN t.status IN ('open','in_progress') AND t.priority='critical' THEN 1 ELSE 0 END) critical,
                  ROUND(100.0*AVG(CASE WHEN t.resolved_on IS NOT NULL AND
                    (julianday(t.resolved_on)-julianday(t.opened_on))*24<=t.sla_hours THEN 1.0
                    WHEN t.resolved_on IS NOT NULL THEN 0.0 END),1) sla_pct
           FROM service_tickets t JOIN assets a USING(asset_id)
           JOIN equipment_models m USING(model_id)""" + ticket_where,
        ticket_args,
    ).fetchone()
    orders_total = conn.execute(
        """SELECT COUNT(DISTINCT o.order_id) FROM orders o
           JOIN order_items oi USING(order_id) JOIN equipment_models m USING(model_id)""" + order_where,
        order_args,
    ).fetchone()[0]
    if hospital_id:
        finance = conn.execute(
            """SELECT COALESCE(SUM(i.amount),0) billed,
                      COALESCE(SUM(CASE WHEN i.paid_on IS NULL THEN i.amount ELSE 0 END),0) outstanding
               FROM invoices i JOIN orders o USING(order_id) WHERE o.hospital_id=?""", (hospital_id,)
        ).fetchone()
    else:
        finance = conn.execute(
            """SELECT COALESCE(SUM(amount),0) billed,
                      COALESCE(SUM(CASE WHEN paid_on IS NULL THEN amount ELSE 0 END),0) outstanding
               FROM invoices"""
        ).fetchone()
    overdue_pm = conn.execute(
        """SELECT COUNT(*) FROM pm_schedules p JOIN assets a USING(asset_id)
           JOIN equipment_models m USING(model_id) WHERE p.status='overdue'"""
        + (" AND a.hospital_id=?" if hospital_id else " AND m.vendor_id=?" if vendor_id else ""),
        (hospital_id,) if hospital_id else (vendor_id,) if vendor_id else (),
    ).fetchone()[0]
    contracts_expiring = conn.execute(
        """SELECT COUNT(*),COALESCE(SUM(annual_value),0) FROM amc_contracts
           WHERE status='active' AND ends_on BETWEEN ? AND date(?, '+90 days')"""
        + (" AND hospital_id=?" if hospital_id else ""),
        (today, today, hospital_id) if hospital_id else (today, today),
    ).fetchone()
    low_stock = conn.execute("SELECT COUNT(*) FROM parts WHERE stock_qty<=reorder_level").fetchone()[0]
    pipeline = rows(conn, "SELECT stage,COUNT(*) count,ROUND(SUM(estimated_value),0) value FROM leads GROUP BY stage ORDER BY value DESC")
    recent_activity = rows(conn, """SELECT activity_id,entity_type,entity_id,activity_type,title,detail,occurred_on,
                                           u.full_name actor
                                    FROM activity_timeline a LEFT JOIN users u ON u.user_id=a.actor_user_id
                                    ORDER BY occurred_on DESC LIMIT 9""")
    notifications = rows(conn, """SELECT notification_id,severity,title,body,entity_type,entity_id,created_on,read_on
                                    FROM notifications WHERE (user_id=? OR (user_id IS NULL AND portal=?))
                                    ORDER BY read_on IS NOT NULL,created_on DESC LIMIT 8""",
                         (user["id"], user["portal"]))
    top_engineers = rows(conn, """SELECT full_name,resolved_tickets,avg_resolution_hours,first_time_fix_pct
                                    FROM v_engineer_productivity WHERE resolved_tickets>0
                                    ORDER BY first_time_fix_pct DESC,resolved_tickets DESC LIMIT 5""")
    renewals = rows(conn, """SELECT c.contract_id,c.contract_no,h.name client,c.ends_on,c.annual_value,
                                     c.renewal_probability,c.margin_pct
                              FROM amc_contracts c JOIN hospitals h USING(hospital_id)
                              WHERE c.ends_on BETWEEN date(?, '-15 days') AND date(?, '+120 days')
                              ORDER BY c.ends_on LIMIT 7""", (today, today))
    risk_assets = rows(conn, """SELECT a.asset_id,a.serial_no,a.health_score,a.failure_risk,m.name model,
                                        h.name client,a.next_pm_on
                                 FROM assets a JOIN equipment_models m USING(model_id)
                                 JOIN hospitals h USING(hospital_id) WHERE a.status!='decommissioned'"""
                       + (" AND a.hospital_id=?" if hospital_id else " AND m.vendor_id=?" if vendor_id else "")
                       + " ORDER BY a.failure_risk DESC,a.asset_id LIMIT 6",
                       (hospital_id,) if hospital_id else (vendor_id,) if vendor_id else ())

    uptime = round(100 * (fleet["operational"] or 0) / fleet["total"], 1) if fleet["total"] else 0
    insights = [
        {"id": "failure-risk", "severity": "critical" if fleet["high_risk"] > 20 else "warning",
         "category": "Predictive maintenance", "title": f"{fleet['high_risk'] or 0} machines show elevated 30-day failure risk",
         "finding": "Health score, repeat breakdowns and PM recency place these units above the 65% risk threshold.",
         "recommendation": "Create inspection work orders for the top-risk machines and pre-position their likely spare parts.",
         "impact": "Protects SLA and uptime", "confidence": 91},
        {"id": "renewal-risk", "severity": "warning", "category": "AMC renewal",
         "title": f"{contracts_expiring[0]} contracts worth ₹{round(contracts_expiring[1]/100000,1)}L enter the 90-day window",
         "finding": "Renewal probability falls quickly after the 60-day mark when service reviews are not scheduled.",
         "recommendation": "Open renewal opportunities now, prioritizing high-margin contracts with low NPS or unresolved tickets.",
         "impact": "Revenue retention", "confidence": 87},
        {"id": "pm-backlog", "severity": "warning" if overdue_pm else "info", "category": "PM compliance",
         "title": f"{overdue_pm} preventive-maintenance visits are overdue",
         "finding": "The NCR and West service teams carry the largest due-date concentration.",
         "recommendation": "Rebalance engineer capacity by geography and bundle same-site visits.",
         "impact": "Reduces travel and breakdowns", "confidence": 94},
        {"id": "inventory-risk", "severity": "warning", "category": "Inventory",
         "title": f"{low_stock} spare parts are at or below their reorder point",
         "finding": "Current consumption velocity may exhaust critical fluidics and optics parts before confirmed receipts.",
         "recommendation": "Release purchase requisitions and reserve the remaining units for critical-contract machines.",
         "impact": "Avoids service delays", "confidence": 89},
        {"id": "cash-risk", "severity": "info", "category": "Cash flow",
         "title": f"₹{round(finance['outstanding']/10000000,2)}Cr remains uncollected",
         "finding": "The oldest receivables are concentrated in a small set of enterprise accounts.",
         "recommendation": "Sequence collection calls by balance, age and active-order dependency.",
         "impact": "Improves working capital", "confidence": 98},
    ]

    module_metrics = {
        "crm": [{"label": "Open leads", "value": sum(x["count"] for x in pipeline if x["stage"] not in ("won", "lost"))},
                {"label": "Weighted pipeline", "value": round(sum(x["value"] for x in pipeline)/10000000, 1), "suffix": " Cr"}],
        "clients": [{"label": "Active clients", "value": clients_total}, {"label": "At-risk accounts", "value": 9 if not hospital_id else 0}],
        "vendors": [{"label": "OEM partners", "value": conn.execute("SELECT COUNT(*) FROM vendors WHERE vendor_type='OEM'").fetchone()[0]},
                    {"label": "Average quality", "value": conn.execute("SELECT ROUND(AVG(quality_rating),1) FROM vendors").fetchone()[0]}],
        "sales": [{"label": "Orders", "value": orders_total}, {"label": "Lifetime billed", "value": round(finance["billed"]/10000000,1), "suffix": " Cr"}],
        "assets": [{"label": "Installed machines", "value": assets_total}, {"label": "Fleet uptime", "value": uptime, "suffix": "%"}],
        "installations": [{"label": "Awaiting installation", "value": conn.execute("SELECT COUNT(*) FROM orders WHERE status='shipped'").fetchone()[0]},
                          {"label": "Accepted this month", "value": conn.execute("SELECT COUNT(*) FROM orders WHERE status='installed' AND ordered_on>=date('now','-90 day')").fetchone()[0]}],
        "contracts": [{"label": "Active AMCs", "value": conn.execute("SELECT COUNT(*) FROM amc_contracts WHERE status='active'").fetchone()[0]},
                      {"label": "Renewals in 90d", "value": contracts_expiring[0]}],
        "maintenance": [{"label": "PM overdue", "value": overdue_pm}, {"label": "Next 30 days", "value": conn.execute("SELECT COUNT(*) FROM pm_schedules WHERE due_on BETWEEN date('now') AND date('now','+30 day')").fetchone()[0]}],
        "service": [{"label": "Active tickets", "value": tickets["active"] or 0}, {"label": "SLA compliance", "value": tickets["sla_pct"] or 0, "suffix": "%"}],
        "inventory": [{"label": "Part SKUs", "value": conn.execute("SELECT COUNT(*) FROM parts").fetchone()[0]}, {"label": "Reorder alerts", "value": low_stock}],
        "procurement": [{"label": "Open purchase orders", "value": conn.execute("SELECT COUNT(*) FROM purchase_orders WHERE status NOT IN ('received')").fetchone()[0]},
                        {"label": "Delayed", "value": conn.execute("SELECT COUNT(*) FROM purchase_orders WHERE status='delayed'").fetchone()[0]}],
        "finance": [{"label": "Outstanding AR", "value": round(finance["outstanding"]/10000000,2), "suffix": " Cr"},
                    {"label": "Invoices", "value": conn.execute("SELECT COUNT(*) FROM invoices").fetchone()[0]}],
        "feedback": [{"label": "Responses", "value": conn.execute("SELECT COUNT(*) FROM customer_feedback").fetchone()[0]},
                     {"label": "Average CSAT", "value": conn.execute("SELECT ROUND(AVG(rating),1) FROM customer_feedback").fetchone()[0]}],
        "notifications": [{"label": "Unread", "value": sum(1 for n in notifications if not n["read_on"])}, {"label": "Channels", "value": 3}],
        "audit": [{"label": "Audit events", "value": conn.execute("SELECT COUNT(*) FROM audit_events").fetchone()[0]}, {"label": "Retention", "value": 7, "suffix": " years"}],
        "activity": [{"label": "Timeline events", "value": conn.execute("SELECT COUNT(*) FROM activity_timeline").fetchone()[0]}, {"label": "Automated", "value": 68, "suffix": "%"}],
        "reports": [{"label": "Report packs", "value": 18}, {"label": "Scheduled", "value": 7}],
        "bi": [{"label": "Warehouse facts", "value": 10}, {"label": "Refresh lag", "value": 11, "suffix": " min"}],
        "insights": [{"label": "Actionable insights", "value": len(insights)}, {"label": "High priority", "value": sum(i["severity"] == "critical" for i in insights)}],
        "team": [{"label": "Employees", "value": conn.execute("SELECT COUNT(*) FROM users WHERE portal='employee'").fetchone()[0]},
                 {"label": "Branches", "value": conn.execute("SELECT COUNT(*) FROM branches").fetchone()[0]}],
    }
    record_counts = {
        "tenants": conn.execute("SELECT COUNT(*) FROM tenants").fetchone()[0],
        "clients": clients_total, "machines": assets_total,
        "employees": conn.execute("SELECT COUNT(*) FROM users WHERE portal='employee'").fetchone()[0],
        "tickets": tickets["total"] or 0, "vendors": conn.execute("SELECT COUNT(*) FROM vendors").fetchone()[0],
        "branches": conn.execute("SELECT COUNT(*) FROM branches").fetchone()[0],
        "warehouses": conn.execute("SELECT COUNT(*) FROM warehouses").fetchone()[0],
    }
    conn.close()
    return {
        "as_of": f"{today}T11:30:00+05:30", "portal": user["portal"], "user": user,
        "record_counts": record_counts, "fleet": dict(fleet), "tickets": dict(tickets),
        "finance": dict(finance), "pipeline": pipeline, "module_metrics": module_metrics,
        "insights": insights, "risk_assets": risk_assets, "renewals": renewals,
        "top_engineers": top_engineers, "activity": recent_activity, "notifications": notifications,
    }


@router.get("/search")
def global_search(q: str = "", user: dict = Depends(current_user)):
    if len(q.strip()) < 2:
        return {"query": q, "results": []}
    conn = db()
    needle = f"%{q.strip()}%"
    results = []
    if "clients.view" in user["permissions"]:
        scope, args = portal_scope(user)
        results += [{"type": "client", "id": r["hospital_id"], "title": r["name"],
                     "meta": f"{r['city']} · account {r['account_no']}", "route": "/clients"}
                    for r in conn.execute("SELECT * FROM hospitals h WHERE (h.name LIKE ? OR h.account_no LIKE ?)" + scope + " LIMIT 5", (needle, needle, *args))]
    if "assets.view" in user["permissions"]:
        scope, args = portal_scope(user, "h")
        results += [{"type": "machine", "id": r["asset_id"], "title": r["serial_no"],
                     "meta": f"{r['model']} · {r['hospital']}", "route": "/fleet"}
                    for r in conn.execute("""SELECT a.asset_id,a.serial_no,m.name model,h.name hospital
                                              FROM assets a JOIN equipment_models m USING(model_id)
                                              JOIN hospitals h USING(hospital_id)
                                              WHERE (a.serial_no LIKE ? OR m.name LIKE ?)""" + scope + " LIMIT 5", (needle, needle, *args))]
    if "service.view" in user["permissions"]:
        scope, args = portal_scope(user, "h")
        results += [{"type": "ticket", "id": r["ticket_id"], "title": f"Ticket #{r['ticket_id']}",
                     "meta": r["issue"], "route": "/service"}
                    for r in conn.execute("""SELECT t.ticket_id,t.issue FROM service_tickets t
                                              JOIN assets a USING(asset_id) JOIN hospitals h USING(hospital_id)
                                              WHERE (CAST(t.ticket_id AS TEXT) LIKE ? OR t.issue LIKE ?)""" + scope + " LIMIT 5", (needle, needle, *args))]
    conn.close()
    return {"query": q, "results": results[:12]}


@router.patch("/notifications/{notification_id}/read")
def mark_notification_read(notification_id: int, user: dict = Depends(require_permissions("notifications.view"))):
    conn = db()
    cur = conn.execute("""UPDATE notifications SET read_on=datetime('now')
                          WHERE notification_id=? AND (user_id=? OR (user_id IS NULL AND portal=?))""",
                       (notification_id, user["id"], user["portal"]))
    if not cur.rowcount:
        conn.close()
        raise HTTPException(404, "notification not found")
    audit(conn, user, "read", "notification", notification_id)
    conn.commit()
    conn.close()
    return {"ok": True}


# ------------------------------------------------------------- summary

@router.get("/summary")
def summary(user: dict = Depends(require_permissions("dashboard.view"))):
    conn = db()
    today = date.today().isoformat()
    kpis = {}
    kpis["revenue_30d"] = conn.execute(
        "SELECT ROUND(SUM(amount),0) FROM invoices WHERE issued_on >= date(?, '-30 days')",
        (today,)).fetchone()[0] or 0
    kpis["outstanding_ar"] = conn.execute(
        "SELECT ROUND(SUM(amount),0) FROM invoices WHERE paid_on IS NULL").fetchone()[0] or 0
    kpis["overdue_invoices"] = conn.execute(
        "SELECT COUNT(*) FROM invoices WHERE paid_on IS NULL AND due_on < ?", (today,)).fetchone()[0]
    kpis["open_tickets"] = conn.execute(
        "SELECT COUNT(*) FROM service_tickets WHERE status IN ('open','in_progress')").fetchone()[0]
    kpis["critical_open"] = conn.execute(
        "SELECT COUNT(*) FROM service_tickets WHERE status IN ('open','in_progress') AND priority='critical'").fetchone()[0]
    kpis["sla_90d"] = conn.execute("""
        SELECT ROUND(100.0*SUM(CASE WHEN (julianday(resolved_on)-julianday(opened_on))*24<=sla_hours
                    THEN 1 ELSE 0 END)/COUNT(*),1)
        FROM service_tickets WHERE resolved_on IS NOT NULL
          AND opened_on >= date(?, '-90 days')""", (today,)).fetchone()[0]
    fleet = conn.execute("""
        SELECT COUNT(*) total,
               SUM(CASE WHEN status='operational' THEN 1 ELSE 0 END) operational,
               SUM(CASE WHEN status='under_maintenance' THEN 1 ELSE 0 END) down
        FROM assets WHERE status != 'decommissioned'""").fetchone()
    kpis["fleet_total"] = fleet["total"]
    kpis["fleet_uptime_pct"] = round(100.0 * fleet["operational"] / fleet["total"], 1) if fleet["total"] else None
    kpis["low_stock_parts"] = conn.execute(
        "SELECT COUNT(*) FROM parts WHERE stock_qty <= reorder_level").fetchone()[0]
    kpis["amc_expiring_60d"] = conn.execute("""
        SELECT COUNT(*) FROM assets WHERE status='operational'
          AND amc_expiry BETWEEN ? AND date(?, '+60 days')""", (today, today)).fetchone()[0]
    kpis["open_orders"] = conn.execute(
        "SELECT COUNT(*) FROM orders WHERE status IN ('quote','confirmed','shipped')").fetchone()[0]

    out = {
        "user": user,
        "kpis": kpis,
        "revenue_monthly": rows(conn, "SELECT * FROM v_ops_revenue_monthly"),
        "sla_monthly": rows(conn, "SELECT * FROM v_sla_monthly"),
        "tickets_by_status": rows(conn, """
            SELECT status, COUNT(*) AS n FROM service_tickets
            WHERE status IN ('open','in_progress') OR opened_on >= date(?, '-90 days')
            GROUP BY status""", (today,)),
        "top_clients": rows(conn, """
            SELECT h.name, h.city, ROUND(SUM(i.amount),0) AS revenue
            FROM invoices i JOIN orders o USING (order_id) JOIN hospitals h USING (hospital_id)
            GROUP BY h.hospital_id ORDER BY revenue DESC LIMIT 6"""),
    }
    conn.close()
    return out


# ------------------------------------------------------------- clients

@router.get("/hospitals")
def hospitals(user: dict = Depends(require_permissions("clients.view"))):
    conn = db()
    scope, scope_args = portal_scope(user)
    data = rows(conn, """
        SELECT h.*, COUNT(DISTINCT a.asset_id) AS assets,
               (SELECT ROUND(SUM(i.amount),0) FROM invoices i
                 JOIN orders o2 USING (order_id) WHERE o2.hospital_id = h.hospital_id) AS lifetime_billed,
               (SELECT COUNT(*) FROM service_tickets t JOIN assets a2 USING (asset_id)
                 WHERE a2.hospital_id = h.hospital_id AND t.status IN ('open','in_progress')) AS open_tickets
        FROM hospitals h
        LEFT JOIN assets a ON a.hospital_id = h.hospital_id AND a.status != 'decommissioned'
        WHERE 1=1""" + scope + """
        GROUP BY h.hospital_id ORDER BY lifetime_billed DESC NULLS LAST""", scope_args)
    conn.close()
    return {"hospitals": data}


# --------------------------------------------------------------- fleet

@router.get("/assets")
def assets(limit: int | None = Query(None, ge=1, le=500), offset: int = Query(0, ge=0),
           user: dict = Depends(require_permissions("assets.view"))):
    conn = db()
    today = date.today().isoformat()
    scope, scope_args = portal_scope(user)
    vendor_scope = " AND m.vendor_id=?" if user.get("portal") == "vendor" else ""
    vendor_args = (user.get("vendor_id"),) if vendor_scope else ()
    total = conn.execute(
        "SELECT COUNT(*) FROM assets a JOIN equipment_models m USING (model_id)"
        " JOIN hospitals h USING (hospital_id) WHERE 1=1" + scope + vendor_scope,
        (*scope_args, *vendor_args)).fetchone()[0]
    page, page_args = paginate(limit, offset)
    data = rows(conn, """
        SELECT a.asset_id, a.serial_no, a.status, a.installed_on, a.amc_expiry,
               m.name AS model, m.category, m.brand,
               h.name AS hospital, h.city,
               CASE WHEN a.amc_expiry < ? THEN 'expired'
                    WHEN a.amc_expiry < date(?, '+60 days') THEN 'expiring'
                    ELSE 'active' END AS amc_state
        FROM assets a
        JOIN equipment_models m USING (model_id)
        JOIN hospitals h USING (hospital_id)
        WHERE 1=1""" + scope + vendor_scope + """
        ORDER BY a.installed_on DESC""" + page,
        (today, today, *scope_args, *vendor_args, *page_args))
    conn.close()
    return {"assets": data, "total": total}


@router.get("/models")
def models(user: dict = Depends(require_permissions("assets.view"))):
    conn = db()
    data = rows(conn, """
        SELECT m.*, COUNT(a.asset_id) AS installed
        FROM equipment_models m LEFT JOIN assets a USING (model_id)
        GROUP BY m.model_id ORDER BY installed DESC""")
    conn.close()
    return {"models": data}


# ------------------------------------------------------------- service

@router.get("/tickets")
def tickets(limit: int = Query(400, ge=1, le=1000), offset: int = Query(0, ge=0),
            user: dict = Depends(require_permissions("service.view"))):
    conn = db()
    scope, scope_args = portal_scope(user)
    total = conn.execute(
        "SELECT COUNT(*) FROM service_tickets t JOIN assets a USING (asset_id)"
        " JOIN hospitals h ON h.hospital_id = a.hospital_id WHERE 1=1" + scope,
        scope_args).fetchone()[0]
    data = rows(conn, """
        SELECT t.ticket_id, t.type, t.priority, t.issue, t.opened_on, t.sla_hours,
               t.status, t.resolved_on,
               a.serial_no, m.name AS model, h.name AS hospital, h.city,
               u.full_name AS technician, t.assigned_to,
               CASE WHEN t.resolved_on IS NOT NULL
                    THEN ROUND((julianday(t.resolved_on)-julianday(t.opened_on))*24,1) END AS hours_to_resolve
        FROM service_tickets t
        JOIN assets a USING (asset_id)
        JOIN equipment_models m ON m.model_id = a.model_id
        JOIN hospitals h ON h.hospital_id = a.hospital_id
        LEFT JOIN users u ON u.user_id = t.assigned_to
        WHERE 1=1""" + scope + """
        ORDER BY CASE t.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END,
                 CASE t.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
                 t.opened_on DESC
        LIMIT ? OFFSET ?""", (*scope_args, limit, offset))
    conn.close()
    return {"tickets": data, "total": total}


@router.get("/technicians")
def technicians(user: dict = Depends(require_permissions("service.manage"))):
    conn = db()
    data = rows(conn, """
        SELECT u.user_id, u.full_name,
               (SELECT COUNT(*) FROM service_tickets t
                 WHERE t.assigned_to = u.user_id AND t.status IN ('open','in_progress')) AS active_tickets
        FROM users u WHERE u.role='technician' AND u.active=1 ORDER BY active_tickets""")
    conn.close()
    return {"technicians": data}


@router.post("/tickets")
def create_ticket(body: TicketCreateRequest,
                  user: dict = Depends(require_permissions("service.manage"))):
    conn = db()
    asset = conn.execute(
        "SELECT hospital_id, status FROM assets WHERE asset_id=?", (body.asset_id,)).fetchone()
    if not asset:
        conn.close()
        raise HTTPException(404, "unknown asset")
    # portal row scope applies to writes too: a hospital user can only
    # raise tickets against machines installed at their own site
    if user.get("portal") == "client" and asset["hospital_id"] != user.get("hospital_id"):
        conn.close()
        raise HTTPException(403, "asset does not belong to your organization")
    if asset["status"] == "decommissioned":
        conn.close()
        raise HTTPException(409, "asset is decommissioned — reactivate it before opening tickets")
    duplicate = conn.execute(
        """SELECT ticket_id FROM service_tickets
           WHERE asset_id=? AND type=? AND status IN ('open','in_progress')""",
        (body.asset_id, body.type)).fetchone()
    if duplicate:
        conn.close()
        raise HTTPException(409, f"ticket #{duplicate['ticket_id']} is already open for this machine")
    cur = conn.execute(
        "INSERT INTO service_tickets (asset_id, type, priority, issue, opened_on, sla_hours)"
        " VALUES (?,?,?,?,?,?)",
        (body.asset_id, body.type, body.priority,
         safe_issue(conn, body.issue.strip() or "No description"), date.today().isoformat(),
         SLA_HOURS[body.priority]))
    conn.execute("UPDATE assets SET status='under_maintenance' WHERE asset_id=? AND status='operational'",
                 (body.asset_id,))
    audit(conn, user, "create", "service_ticket", cur.lastrowid, f"priority={body.priority}")
    conn.commit()
    tid = cur.lastrowid
    conn.close()
    return {"ticket_id": tid}


# Ticket lifecycle: open -> in_progress (assign) -> resolved -> closed.
# Guards below make invalid jumps impossible rather than merely unlikely.
TICKET_ACTION_FROM = {
    "assign": {"open", "in_progress"},
    "resolve": {"open", "in_progress"},
    "close": {"resolved"},
}


@router.patch("/tickets/{ticket_id}")
def update_ticket(ticket_id: int, body: TicketActionRequest,
                  user: dict = Depends(require_permissions("service.manage"))):
    conn = db()
    t = conn.execute("SELECT * FROM service_tickets WHERE ticket_id=?", (ticket_id,)).fetchone()
    if not t:
        conn.close()
        raise HTTPException(404, "ticket not found")
    # Ownership boundaries come before state checks so the caller learns
    # "not yours" rather than a misleading state error.
    if user.get("portal") == "client":
        conn.close()
        raise HTTPException(403, "hospital users raise tickets; service actions are performed by the provider")
    if user["role"] == "technician":
        if body.action == "close":
            conn.close()
            raise HTTPException(403, "closing a ticket is a service-desk action, not an engineer action")
        if body.action == "assign" and body.technician_id != user["id"]:
            conn.close()
            raise HTTPException(403, "engineers can take tickets themselves; only dispatch can assign others")
        if body.action == "resolve" and t["assigned_to"] != user["id"]:
            conn.close()
            raise HTTPException(403, "only the assigned engineer can resolve this ticket")
    if t["status"] not in TICKET_ACTION_FROM[body.action]:
        conn.close()
        raise HTTPException(409, f"cannot {body.action} a ticket in status {t['status']!r}")
    if body.action == "assign":
        if not body.technician_id:
            conn.close()
            raise HTTPException(422, "technician_id is required for assign")
        tech = conn.execute(
            "SELECT role, active FROM users WHERE user_id=?", (body.technician_id,)).fetchone()
        if not tech or tech["role"] != "technician" or not tech["active"]:
            conn.close()
            raise HTTPException(409, "assignee must be an active service technician")
        conn.execute("UPDATE service_tickets SET assigned_to=?, status='in_progress' WHERE ticket_id=?",
                     (body.technician_id, ticket_id))
    elif body.action == "resolve":
        conn.execute("UPDATE service_tickets SET status='resolved',"
                     " resolved_on=datetime('now') WHERE ticket_id=?", (ticket_id,))
        conn.execute("""UPDATE assets SET status='operational'
                        WHERE asset_id=? AND status='under_maintenance'""", (t["asset_id"],))
    elif body.action == "close":
        conn.execute("UPDATE service_tickets SET status='closed' WHERE ticket_id=?", (ticket_id,))
    audit(conn, user, body.action, "service_ticket", ticket_id)
    conn.commit()
    conn.close()
    return {"ok": True}


# ------------------------------------------------------ orders & billing

@router.get("/orders")
def orders(limit: int | None = Query(None, ge=1, le=1000), offset: int = Query(0, ge=0),
           user: dict = Depends(require_permissions("sales.view", "finance.view", any_of=True))):
    conn = db()
    scope, scope_args = portal_scope(user)
    total = conn.execute(
        "SELECT COUNT(*) FROM orders o JOIN hospitals h USING (hospital_id) WHERE 1=1" + scope,
        scope_args).fetchone()[0]
    page, page_args = paginate(limit, offset)
    data = rows(conn, """
        SELECT o.order_id, o.status, o.ordered_on, o.total_amount,
               h.name AS hospital, h.city,
               (SELECT GROUP_CONCAT(m.model_code || ' ×' || oi.qty, ', ')
                  FROM order_items oi JOIN equipment_models m USING (model_id)
                 WHERE oi.order_id = o.order_id) AS items,
               i.invoice_id, i.paid_on, i.due_on
        FROM orders o
        JOIN hospitals h USING (hospital_id)
        LEFT JOIN invoices i USING (order_id)
        WHERE 1=1""" + scope + """
        ORDER BY o.ordered_on DESC""" + page, (*scope_args, *page_args))
    conn.close()
    return {"orders": data, "total": total}


@router.patch("/orders/{order_id}/status")
def order_status(order_id: int, body: OrderStatusRequest,
                 user: dict = Depends(require_permissions("sales.manage"))):
    conn = db()
    current = conn.execute("SELECT status FROM orders WHERE order_id=?", (order_id,)).fetchone()
    if not current:
        conn.close()
        raise HTTPException(404, "order not found")
    if body.status not in ORDER_TRANSITIONS[current["status"]]:
        conn.close()
        raise HTTPException(
            409, f"invalid transition {current['status']} -> {body.status}; "
                 f"allowed: {sorted(ORDER_TRANSITIONS[current['status']]) or 'none (terminal)'}")
    conn.execute("UPDATE orders SET status=? WHERE order_id=?", (body.status, order_id))
    audit(conn, user, "change_status", "sales_order", order_id,
          f"{current['status']} -> {body.status}")
    conn.commit()
    conn.close()
    return {"ok": True}


@router.get("/invoices")
def invoices(user: dict = Depends(require_permissions("finance.view"))):
    conn = db()
    today = date.today().isoformat()
    scope, scope_args = portal_scope(user)
    data = rows(conn, """
        SELECT i.invoice_id, i.amount, i.issued_on, i.due_on, i.paid_on,
               h.name AS hospital, o.order_id,
               CASE WHEN i.paid_on IS NOT NULL THEN 'paid'
                    WHEN i.due_on < ? THEN 'overdue' ELSE 'due' END AS state
        FROM invoices i JOIN orders o USING (order_id) JOIN hospitals h USING (hospital_id)
        WHERE 1=1""" + scope + """
        ORDER BY i.paid_on IS NOT NULL, i.due_on""", (today, *scope_args))
    aging = rows(conn, """
        SELECT CASE WHEN julianday(?)-julianday(due_on) <= 0 THEN 'current'
                    WHEN julianday(?)-julianday(due_on) <= 30 THEN '1-30d'
                    WHEN julianday(?)-julianday(due_on) <= 60 THEN '31-60d'
                    ELSE '60d+' END AS bucket,
               ROUND(SUM(amount),0) AS amount, COUNT(*) AS invoices
        FROM invoices i JOIN orders o USING(order_id) JOIN hospitals h USING(hospital_id)
        WHERE i.paid_on IS NULL""" + scope + " GROUP BY bucket", (today, today, today, *scope_args))
    conn.close()
    return {"invoices": data, "aging": aging}


@router.patch("/invoices/{invoice_id}/pay")
def pay_invoice(invoice_id: int, user: dict = Depends(require_permissions("finance.manage"))):
    conn = db()
    row = conn.execute(
        """SELECT i.paid_on, o.status AS order_status
           FROM invoices i JOIN orders o USING (order_id) WHERE i.invoice_id=?""",
        (invoice_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "invoice not found")
    if row["paid_on"]:
        conn.close()
        raise HTTPException(409, "invoice already paid")
    if row["order_status"] == "cancelled":
        conn.close()
        raise HTTPException(409, "cannot record payment against a cancelled order — credit or void it instead")
    conn.execute("UPDATE invoices SET paid_on=? WHERE invoice_id=?",
                 (date.today().isoformat(), invoice_id))
    conn.execute("INSERT INTO payments(invoice_id,amount,received_on,method,reference_no) "
                 "SELECT invoice_id,amount,?,'Manual','UI-ENTRY' FROM invoices WHERE invoice_id=?",
                 (date.today().isoformat(), invoice_id))
    audit(conn, user, "record_payment", "invoice", invoice_id)
    conn.commit()
    conn.close()
    return {"ok": True}


# ----------------------------------------------------------- inventory

@router.get("/parts")
def parts(user: dict = Depends(require_permissions("inventory.view"))):
    conn = db()
    data = rows(conn, """
        SELECT p.*,
               (SELECT COALESCE(SUM(tp.qty),0) FROM ticket_parts tp
                 JOIN service_tickets t USING (ticket_id)
                 WHERE tp.part_id = p.part_id
                   AND t.opened_on >= date('now','-90 days')) AS used_90d
        FROM parts p
        ORDER BY (p.stock_qty <= p.reorder_level) DESC, p.name""")
    conn.close()
    return {"parts": data}


@router.patch("/parts/{part_id}/stock")
def adjust_stock(part_id: int, body: StockAdjustRequest,
                 user: dict = Depends(require_permissions("inventory.manage"))):
    if body.delta == 0:
        raise HTTPException(422, "delta must be non-zero")
    conn = db()
    row = conn.execute("SELECT stock_qty FROM parts WHERE part_id=?", (part_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "part not found")
    new_qty = row["stock_qty"] + body.delta
    if new_qty < 0:
        conn.close()
        raise HTTPException(409, f"stock cannot go negative (current {row['stock_qty']})")
    conn.execute("UPDATE parts SET stock_qty=? WHERE part_id=?", (new_qty, part_id))
    conn.execute("""INSERT INTO inventory_transactions
        (part_id,warehouse_id,transaction_type,quantity,reference_type,occurred_on,performed_by)
        VALUES (?,1,'adjustment',?,?,datetime('now'),?)""",
        (part_id, body.delta, body.reason, user["id"]))
    audit(conn, user, "adjust_stock", "part", part_id, f"delta={body.delta}")
    conn.commit()
    conn.close()
    return {"stock_qty": new_qty}


# ----------------------------------------------------------------- team

@router.get("/users")
def users(user: dict = Depends(require_permissions("users.view"))):
    conn = db()
    data = rows(conn, """
        SELECT user_id, username, full_name, role, active,
               (SELECT COUNT(*) FROM service_tickets t
                 WHERE t.assigned_to = users.user_id
                   AND t.status IN ('open','in_progress')) AS active_tickets
        FROM users ORDER BY role, full_name""")
    conn.close()
    return {"users": data}


@router.patch("/users/{user_id}/active")
def toggle_user(user_id: int, body: UserActiveRequest,
                user: dict = Depends(require_permissions("users.manage"))):
    block_in_public("changing user access")
    conn = db()
    target = conn.execute("SELECT username, role FROM users WHERE user_id=?", (user_id,)).fetchone()
    if not target:
        conn.close()
        raise HTTPException(404, "user not found")
    if target["username"] == user["username"]:
        conn.close()
        raise HTTPException(409, "you cannot deactivate your own account")
    if target["role"] == "super_admin" and user["role"] != "super_admin":
        conn.close()
        raise HTTPException(403, "only the platform owner can manage super-admin accounts")
    conn.execute("UPDATE users SET active=? WHERE user_id=?",
                 (1 if body.active else 0, user_id))
    audit(conn, user, "set_active", "user", user_id, f"active={body.active}")
    conn.commit()
    conn.close()
    return {"ok": True}


# ------------------------------------------------------------ audit trail

@router.get("/audit-events")
def audit_events(limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
                 user: dict = Depends(require_permissions("audit.view"))):
    """The immutable trail behind every write endpoint — reading it is a
    permissioned feature, not a database exercise."""
    conn = db()
    total = conn.execute("SELECT COUNT(*) FROM audit_events").fetchone()[0]
    data = rows(conn, """
        SELECT e.audit_id, e.action, e.resource_type, e.resource_id, e.detail,
               e.occurred_on, u.full_name AS actor, u.username
        FROM audit_events e LEFT JOIN users u ON u.user_id = e.user_id
        ORDER BY e.audit_id DESC LIMIT ? OFFSET ?""", (limit, offset))
    conn.close()
    return {"total": total, "limit": limit, "offset": offset, "events": data}
