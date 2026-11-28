# Business Requirements Document

## 1. Product intent

VitalView Enterprise is a multi-tenant business operating system for companies that sell, install, maintain and finance laboratory and diagnostic equipment used by hospitals and diagnostic centres. It is not a hospital information system and does not manage patients, clinical orders or electronic medical records.

The product replaces disconnected CRM sheets, service WhatsApp groups, warranty registers, stock files and accounting exports with one accountable lifecycle:

`Lead → quotation → customer PO → delivery → installation → warranty → AMC → PM → breakdown → engineer → parts → invoice → payment → feedback → insight`

## 2. Business outcomes and measures

| Outcome | Business problem solved | Success measure |
|---|---|---|
| Installed-base control | Serial numbers, sites and coverage are fragmented | ≥99.5% assets have current site, model, status and coverage |
| Predictable service | Tickets are assigned informally and SLAs are invisible | ≥92% response SLA; ≥85% first-time fix |
| Recurring revenue retention | AMC renewals start after expiry | 100% renewals opened 90 days before expiry |
| Service-ready inventory | Parts are either unavailable or overstocked | <2% stockout-related service delays; 15% lower working capital |
| Faster order-to-cash | Delivery, installation and invoicing are disconnected | 20% shorter order-to-invoice cycle; lower DSO |
| Accountable execution | Management cannot reconstruct decisions | 100% material state changes audited |
| Actionable intelligence | Dashboards explain the past but not the next action | Every material insight has impact, confidence, owner and recommendation |

## 3. Personas and portals

| Portal | Primary personas | Needs |
|---|---|---|
| Employee | sales, operations, engineers, warehouse, finance, leadership | execute day-to-day workflows and see only authorized actions |
| Hospital client | lab director, biomedical engineer, procurement contact | installed-base visibility, service requests, PM calendar, contracts and invoices |
| Vendor/OEM | partner manager, parts coordinator, quality manager | downstream demand, purchase orders, installed-base quality and shared cases |
| Super admin | SaaS operations and support | tenant lifecycle, plans, health, access and cross-tenant operational metadata |

## 4. Functional scope

1. Authentication, MFA-ready identity federation, sessions and granular RBAC.
2. Organization, branch, department, employee and territory management.
3. Hospital accounts, sites, contacts, credit terms and client portal access.
4. OEM/vendor onboarding, catalogue, pricing, lead time and quality performance.
5. Lead, opportunity, activity, quotation and sales-order management.
6. Delivery, machine serialization, installation, commissioning and acceptance.
7. Warranty, AMC coverage, SLA, profitability and renewal management.
8. Preventive-maintenance plans, schedules, capacity and compliance.
9. Breakdown requests, dispatch, work orders, labor, parts, resolution and escalation.
10. Multi-warehouse inventory, lots/serials, reservations and movements.
11. Requisition, approval, purchase order, receipt and quality inspection.
12. Invoices, payments, allocation, credits, tax and accounts receivable.
13. Feedback, NPS/CSAT, detractor recovery and closed-loop ownership.
14. Email, SMS, WhatsApp and in-app notification orchestration.
15. Immutable audit, unified activity timelines and attachments.
16. Operational reports, executive BI and predictive/prescriptive insights.

## 5. Representative business rules

- A machine serial number is unique inside a tenant and belongs to one client site at a time.
- Installation cannot be accepted until mandatory checklist items and commissioning readings pass.
- Warranty starts from accepted commissioning unless an approved commercial exception exists.
- A breakdown request derives SLA targets from the active contract and priority; changes are audited.
- Parts consumption creates an inventory issue and cannot make available stock negative.
- Invoice balance equals invoiced value less allocated payments and credit notes.
- AMC renewal actions are generated at configurable 120/90/60/30-day thresholds.
- A client user may access only their account and permitted sites. An OEM user may access only its products, orders and shared quality records.
- Tenant context is enforced by PostgreSQL row-level security as a second boundary behind the API.

## 6. Out of scope for this release

- Patient, specimen, test result, clinical scheduling or EMR workflows.
- General ledger replacement; the finance module exposes integration-ready subledger records.
- Autonomous AI decisions. Models rank and recommend; authorized people approve material actions.
- Medical-device telemetry ingestion at national scale; the outbox and warehouse models make it an incremental integration.

## 7. Release strategy

- **Portfolio demo:** React, FastAPI and a generated SQLite projection; all data is synthetic and static GitHub Pages snapshots are supported.
- **Production target:** PostgreSQL OLTP, separate analytics warehouse, OIDC, Redis-backed jobs, object storage and managed messaging.
- **Pilot:** one supplier tenant, two branches, 10 client sites and one OEM; migrate master data before open tickets and finance history.

