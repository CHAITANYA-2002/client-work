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
    import sqlite3
    from api.ops import DB_PATH
    _user, headers = login("arjun.mehta")
    orders = client.get("/api/ops/orders", headers=headers).json()["orders"]
    # Repeated suite runs advance quotes, so provision the precondition
    # instead of assuming seed state survives forever.
    quote = next((o for o in orders if o["status"] == "quote"), None)
    if quote is None:
        quote = next(o for o in orders if o["status"] == "confirmed")
        conn = sqlite3.connect(DB_PATH)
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
    import sqlite3
    from api.ops import DB_PATH
    _user, headers = login("sneha.rao")
    unpaid = next(i for i in client.get("/api/ops/invoices", headers=headers)
                  .json()["invoices"] if i["state"] != "paid")
    conn = sqlite3.connect(DB_PATH)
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

