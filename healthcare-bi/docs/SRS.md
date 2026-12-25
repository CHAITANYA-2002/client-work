# Software Requirements Specification

## 1. System boundaries

Yantrabook owns commercial, installed-base, field-service, stock and service-finance records. It integrates with accounting/ERP, OEM systems, messaging gateways, identity providers and optional machine telemetry. Patient data is prohibited.

## 2. Functional requirements

Requirements use `FR-<domain>-<number>` identifiers for traceability.

### Identity and tenancy

- **FR-IAM-01:** authenticate users through OIDC or the local demo adapter.
- **FR-IAM-02:** compute effective permissions from role grants and explicit user allow/deny overrides.
- **FR-IAM-03:** enforce portal, tenant, branch, client-site and vendor scope at API and database layers.
- **FR-IAM-04:** record login, permission, export and material state-change events.
- **FR-IAM-05:** support MFA policy, session revocation, account lockout and API key scopes.

### Commercial lifecycle

- **FR-CRM-01:** capture, score, assign and progress leads and opportunities.
- **FR-CRM-02:** version quotations with item, discount, tax and approval evidence.
- **FR-SALES-01:** convert an accepted quote and customer PO into a sales order without re-keying.
- **FR-SALES-02:** control order state transitions and partial delivery.

### Equipment lifecycle

- **FR-AST-01:** serialize every delivered machine and preserve its site/status history.
- **FR-INS-01:** schedule installation and capture readiness, commissioning readings, training and acceptance.
- **FR-CON-01:** derive warranty dates and connect assets to AMC coverage and SLAs.
- **FR-CON-02:** score renewal probability and create time-bound renewal work.

### Service and maintenance

- **FR-PM-01:** generate PM schedules from model plans and contract coverage.
- **FR-SVC-01:** accept requests from employees, clients, email, API and messaging channels.
- **FR-SVC-02:** select SLA targets from contract, priority and service calendar.
- **FR-SVC-03:** dispatch engineers by skill, geography, availability and workload.
- **FR-SVC-04:** capture labor, parts, checklists, root cause, resolution, client sign-off and feedback.
- **FR-SVC-05:** escalate at configurable warning and breach thresholds.

### Supply chain and finance

- **FR-INV-01:** track quantity by part, warehouse, location, batch/lot and serial.
- **FR-INV-02:** reserve and issue parts against work, with immutable transactions.
- **FR-PRC-01:** enforce requisition and purchase-order approval limits.
- **FR-PRC-02:** capture partial receipt, rejection, quality status and landed cost.
- **FR-FIN-01:** issue itemized invoices from orders, installations, work and contracts.
- **FR-FIN-02:** record payments and allocate them partially across invoices.
- **FR-FIN-03:** expose AR ageing, DSO and collection priority.

### Intelligence and communication

- **FR-NOT-01:** render templates and deliver in-app, email, SMS and WhatsApp notifications idempotently.
- **FR-BI-01:** publish governed KPIs from a separate star schema.
- **FR-AI-01:** return machine failure, churn, renewal, stockout and SLA-risk scores with explanatory signals.
- **FR-AI-02:** attach a recommended action, confidence, estimated impact and accountable owner to every surfaced insight.

## 3. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-SEC-01 | OWASP ASVS-aligned controls; secrets outside source; encryption in transit and at rest. |
| NFR-SEC-02 | Deny-by-default authorization; tenant RLS; audit logs append-only to application roles. |
| NFR-PERF-01 | P95 API read <400 ms and command <800 ms at pilot scale. |
| NFR-SCALE-01 | Stateless API nodes; partition high-volume event/audit facts; read replicas for reporting. |
| NFR-AVL-01 | 99.9% monthly production availability; graceful degradation of analytics and notifications. |
| NFR-RPO-01 | Production RPO ≤15 min and RTO ≤2 h; quarterly restore test. |
| NFR-UX-01 | Responsive at 360 px; WCAG 2.2 AA target; keyboard command palette. |
| NFR-OBS-01 | Structured logs, correlation IDs, traces, RED metrics and business SLA metrics. |
| NFR-DATA-01 | UTC timestamps, explicit tenant/currency/timezone, idempotent integration events. |
| NFR-TEST-01 | Unit, API authorization, transition, migration and end-to-end critical-path tests in CI. |

## 4. State transitions

- Sales order: `draft → submitted → approved → fulfilled → closed`; rejection/cancellation requires reason.
- Installation: `draft → scheduled → in_progress → commissioned → accepted`; acceptance requires mandatory evidence.
- Service request: `open → triaged → assigned → in_progress → resolved → closed`; reopen increments the counter.
- Purchase order: `draft → submitted → approved → sent → partially_received → received → closed`.
- Invoice: `draft → issued → partially_paid → paid`; credits retain the original record.

## 5. Acceptance criteria

- A client login cannot retrieve another hospital's assets even with a known identifier.
- A user without `finance.manage` receives HTTP 403 when posting a payment.
- Resolving a breakdown updates the work order, machine availability timeline, audit log and integration outbox atomically.
- A PM completion outside its window is visible in PM compliance without changing the original due date.
- Static demo mode loads the same four portal experiences and clearly disables server mutations.

