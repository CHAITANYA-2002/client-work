"""
Bake API responses into static JSON snapshots under web/public/demo/.

The frontend (web/src/api.js) falls back to these when the FastAPI
backend is unreachable — which is how the dashboard runs as a pure
static site on GitHub Pages. File names must match demoSlug() in
api.js: path with '/' -> '_', then '_<role>' when a role applies.

Usage:  python api/export_demo.py
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient

from api.main import app

OUT = Path(__file__).resolve().parent.parent / "web" / "public" / "demo"
OUT.mkdir(parents=True, exist_ok=True)

CALLS = [
    ("kpis",                    ["operations", "finance", "leadership"]),
    ("trends/monthly",          ["operations", "finance", "leadership"]),
    ("occupancy/departments",   ["operations", "leadership"]),
    ("discharge/departments",   ["operations", "leadership"]),
    ("staffing/utilization",    ["operations", "leadership"]),
    ("billing/payer-mix",       ["finance", "leadership"]),
    ("cost/departments",        ["finance", "leadership"]),
    ("review-queue",            ["operations", "leadership"]),
    ("data-dictionary",         [None]),
]

OPS_CALLS = ["ops/summary", "ops/hospitals", "ops/models", "ops/users", "ops/audit-events"]
PORTAL_CALLS = {
    "employee": ["ops/platform", "ops/assets", "ops/tickets", "ops/technicians",
                 "ops/orders", "ops/invoices", "ops/parts"],
    "client": ["ops/platform", "ops/assets", "ops/tickets", "ops/technicians",
               "ops/orders", "ops/invoices"],
    "vendor": ["ops/platform", "ops/assets", "ops/orders"],
    "super_admin": ["ops/platform"],
}
PORTAL_USERS = {
    "employee": "arjun.mehta", "client": "hospital.portal",
    "vendor": "reliable.partner", "super_admin": "platform.owner",
}


def main() -> None:
    client = TestClient(app)
    for path, roles in CALLS:
        for role in roles:
            params = {"role": role} if role else {}
            r = client.get(f"/api/{path}", params=params)
            r.raise_for_status()
            slug = path.replace("/", "_") + (f"_{role}" if role else "")
            out = OUT / f"{slug}.json"
            out.write_text(json.dumps(r.json()), encoding="utf-8")
            print(f"baked {out.relative_to(OUT.parent.parent)}")

    token = client.post("/api/ops/auth/login",
                        json={"username": "arjun.mehta", "password": "demo123"}).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    for path in OPS_CALLS:
        r = client.get(f"/api/{path}", headers=headers)
        r.raise_for_status()
        out = OUT / f"{path.replace('/', '_')}.json"
        out.write_text(json.dumps(r.json()), encoding="utf-8")
        print(f"baked {out.relative_to(OUT.parent.parent)}")

    for portal, paths in PORTAL_CALLS.items():
        portal_token = client.post(
            "/api/ops/auth/login",
            json={"username": PORTAL_USERS[portal], "password": "demo123"},
        ).json()["token"]
        portal_headers = {"Authorization": f"Bearer {portal_token}"}
        for path in paths:
            r = client.get(f"/api/{path}", params={"portal": portal}, headers=portal_headers)
            r.raise_for_status()
            out = OUT / f"{path.replace('/', '_')}_{portal}.json"
            out.write_text(json.dumps(r.json()), encoding="utf-8")
            print(f"baked {out.relative_to(OUT.parent.parent)}")

    clinical_token = client.post(
        "/api/ops/auth/login",
        json={"username": "reception.riya", "password": "demo123"},
    ).json()["token"]
    clinical_headers = {"Authorization": f"Bearer {clinical_token}"}
    listing = client.get("/api/ops/prescriptions", headers=clinical_headers)
    listing.raise_for_status()
    clinical = {"ops_prescriptions": listing.json()}
    for item in listing.json()["prescriptions"]:
        document = client.get(f"/api/ops/prescriptions/{item['prescription_id']}", headers=clinical_headers)
        document.raise_for_status()
        clinical[f"ops_prescriptions_{item['prescription_id']}"] = document.json()
    for slug, payload in clinical.items():
        out = OUT / f"{slug}.json"
        out.write_text(json.dumps(payload), encoding="utf-8")
        print(f"baked {out.relative_to(OUT.parent.parent)}")


if __name__ == "__main__":
    main()
