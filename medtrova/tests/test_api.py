from fastapi.testclient import TestClient

from api.main import app


client = TestClient(app)


def login(username: str) -> tuple[dict, dict]:
    response = client.post("/api/ops/auth/login", json={"username": username, "password": "demo123"})
    assert response.status_code == 200, response.text
    payload = response.json()
    return payload["user"], {"Authorization": f"Bearer {payload['token']}"}


def test_auth_returns_effective_permissions_and_portal_context():
    user, _ = login("arjun.mehta")
    assert user["portal"] == "employee"
    assert "service.manage" in user["permissions"]
    assert user["tenant_name"] == "Reliable Diagnostics India"


def test_invalid_password_is_rejected():
    response = client.post("/api/ops/auth/login", json={"username": "arjun.mehta", "password": "wrong"})
    assert response.status_code == 401


def test_client_portal_is_asset_scoped():
    user, headers = login("hospital.portal")
    response = client.get("/api/ops/assets", headers=headers)
    assert response.status_code == 200
    assets = response.json()["assets"]
    assert assets
    assert len({asset["hospital"] for asset in assets}) == 1
    assert user["hospital_id"] is not None


def test_vendor_portal_is_model_scoped():
    _user, headers = login("reliable.partner")
    response = client.get("/api/ops/assets", headers=headers)
    assert response.status_code == 200
    assets = response.json()["assets"]
    assert assets
    assert {asset["brand"] for asset in assets} == {"Reliable MedTech"}


def test_technician_cannot_post_payment():
    _user, headers = login("vikram.das")
    response = client.patch("/api/ops/invoices/1/pay", headers=headers)
    assert response.status_code == 403


def test_command_center_exposes_actionable_insights():
    _user, headers = login("priya.iyer")
    response = client.get("/api/ops/platform", params={"portal": "employee"}, headers=headers)
    assert response.status_code == 200
    payload = response.json()
    assert payload["record_counts"]["machines"] >= 1000
    assert payload["record_counts"]["tickets"] >= 3000
    assert all({"finding", "recommendation", "impact", "confidence"} <= insight.keys()
               for insight in payload["insights"])


def test_admin_can_create_and_resolve_breakdown_workflow():
    _user, headers = login("arjun.mehta")
    asset_id = client.get("/api/ops/assets", headers=headers).json()["assets"][0]["asset_id"]
    opened = client.post("/api/ops/tickets", headers=headers, json={
        "asset_id": asset_id, "type": "breakdown", "priority": "high",
        "issue": "Automated workflow test",
    })
    assert opened.status_code == 200
    ticket_id = opened.json()["ticket_id"]
    resolved = client.patch(f"/api/ops/tickets/{ticket_id}", headers=headers, json={"action": "resolve"})
    assert resolved.status_code == 200


# ------------------------------------------------------------------
# Production-readiness guarantees (V2.1 hardening)
# ------------------------------------------------------------------

def test_healthz_reports_database_state():
    response = client.get("/healthz")
    assert response.status_code == 200
    assert response.json()["database"] == "ok"
    assert response.headers["X-API-Version"]


def test_login_locks_out_after_repeated_failures():
    for _ in range(5):
        response = client.post("/api/ops/auth/login",
                               json={"username": "brute.force.probe", "password": "x"})
        assert response.status_code == 401
    locked = client.post("/api/ops/auth/login",
                         json={"username": "brute.force.probe", "password": "x"})
    assert locked.status_code == 429


def test_login_body_is_validated():
    assert client.post("/api/ops/auth/login", json={"username": ""}).status_code == 422


def test_order_status_is_a_state_machine():
    from api.database import connect
    _user, headers = login("arjun.mehta")
    orders = client.get("/api/ops/orders", headers=headers).json()["orders"]
    # Repeated suite runs advance quotes, so provision the precondition
    # instead of assuming seed state survives forever.
    quote = next((o for o in orders if o["status"] == "quote"), None)
    if quote is None:
        quote = next(o for o in orders if o["status"] == "confirmed")
        conn = connect()
        conn.execute("UPDATE orders SET status='quote' WHERE order_id=?", (quote["order_id"],))
        conn.commit()
        conn.close()
    jump = client.patch(f"/api/ops/orders/{quote['order_id']}/status",
                        headers=headers, json={"status": "closed"})
    assert jump.status_code == 409
    step = client.patch(f"/api/ops/orders/{quote['order_id']}/status",
                        headers=headers, json={"status": "confirmed"})
    assert step.status_code == 200


def test_ticket_lifecycle_guards():
    _user, headers = login("arjun.mehta")
    assets = client.get("/api/ops/assets", headers=headers).json()["assets"]
    asset_id = next(a["asset_id"] for a in assets[5:] if a["status"] == "operational")
    ticket_id = client.post("/api/ops/tickets", headers=headers, json={
        "asset_id": asset_id, "type": "breakdown", "priority": "medium",
        "issue": "Lifecycle guard test"}).json()["ticket_id"]

    # duplicate open breakdown on the same machine is rejected
    dup = client.post("/api/ops/tickets", headers=headers, json={
        "asset_id": asset_id, "type": "breakdown", "priority": "low", "issue": "dup"})
    assert dup.status_code == 409

    # closing before resolving is rejected
    assert client.patch(f"/api/ops/tickets/{ticket_id}", headers=headers,
                        json={"action": "close"}).status_code == 409

    # assigning to a non-technician is rejected
    admin_id = login("arjun.mehta")[0]["id"]
    assert client.patch(f"/api/ops/tickets/{ticket_id}", headers=headers,
                        json={"action": "assign", "technician_id": admin_id}).status_code == 409

    # the legal path works: assign -> resolve -> close, then terminal
    tech = client.get("/api/ops/technicians", headers=headers).json()["technicians"][0]
    assert client.patch(f"/api/ops/tickets/{ticket_id}", headers=headers,
                        json={"action": "assign", "technician_id": tech["user_id"]}).status_code == 200
    assert client.patch(f"/api/ops/tickets/{ticket_id}", headers=headers,
                        json={"action": "resolve"}).status_code == 200
    assert client.patch(f"/api/ops/tickets/{ticket_id}", headers=headers,
                        json={"action": "close"}).status_code == 200
    assert client.patch(f"/api/ops/tickets/{ticket_id}", headers=headers,
                        json={"action": "resolve"}).status_code == 409


def test_client_cannot_open_ticket_on_foreign_asset():
    user, headers = login("hospital.portal")
    admin_headers = login("arjun.mehta")[1]
    foreign = next(a for a in client.get("/api/ops/assets", headers=admin_headers).json()["assets"]
                   if a["hospital"] != "Pinkstone Diagnostics" and a["status"] == "operational")
    response = client.post("/api/ops/tickets", headers=headers, json={
        "asset_id": foreign["asset_id"], "type": "breakdown", "priority": "high", "issue": "x"})
    assert response.status_code == 403


def test_stock_adjustment_is_validated():
    _user, headers = login("arjun.mehta")
    assert client.patch("/api/ops/parts/1/stock", headers=headers,
                        json={"delta": 0}).status_code == 422
    assert client.patch("/api/ops/parts/1/stock", headers=headers,
                        json={"delta": "many"}).status_code == 422
    assert client.patch("/api/ops/parts/1/stock", headers=headers,
                        json={"delta": 99999}).status_code == 422


def test_assets_support_pagination():
    _user, headers = login("arjun.mehta")
    page = client.get("/api/ops/assets", params={"limit": 10, "offset": 5}, headers=headers).json()
    assert len(page["assets"]) == 10
    assert page["total"] >= 1000


def test_engineer_ownership_rules():
    _admin, admin_h = login("arjun.mehta")
    vikram, vikram_h = login("vikram.das")
    assets = client.get("/api/ops/assets", headers=admin_h).json()["assets"]
    asset_id = next(a["asset_id"] for a in assets[40:] if a["status"] == "operational")
    ticket_id = client.post("/api/ops/tickets", headers=admin_h, json={
        "asset_id": asset_id, "type": "breakdown", "priority": "medium",
        "issue": "Ownership rule test"}).json()["ticket_id"]

    # an engineer cannot hand the ticket to someone else...
    other = next(t for t in client.get("/api/ops/technicians", headers=admin_h)
                 .json()["technicians"] if t["user_id"] != vikram["id"])
    assert client.patch(f"/api/ops/tickets/{ticket_id}", headers=vikram_h,
                        json={"action": "assign", "technician_id": other["user_id"]}).status_code == 403
    # ...but can take it themselves
    assert client.patch(f"/api/ops/tickets/{ticket_id}", headers=vikram_h,
                        json={"action": "assign", "technician_id": vikram["id"]}).status_code == 200

    # dispatch reassigns it to another engineer -> vikram can no longer resolve
    assert client.patch(f"/api/ops/tickets/{ticket_id}", headers=admin_h,
                        json={"action": "assign", "technician_id": other["user_id"]}).status_code == 200
    assert client.patch(f"/api/ops/tickets/{ticket_id}", headers=vikram_h,
                        json={"action": "resolve"}).status_code == 403

    # back to vikram: he resolves his own work but cannot close it
    assert client.patch(f"/api/ops/tickets/{ticket_id}", headers=admin_h,
                        json={"action": "assign", "technician_id": vikram["id"]}).status_code == 200
    assert client.patch(f"/api/ops/tickets/{ticket_id}", headers=vikram_h,
                        json={"action": "resolve"}).status_code == 200
    assert client.patch(f"/api/ops/tickets/{ticket_id}", headers=vikram_h,
                        json={"action": "close"}).status_code == 403
    assert client.patch(f"/api/ops/tickets/{ticket_id}", headers=admin_h,
                        json={"action": "close"}).status_code == 200


def test_client_portal_raises_but_never_actions_tickets():
    _user, headers = login("hospital.portal")
    own_assets = client.get("/api/ops/assets", headers=headers).json()["assets"]
    asset_id = next(a["asset_id"] for a in own_assets
                    if a["status"] == "operational")
    opened = client.post("/api/ops/tickets", headers=headers, json={
        "asset_id": asset_id, "type": "preventive", "priority": "low",
        "issue": "Client-raised PM request"})
    assert opened.status_code == 200
    ticket_id = opened.json()["ticket_id"]
    acted = client.patch(f"/api/ops/tickets/{ticket_id}", headers=headers,
                         json={"action": "resolve"})
    assert acted.status_code == 403


def test_cancelled_orders_refuse_payment():
    from api.database import connect
    _user, headers = login("sneha.rao")
    unpaid = next(i for i in client.get("/api/ops/invoices", headers=headers)
                  .json()["invoices"] if i["state"] != "paid")
    conn = connect()
    original = conn.execute("SELECT status FROM orders WHERE order_id=?",
                            (unpaid["order_id"],)).fetchone()[0]
    conn.execute("UPDATE orders SET status='cancelled' WHERE order_id=?", (unpaid["order_id"],))
    conn.commit()
    try:
        response = client.patch(f"/api/ops/invoices/{unpaid['invoice_id']}/pay", headers=headers)
        assert response.status_code == 409
        assert "cancelled" in response.json()["detail"]
    finally:
        conn.execute("UPDATE orders SET status=? WHERE order_id=?",
                     (original, unpaid["order_id"]))
        conn.commit()
        conn.close()


def test_audit_trail_is_permissioned_and_populated():
    _user, tech_headers = login("vikram.das")
    assert client.get("/api/ops/audit-events", headers=tech_headers).status_code == 403
    _user, admin_headers = login("arjun.mehta")
    trail = client.get("/api/ops/audit-events", headers=admin_headers).json()
    assert trail["total"] > 0
    assert {"action", "resource_type", "actor", "occurred_on"} <= trail["events"][0].keys()


# ------------------------------------------------------------------
# Clinical prescription workflow: the clinician owns prescribing; reception
# can retrieve the final document for printing, but cannot prescribe.
# ------------------------------------------------------------------

PRESCRIPTION_BODY = {
    "patient_name": "Aarav Gupta",
    "patient_age": 34,
    "patient_sex": "Male",
    "patient_phone": "9876543210",
    "symptoms": "Fever, sore throat and body ache for two days",
    "diagnosis": "Acute viral upper respiratory infection",
    "advice": "Rest, warm fluids and return if fever persists beyond three days.",
    "medicines": [
        {"name": "Paracetamol", "strength": "500 mg", "dosage": "1-0-1 after food", "duration": "3 days", "instructions": "Take with water"},
        {"name": "Cetirizine", "strength": "10 mg", "dosage": "0-0-1 at night", "duration": "5 days", "instructions": "May cause drowsiness"},
    ],
}


def create_prescription(headers: dict) -> dict:
    response = client.post("/api/ops/prescriptions", headers=headers, json=PRESCRIPTION_BODY)
    assert response.status_code == 200, response.text
    return response.json()


def test_doctor_can_issue_a_complete_prescription():
    doctor, headers = login("dr.ananya.sharma")
    prescription = create_prescription(headers)

    assert doctor["role"] == "doctor"
    assert prescription["status"] == "issued"
    assert prescription["prescription_no"].startswith("RX-")
    assert prescription["doctor_name"] == doctor["name"]
    assert prescription["patient"]["name"] == PRESCRIPTION_BODY["patient_name"]
    assert prescription["medicines"][0]["dosage"] == "1-0-1 after food"
    assert prescription["medicines"][1]["duration"] == "5 days"


def test_reception_can_open_printable_prescription_but_cannot_prescribe():
    _doctor, doctor_headers = login("dr.ananya.sharma")
    created = create_prescription(doctor_headers)
    receptionist, reception_headers = login("reception.riya")

    printable = client.get(f"/api/ops/prescriptions/{created['prescription_id']}", headers=reception_headers)
    assert printable.status_code == 200
    document = printable.json()
    assert receptionist["role"] == "receptionist"
    assert document["prescription_no"] == created["prescription_no"]
    assert document["hospital"]["name"] == "Medtrova Care Hospital"
    assert len(document["medicines"]) == 2

    printed = client.post(f"/api/ops/prescriptions/{created['prescription_id']}/print", headers=reception_headers)
    assert printed.status_code == 200
    assert printed.json() == {"ok": True}

    denied = client.post("/api/ops/prescriptions", headers=reception_headers, json=PRESCRIPTION_BODY)
    assert denied.status_code == 403


# ------------------------------------------------------------------
# AI drafting is a doctor-review aid only: it never issues a prescription
# or receives the patient's direct identifiers.
# ------------------------------------------------------------------

AI_DRAFT_BODY = {
    "patient_age": 34,
    "patient_sex": "Male",
    "symptoms": "Fever, sore throat and body ache for two days",
    "diagnosis": "Acute viral upper respiratory infection",
    "allergies": "No known drug allergies",
}


def test_doctor_can_request_a_structured_ai_prescription_draft(monkeypatch):
    import api.ops as ops
    called = {}
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")

    def fake_draft(clinical_context):
        called["context"] = clinical_context
        return {
            "medicines": [
                {"name": "Example medicine", "strength": "500 mg", "dosage": "1-0-1 after food", "duration": "3 days", "instructions": "Review before issuing"},
            ],
            "advice": "Clinician-reviewed supportive advice.",
            "review_notes": ["Confirm allergies, contraindications and local clinical protocol before issuing."],
        }

    monkeypatch.setattr(ops, "generate_prescription_draft", fake_draft)
    _doctor, headers = login("dr.ananya.sharma")
    response = client.post("/api/ops/prescriptions/ai-draft", headers=headers, json=AI_DRAFT_BODY)

    assert response.status_code == 200, response.text
    assert response.json()["medicines"][0]["dosage"] == "1-0-1 after food"
    assert response.json()["review_notes"]
    assert set(called["context"]) == set(AI_DRAFT_BODY)


def test_reception_cannot_request_an_ai_prescription_draft():
    _receptionist, headers = login("reception.riya")
    response = client.post("/api/ops/prescriptions/ai-draft", headers=headers, json=AI_DRAFT_BODY)
    assert response.status_code == 403


def test_ai_draft_reports_missing_configuration_without_calling_provider(monkeypatch):
    import api.ops as ops

    ops._ai_draft_attempts.clear()
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    _doctor, headers = login("dr.ananya.sharma")
    response = client.post("/api/ops/prescriptions/ai-draft", headers=headers, json=AI_DRAFT_BODY)
    assert response.status_code == 503
    assert "GEMINI_API_KEY" in response.json()["detail"]
    assert not ops._ai_draft_attempts


def test_ai_draft_rejects_patient_direct_identifiers():
    _doctor, headers = login("dr.ananya.sharma")
    response = client.post("/api/ops/prescriptions/ai-draft", headers=headers, json={
        **AI_DRAFT_BODY, "patient_name": "Aarav Gupta", "patient_phone": "9876543210",
    })
    assert response.status_code == 422


def test_local_env_loader_enables_key_without_overriding_process_environment(tmp_path, monkeypatch):
    from api.local_env import load_local_env

    env_file = tmp_path / ".env"
    env_file.write_text("GEMINI_API_KEY=demo-key\nMEDTROVA_AI_MODEL=from-file\n", encoding="utf-8")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setenv("MEDTROVA_AI_MODEL", "from-process")

    load_local_env(env_file)

    assert __import__("os").environ["GEMINI_API_KEY"] == "demo-key"
    assert __import__("os").environ["MEDTROVA_AI_MODEL"] == "from-process"


def test_seeded_prescriptions_are_ready_for_the_print_desk():
    _receptionist, headers = login("reception.riya")
    numbers = {p["prescription_no"] for p in client.get("/api/ops/prescriptions", headers=headers).json()["prescriptions"]}
    assert {"RX-20260701-00001", "RX-20260702-00002"} <= numbers


def test_admin_and_leadership_cannot_read_patient_prescriptions():
    for username in ("arjun.mehta", "priya.iyer"):
        _user, headers = login(username)
        assert client.get("/api/ops/prescriptions", headers=headers).status_code == 403


def _fake_provider(monkeypatch, body: dict) -> dict:
    import httpx
    from api import clinical_ai

    sent = {}

    def fake_post(url, headers, json, timeout):
        sent.update(json)
        return httpx.Response(200, json=body, request=httpx.Request("POST", url))

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(clinical_ai.httpx, "post", fake_post)
    return sent


def test_ai_adapter_reads_the_nested_provider_reply(monkeypatch):
    from api.clinical_ai import generate_prescription_draft

    sent = _fake_provider(monkeypatch, {"candidates": [{"finishReason": "STOP", "content": {"parts": [
        {"text": "thinking about it", "thought": True},
        {"text": '{"medicines": [], "advice": "Rest", '},
        {"text": '"review_notes": ["Check allergies"]}'},
    ]}}]})
    draft = generate_prescription_draft(AI_DRAFT_BODY)

    assert draft == {"medicines": [], "advice": "Rest", "review_notes": ["Check allergies"]}
    assert sent["generationConfig"]["responseMimeType"] == "application/json"
    assert "test-key" not in str(sent)


def test_ai_adapter_reports_an_empty_provider_reply(monkeypatch):
    import pytest
    from api.clinical_ai import AiProviderError, generate_prescription_draft

    _fake_provider(monkeypatch, {"promptFeedback": {"blockReason": "SAFETY"}})
    with pytest.raises(AiProviderError):
        generate_prescription_draft(AI_DRAFT_BODY)


# ------------------------------------------------------------------
# Shared public demo: everyone uses the same logins, so each browser
# must see only its own prescriptions, and usage must be capped.
# ------------------------------------------------------------------

def visitor_headers(username: str, visitor: str) -> dict:
    _user, headers = login(username)
    return {**headers, "X-Demo-Visitor": visitor}


def test_public_demo_keeps_visitors_apart(monkeypatch):
    monkeypatch.setenv("MEDTROVA_PUBLIC_DEMO", "1")
    mine, other = "a" * 32, "b" * 32
    created = create_prescription(visitor_headers("dr.ananya.sharma", mine))
    path = f"/api/ops/prescriptions/{created['prescription_id']}"

    def numbers(visitor):
        listing = client.get("/api/ops/prescriptions", headers=visitor_headers("reception.riya", visitor)).json()
        return {p["prescription_no"] for p in listing["prescriptions"]}

    assert created["prescription_no"] in numbers(mine)
    assert created["prescription_no"] not in numbers(other)
    assert "RX-20260701-00001" in numbers(other)
    assert client.get(path, headers=visitor_headers("reception.riya", mine)).status_code == 200
    assert client.get(path, headers=visitor_headers("reception.riya", other)).status_code == 404
    assert client.post(f"{path}/print", headers=visitor_headers("reception.riya", other)).status_code == 404


def test_public_demo_requires_a_visitor_id_to_prescribe(monkeypatch):
    monkeypatch.setenv("MEDTROVA_PUBLIC_DEMO", "1")
    _doctor, headers = login("dr.ananya.sharma")
    assert client.post("/api/ops/prescriptions", headers=headers, json=PRESCRIPTION_BODY).status_code == 400
    bad = {**headers, "X-Demo-Visitor": "' OR 1=1 --"}
    assert client.post("/api/ops/prescriptions", headers=bad, json=PRESCRIPTION_BODY).status_code == 400


def test_public_demo_caps_prescriptions_and_ai_drafts(monkeypatch):
    import api.ops as ops
    import api.public_demo as public_demo

    monkeypatch.setenv("MEDTROVA_PUBLIC_DEMO", "1")
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(public_demo, "PRESCRIPTIONS_PER_VISITOR", 1)
    monkeypatch.setattr(public_demo, "AI_PER_VISITOR", 2)
    monkeypatch.setattr(ops, "generate_prescription_draft",
                        lambda _context: {"medicines": [], "advice": "", "review_notes": []})
    conn = ops.db()
    conn.execute("DELETE FROM ai_usage")
    conn.commit()
    conn.close()
    headers = visitor_headers("dr.ananya.sharma", "c" * 32)
    create_prescription(headers)

    def draft():
        return client.post("/api/ops/prescriptions/ai-draft", headers=headers, json=AI_DRAFT_BODY).status_code

    assert client.post("/api/ops/prescriptions", headers=headers, json=PRESCRIPTION_BODY).status_code == 429
    assert [draft(), draft(), draft()] == [200, 200, 429]


def test_public_demo_blocks_changes_that_would_break_it_for_others(monkeypatch):
    monkeypatch.setenv("MEDTROVA_PUBLIC_DEMO", "1")
    _admin, headers = login("arjun.mehta")
    doctor = next(u for u in client.get("/api/ops/users", headers=headers).json()["users"]
                  if u["username"] == "dr.ananya.sharma")
    response = client.patch(f"/api/ops/users/{doctor['user_id']}/active", headers=headers, json={"active": False})
    assert response.status_code == 403


def test_public_demo_does_not_show_free_text_to_other_visitors(monkeypatch):
    from api.database import connect
    from api.public_demo import NEUTRAL_ISSUE, safe_issue

    monkeypatch.setenv("MEDTROVA_PUBLIC_DEMO", "1")
    conn = connect()
    assert safe_issue(conn, "Calibration drift beyond tolerance") == "Calibration drift beyond tolerance"
    assert safe_issue(conn, "anything a stranger typed") == NEUTRAL_ISSUE
    conn.close()


def test_demo_reset_needs_the_scheduler_secret(monkeypatch):
    monkeypatch.delenv("CRON_SECRET", raising=False)
    assert client.get("/api/cron/reset-demo", headers={"Authorization": "Bearer "}).status_code == 401
    monkeypatch.setenv("CRON_SECRET", "scheduler-secret")
    assert client.get("/api/cron/reset-demo", headers={"Authorization": "Bearer wrong"}).status_code == 401


def test_every_read_endpoint_answers_for_every_portal():
    paths = ["platform", "summary", "hospitals", "assets", "models", "tickets", "technicians", "orders",
             "invoices", "parts", "users", "audit-events", "search?q=ja"]
    for username in ("arjun.mehta", "hospital.portal", "reliable.partner", "platform.owner"):
        _user, headers = login(username)
        for path in paths:
            response = client.get(f"/api/ops/{path}", headers=headers)
            assert response.status_code in (200, 403), (username, path, response.text)


def test_sql_translation_leaves_literals_alone():
    from api.database import to_postgres

    assert to_postgres("SELECT '?' FROM t WHERE a LIKE ? AND b='50%'") == \
        "SELECT '?' FROM t WHERE a ILIKE %s AND b='50%%'"
    assert to_postgres("SELECT date('now')") == "SELECT date('now','+0 days')"


def test_demo_dates_move_forward_without_touching_other_text():
    from api.demo_data import shift_date

    assert shift_date("2026-07-02", 176) == "2026-12-25"
    assert shift_date("2026-07-02T10:53", 1) == "2026-07-03T10:53"
    assert shift_date("RX-20260701-00001", 5) == "RX-20260701-00001"
    assert shift_date(None, 5) is None
