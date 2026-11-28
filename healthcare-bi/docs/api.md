# API Documentation

Interactive OpenAPI is available at `/docs` when FastAPI is running. All `/api/ops/*` endpoints except login require `Authorization: Bearer <token>`.

## Authorization contract

The token identifies a user; the API reloads current account status, portal, tenant, linked client/vendor scope and effective permissions for every request. New APIs use granular strings such as `service.view`, `service.manage` and `finance.manage`. HTTP 403 means the identity is valid but lacks the action.

## Enterprise endpoints

| Method | Path | Permission | Purpose |
|---|---|---|---|
| POST | `/api/ops/auth/login` | public | authenticate the local demo adapter |
| GET | `/api/ops/auth/me` | authenticated | current portal, scope and effective permissions |
| GET | `/api/ops/platform?portal=` | authenticated | scoped command-centre, metrics, actions, risks and activity |
| GET | `/api/ops/search?q=` | per-result resource view | global search constrained by permission and portal scope |
| PATCH | `/api/ops/notifications/{id}/read` | `notifications.view` | mark an owned/scoped notification read |
| GET | `/api/ops/hospitals` | `clients.view` | client account list and operating context |
| GET | `/api/ops/assets` | `assets.view` | installed fleet; hospital/OEM users receive scoped rows |
| GET | `/api/ops/tickets` | `service.view` | service queue; hospital users receive their own tickets |
| POST | `/api/ops/tickets` | `service.manage` | open service request and update machine availability |
| PATCH | `/api/ops/tickets/{id}` | `service.manage` | assign, resolve or close controlled workflow |
| GET | `/api/ops/orders` | `sales.view` or `finance.view` | quote/order pipeline |
| PATCH | `/api/ops/orders/{id}/status` | `sales.manage` | controlled order transition |
| GET | `/api/ops/invoices` | `finance.view` | invoice and AR ageing view |
| PATCH | `/api/ops/invoices/{id}/pay` | `finance.manage` | record receipt and payment entry |
| GET | `/api/ops/parts` | `inventory.view` | part catalogue, levels and recent consumption |
| PATCH | `/api/ops/parts/{id}/stock` | `inventory.manage` | audited stock adjustment and transaction |
| GET | `/api/ops/users` | `users.view` | employee/access directory |
| PATCH | `/api/ops/users/{id}/active` | `users.manage` | activate/deactivate account; self-deactivation blocked |

## Example

```http
POST /api/ops/auth/login
Content-Type: application/json

{"username":"arjun.mehta","password":"demo123"}
```

```json
{
  "token": "<signed-demo-token>",
  "expires_in": 43200,
  "user": {
    "role": "admin",
    "portal": "employee",
    "tenant_name": "Reliable Diagnostics India",
    "permissions": ["assets.manage", "assets.view", "service.manage"]
  }
}
```

## Error envelope

FastAPI returns `{ "detail": "human-readable reason" }` with standard status codes: 400 validation/state error, 401 missing/expired identity, 403 denied action, 404 absent or out-of-scope entity, 409 state conflict.

## Production API conventions

- `/api/v1` version prefix, UUID resource identifiers and cursor pagination.
- `Idempotency-Key` on externally retried commands and `ETag`/`If-Match` on contested updates.
- Correlation ID on every request, audit event and outbox event.
- ISO 8601 UTC timestamps; explicit currency; minor units never inferred.
- OpenAPI-generated clients and additive compatibility within a version.

