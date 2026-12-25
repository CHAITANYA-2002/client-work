# Security Policy

VitalView Enterprise is a portfolio demonstration system seeded exclusively
with synthetic data. It still applies real controls, because the controls are
part of what it demonstrates.

## Implemented controls

| Area | Control |
|---|---|
| Credentials | PBKDF2-HMAC-SHA256 password hashing with per-user salts |
| Sessions | HMAC-signed bearer tokens with expiry (`VITALVIEW_TOKEN_TTL_SECONDS`) |
| Brute force | Per-account lockout after repeated failures (429) |
| Authorization | Granular permission codes checked per endpoint; role → permission mapping with per-user overrides |
| Row scope | Hospital-portal users read/write only their site; OEM vendors only their branded fleet |
| Input | Typed Pydantic request contracts; parameterized SQL throughout (no string-built values) |
| Audit | Every write endpoint records an immutable `audit_events` row with actor, action, resource and detail |
| Errors | Unhandled exceptions are logged server-side and never returned to clients |
| Secrets | Signing key and CORS origins come from environment variables (see `.env.example`) |

## Known demo limitations (deliberate)

- Lockout state is in-process (single API instance); production would use a
  shared store or the identity provider's policy.
- No refresh-token rotation — the demo issues a single short-lived token.
- SQLite is the runtime store; the PostgreSQL DDL under `db/postgresql/`
  (with tenant row-level security) is the production design.

## Reporting

Open a GitHub issue with the `security` label. Do not include exploit details
in public issues for anything you believe is sensitive.
