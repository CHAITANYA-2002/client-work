"""Authentication and granular RBAC for the enterprise demo API.

The public demo uses PBKDF2-HMAC credentials and short-lived signed bearer
tokens without external services. Production deployment swaps this adapter for
OIDC while retaining the same permission contract used by endpoints.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
import time

from fastapi import Depends, Header, HTTPException

from .database import connect as _db

LOCAL_SECRET = "medtrova-local-demo-key-change-in-production"
if os.getenv("DATABASE_URL") and os.getenv("MEDTROVA_TOKEN_SECRET", LOCAL_SECRET) == LOCAL_SECRET:
    raise RuntimeError("MEDTROVA_TOKEN_SECRET must be set when the API uses a hosted database")
SECRET = os.getenv("MEDTROVA_TOKEN_SECRET", LOCAL_SECRET).encode()
TOKEN_TTL = int(os.getenv("MEDTROVA_TOKEN_TTL_SECONDS", "43200"))

# Login throttling: after MAX_FAILURES consecutive failures for a username,
# reject attempts for LOCKOUT_SECONDS. In-process state is intentional here —
# a single API process serves the demo; production would back this with
# Redis or the identity provider's own lockout policy.
MAX_LOGIN_FAILURES = int(os.getenv("MEDTROVA_MAX_LOGIN_FAILURES", "5"))
LOCKOUT_SECONDS = int(os.getenv("MEDTROVA_LOCKOUT_SECONDS", "300"))
_login_failures: dict[str, tuple[int, float]] = {}  # username -> (count, locked_until)


def _check_lockout(username: str) -> None:
    count, locked_until = _login_failures.get(username, (0, 0.0))
    if count >= MAX_LOGIN_FAILURES and time.time() < locked_until:
        retry_in = int(locked_until - time.time())
        raise HTTPException(429, f"too many failed attempts — retry in {retry_in}s")


def _record_failure(username: str) -> None:
    count, _ = _login_failures.get(username, (0, 0.0))
    _login_failures[username] = (count + 1, time.time() + LOCKOUT_SECONDS)


def _clear_failures(username: str) -> None:
    _login_failures.pop(username, None)


def _sign(payload: str) -> str:
    return hmac.new(SECRET, payload.encode(), hashlib.sha256).hexdigest()


def issue_token(username: str) -> str:
    payload = f"{username}|{int(time.time()) + TOKEN_TTL}|{secrets.token_hex(6)}"
    encoded = base64.urlsafe_b64encode(payload.encode()).decode().rstrip("=")
    return f"{encoded}.{_sign(payload)}"


def verify_token(token: str) -> str:
    try:
        encoded, signature = token.split(".", 1)
        payload = base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)).decode()
        username, expires_at, _nonce = payload.split("|", 2)
    except (ValueError, UnicodeDecodeError):
        raise HTTPException(401, "malformed bearer token")
    if not hmac.compare_digest(_sign(payload), signature):
        raise HTTPException(401, "invalid token signature")
    if time.time() > int(expires_at):
        raise HTTPException(401, "token expired")
    return username


def _permissions(conn, user_id: int, role: str) -> list[str]:
    granted = {
        row[0] for row in conn.execute(
            """SELECT p.code FROM permissions p
               JOIN role_permissions rp ON rp.permission_id=p.permission_id
               JOIN roles r ON r.role_id=rp.role_id WHERE r.code=?""",
            (role,),
        )
    }
    for code, effect in conn.execute(
        """SELECT p.code,o.effect FROM user_permission_overrides o
           JOIN permissions p ON p.permission_id=o.permission_id WHERE o.user_id=?""",
        (user_id,),
    ):
        granted.discard(code) if effect == "deny" else granted.add(code)
    return sorted(granted)


def _user_context(conn, username: str) -> dict:
    row = conn.execute(
        """SELECT u.user_id,u.username,u.full_name,u.role,u.portal,u.active,u.tenant_id,
                  u.branch_id,u.hospital_id,u.vendor_id,u.department,u.designation,
                  t.name AS tenant_name,b.name AS branch_name
           FROM users u LEFT JOIN tenants t USING(tenant_id)
           LEFT JOIN branches b USING(branch_id) WHERE u.username=?""",
        (username,),
    ).fetchone()
    if not row or not row["active"]:
        raise HTTPException(401, "account is inactive or no longer exists")
    return {
        "id": row["user_id"], "username": row["username"], "name": row["full_name"],
        "role": row["role"], "portal": row["portal"], "tenant_id": row["tenant_id"],
        "tenant_name": row["tenant_name"], "branch_id": row["branch_id"],
        "branch_name": row["branch_name"], "hospital_id": row["hospital_id"],
        "vendor_id": row["vendor_id"], "department": row["department"],
        "designation": row["designation"], "permissions": _permissions(conn, row["user_id"], row["role"]),
    }


def login(username: str, password: str, client: str = "") -> dict:
    """Check credentials. ``client`` scopes the lockout to one address."""
    lockout_key = f"{username}|{client}"
    _check_lockout(lockout_key)
    conn = _db()
    row = conn.execute(
        """SELECT user_id,username,pass_salt,pass_hash,password_algo,password_iterations,active
           FROM users WHERE username=?""",
        (username,),
    ).fetchone()
    if not row:
        conn.close()
        _record_failure(lockout_key)
        raise HTTPException(401, "invalid username or password")
    if row["password_algo"] == "pbkdf2_sha256":
        candidate = hashlib.pbkdf2_hmac(
            "sha256", password.encode(), row["pass_salt"].encode(), row["password_iterations"]
        ).hex()
    else:  # compatibility with V1 data before the enterprise seed is run
        candidate = hashlib.sha256((row["pass_salt"] + password).encode()).hexdigest()
    if not hmac.compare_digest(candidate, row["pass_hash"]):
        conn.close()
        _record_failure(lockout_key)
        raise HTTPException(401, "invalid username or password")
    if not row["active"]:
        conn.close()
        raise HTTPException(403, "account deactivated — contact an administrator")
    _clear_failures(lockout_key)
    user = _user_context(conn, row["username"])
    conn.execute("UPDATE users SET last_login_on=datetime('now') WHERE user_id=?", (row["user_id"],))
    conn.commit()
    conn.close()
    return {"token": issue_token(row["username"]), "expires_in": TOKEN_TTL, "user": user}


def current_user(authorization: str | None = Header(None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "missing bearer token")
    username = verify_token(authorization.removeprefix("Bearer "))
    conn = _db()
    try:
        return _user_context(conn, username)
    finally:
        conn.close()


def require_permissions(*permission_codes: str, any_of: bool = False):
    """Require explicit permissions; administrators still receive them via data."""

    def guard(user: dict = Depends(current_user)) -> dict:
        actual = set(user["permissions"])
        checks = [code in actual for code in permission_codes]
        allowed = any(checks) if any_of else all(checks)
        if permission_codes and not allowed:
            raise HTTPException(403, f"missing permission: {' or '.join(permission_codes)}")
        return user

    return guard


def require(*roles: str):
    """V1 compatibility guard; new endpoints use ``require_permissions``."""
    allowed = set(roles) | {"admin", "super_admin"}

    def guard(user: dict = Depends(current_user)) -> dict:
        if user["role"] not in allowed:
            raise HTTPException(403, f"role {user['role']!r} cannot access this module")
        return user

    return guard
