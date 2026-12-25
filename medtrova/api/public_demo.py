"""Guards for the shared public demo, where every visitor uses the same logins.

Off by default. With ``MEDTROVA_PUBLIC_DEMO=1`` each browser sees only the
prescriptions it created, and usage is capped per visitor and per day.
"""

from __future__ import annotations

import hashlib
import hmac
import os
import re
from datetime import date

from fastapi import Header, HTTPException, Request

from .auth import SECRET

VISITOR_ID = re.compile(r"[A-Za-z0-9-]{16,64}")
AI_PER_VISITOR = int(os.getenv("MEDTROVA_AI_DRAFTS_PER_VISITOR_DAY", "10"))
AI_PER_DAY = int(os.getenv("MEDTROVA_AI_DRAFTS_PER_DAY", "200"))
PRESCRIPTIONS_PER_VISITOR = 20
PRESCRIPTIONS_PER_DAY = 1000
NEUTRAL_ISSUE = "Issue reported from the public demo"


def is_public() -> bool:
    return os.getenv("MEDTROVA_PUBLIC_DEMO") == "1"


def client_address(request: Request) -> str:
    # Vercel overwrites this header, so visitors cannot forge it there.
    forwarded = request.headers.get("x-real-ip") if os.getenv("VERCEL") else None
    return forwarded or (request.client.host if request.client else "unknown")


def visitor(x_demo_visitor: str | None = Header(None)) -> str | None:
    """The browser's random id, or None outside the public demo."""
    if not is_public():
        return None
    return x_demo_visitor if x_demo_visitor and VISITOR_ID.fullmatch(x_demo_visitor) else None


def visitor_scope(visitor_id: str | None, alias: str = "p") -> tuple[str, tuple]:
    """Limit prescriptions to the samples plus this visitor's own."""
    if not is_public():
        return "", ()
    return f" AND ({alias}.visitor_id IS NULL OR {alias}.visitor_id=?)", (visitor_id or "",)


def check_prescription_quota(conn, visitor_id: str | None) -> None:
    if not is_public():
        return
    if not visitor_id:
        raise HTTPException(400, "this demo needs a visitor id; reload the page and try again")
    own, total = conn.execute(
        "SELECT COALESCE(SUM(CASE WHEN visitor_id=? THEN 1 ELSE 0 END),0),COUNT(*) FROM prescriptions",
        (visitor_id,)).fetchone()
    if own >= PRESCRIPTIONS_PER_VISITOR or total >= PRESCRIPTIONS_PER_DAY:
        raise HTTPException(429, "demo limit reached; the demo resets every night")


def _count_ai_use(conn, day: str, client: str) -> int:
    return conn.execute(
        """INSERT INTO ai_usage(day,client,used) VALUES (?,?,1)
           ON CONFLICT(day,client) DO UPDATE SET used=ai_usage.used+1 RETURNING used""",
        (day, client)).fetchone()[0]


def check_ai_quota(conn, request: Request) -> None:
    """Spend one AI draft. Addresses are stored only as a daily keyed hash."""
    if not is_public():
        return
    day = date.today().isoformat()
    client = hmac.new(SECRET, f"{day}|{client_address(request)}".encode(), hashlib.sha256).hexdigest()[:32]
    if _count_ai_use(conn, day, client) > AI_PER_VISITOR:
        conn.commit()
        raise HTTPException(429, "you have used today's AI drafts for this demo; fill the prescription by hand")
    if _count_ai_use(conn, day, "all") > AI_PER_DAY:
        conn.commit()
        raise HTTPException(429, "the demo's AI drafts are used up for today; fill the prescription by hand")
    conn.commit()


def block_in_public(action: str) -> None:
    if is_public():
        raise HTTPException(403, f"{action} is turned off in the shared demo")


def safe_issue(conn, issue: str) -> str:
    """Other visitors can read tickets, so keep free text out of the shared demo."""
    if not is_public():
        return issue
    known = conn.execute("SELECT 1 FROM service_tickets WHERE issue=? LIMIT 1", (issue,)).fetchone()
    return issue if known else NEUTRAL_ISSUE
