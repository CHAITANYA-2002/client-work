# Business Workflow State Machines

Every material workflow in Yantrabook is a server-enforced state machine —
illegal transitions return HTTP 409 with the allowed moves. These diagrams
render directly on GitHub.

## Machine (asset) lifecycle

```mermaid
stateDiagram-v2
    [*] --> ordered : sales order confirmed
    ordered --> installed : commissioning + client acceptance
    installed --> operational
    operational --> under_maintenance : breakdown ticket opened
    under_maintenance --> operational : assigned engineer resolves
    operational --> decommissioned : end of life
    under_maintenance --> decommissioned : beyond economic repair
    decommissioned --> [*]
    note right of decommissioned
        Decommissioned machines refuse
        new service tickets (409)
    end note
```

## Service ticket lifecycle

```mermaid
stateDiagram-v2
    [*] --> open : raised by provider staff or hospital portal
    open --> in_progress : engineer takes it / dispatch assigns
    in_progress --> resolved : assigned engineer only
    resolved --> closed : service desk only (never the engineer)
    closed --> [*]
    note right of open
        One open ticket per machine per type —
        duplicates rejected (409)
    end note
    note right of in_progress
        Assignee must be an ACTIVE technician.
        Engineers can take tickets themselves but
        cannot hand them to someone else.
    end note
```

**Ownership matrix**

| Action | Engineer | Dispatch / Ops | Hospital portal |
|---|---|---|---|
| Raise ticket | ✔ | ✔ | ✔ (own machines only) |
| Assign to others | ✖ 403 | ✔ | ✖ 403 |
| Take (self-assign) | ✔ | ✔ | ✖ 403 |
| Resolve | ✔ own tickets only | ✔ | ✖ 403 |
| Close | ✖ 403 | ✔ | ✖ 403 |

## Sales order lifecycle

```mermaid
stateDiagram-v2
    [*] --> quote
    quote --> confirmed
    quote --> cancelled
    confirmed --> shipped
    confirmed --> cancelled
    shipped --> installed
    installed --> closed
    closed --> [*]
    cancelled --> [*]
    note right of cancelled
        Terminal. Cancelled orders cannot be
        revived, and their invoices refuse
        payment (credit/void instead).
    end note
```

## Invoice & payment rules

- An invoice is created when an order ships; `paid_on IS NULL` = outstanding.
- Recording a payment is `finance.manage` only, writes a `payments` row, and
  is **idempotent-guarded**: paying a paid invoice returns 409.
- AR aging buckets (current / 1–30 / 31–60 / 60+) derive from `due_on`, never
  stored — they cannot drift from reality.

## Where the rules live

| Rule | Enforced in | Regression test |
|---|---|---|
| Order transition map | `api/ops.py` `ORDER_TRANSITIONS` | `test_order_status_is_a_state_machine` |
| Ticket action guards | `api/ops.py` `TICKET_ACTION_FROM` | `test_ticket_lifecycle_guards` |
| Engineer ownership | `api/ops.py` `update_ticket` | `test_engineer_ownership_rules` |
| Client write scope | `api/ops.py` `create_ticket` | `test_client_cannot_open_ticket_on_foreign_asset` |
| Cancelled-order payment | `api/ops.py` `pay_invoice` | `test_cancelled_orders_refuse_payment` |
| Non-negative stock | `api/ops.py` `adjust_stock` | `test_stock_adjustment_is_validated` |
