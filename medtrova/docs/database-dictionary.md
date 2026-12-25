# Database Dictionary

## Production OLTP

The authoritative DDL is [`db/postgresql/001_oltp_schema.sql`](../db/postgresql/001_oltp_schema.sql). It defines **80 tables** in schema `app`, UUID domain keys, constrained monetary/date fields, tenant indexes and row-level security.

| Domain | Tables | Grain / responsibility |
|---|---|---|
| Tenant & IAM (14) | `tenants`, `tenant_settings`, `branches`, `departments`, `employees`, `user_accounts`, `roles`, `permissions`, `role_permissions`, `user_roles`, `user_permission_overrides`, `user_sessions`, `api_keys`, `audit_logs` | organization, identity, authorization and immutable accountability |
| Client & vendor (9) | `client_accounts`, `client_sites`, `client_contacts`, `client_portal_users`, `vendors`, `vendor_contacts`, `vendor_portal_users`, `vendor_products`, `vendor_price_lists` | external party masters and portal relationships |
| CRM & sales (9) | `leads`, `opportunities`, `opportunity_activities`, `quotations`, `quotation_items`, `sales_orders`, `sales_order_items`, `delivery_notes`, `delivery_note_items` | demand through physical fulfillment |
| Machine & installation (9) | `equipment_categories`, `equipment_models`, `machine_assets`, `asset_status_history`, `warranties`, `installations`, `installation_checklists`, `commissioning_readings`, `asset_documents` | catalogue, serialized installed base and acceptance evidence |
| Contracts & service (13) | `contracts`, `contract_assets`, `contract_slas`, `pm_plans`, `pm_schedules`, `service_requests`, `work_orders`, `work_order_assignments`, `work_order_labor`, `work_order_parts`, `work_order_checklists`, `service_escalations`, `root_cause_codes` | coverage, scheduled/preventive and reactive work execution |
| Inventory & procurement (12) | `warehouses`, `storage_locations`, `parts`, `inventory_batches`, `inventory_transactions`, `stock_reservations`, `purchase_requisitions`, `purchase_requisition_items`, `purchase_orders`, `purchase_order_items`, `goods_receipts`, `goods_receipt_items` | stock truth and procure-to-receipt |
| Finance (7) | `invoices`, `invoice_lines`, `payments`, `payment_allocations`, `credit_notes`, `credit_note_lines`, `tax_rates` | service subledger and receivables |
| Experience & integration (7) | `notification_templates`, `notifications`, `activity_timeline`, `feedback_surveys`, `feedback_responses`, `attachments`, `integration_outbox` | communications, customer voice, files and reliable events |

### High-value fields

| Table.field | Definition |
|---|---|
| `machine_assets.status` | current operational lifecycle state; history remains in `asset_status_history` |
| `contracts.value` | contracted amount in tenant base currency for the stated term |
| `contract_slas.resolution_minutes` | contractual resolution target for a priority |
| `service_requests.first_response_at` | first meaningful human/system response used for SLA reporting |
| `work_order_labor.billable_minutes` | approved billable duration; raw timestamps remain available |
| `inventory_transactions.quantity` | signed immutable movement; stock is derived/snapshotted, not silently overwritten |
| `invoices.balance_due` | open amount after posted allocations and credits |
| `integration_outbox.published_at` | null until an event is safely acknowledged by the broker/consumer boundary |

## Analytics star schema

[`db/postgresql/002_analytics_star_schema.sql`](../db/postgresql/002_analytics_star_schema.sql) defines 10 dimensions and 10 facts.

| Fact | Grain | Measures |
|---|---|---|
| `fact_sales_pipeline` | opportunity per snapshot date | expected/weighted value, probability, age |
| `fact_sales_order` | sales order | ordered/delivered value, margin, cycle |
| `fact_invoice` | invoice | invoiced, paid, balance, cycle and overdue days |
| `fact_service_ticket` | service request | response/resolution, SLA, FTF, labor, parts cost |
| `fact_machine_daily` | machine per day | availability, downtime, errors, health and failure probability |
| `fact_pm_compliance` | PM schedule | due/completion, overdue days and on-time flag |
| `fact_inventory_snapshot` | part/tenant/day | on-hand, reserved, available, value and days of cover |
| `fact_procurement` | purchase-order line receipt | quantity, rejection, value, lead time, OTIF |
| `fact_contract_snapshot` | contract per day | ACV, recognized revenue, cost, margin, renewal/churn risk |
| `fact_customer_feedback` | response | CSAT, NPS and sentiment |

Dimensions `tenant`, `branch`, `client`, `employee`, `machine`, `part`, `vendor` and `contract` use SCD Type 2 fields (`effective_from`, `effective_to`, `is_current`).

## Demo database

`db/schema_ops.sql` is a reduced SQLite projection, not the production schema. It supports a one-command portfolio demo with 60 clients, 1,453 assets, 125 identities, multiple branches/warehouses/OEMs and 3,600 service tickets.

