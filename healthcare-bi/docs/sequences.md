# Sequence Diagrams

## Quote to commissioned machine

```mermaid
sequenceDiagram
  actor Sales
  participant API
  participant OLTP
  participant Finance
  participant Warehouse
  participant Engineer
  participant Client
  Sales->>API: Accept quotation + customer PO
  API->>OLTP: Validate permission, credit and quote version
  API->>OLTP: Create sales order + outbox event
  OLTP-->>Warehouse: Order approved event
  Warehouse->>API: Dispatch serialized machine
  API->>OLTP: Delivery note + proof of delivery
  API-->>Engineer: Installation assignment
  Engineer->>API: Checklist + commissioning readings + training
  API->>OLTP: Validate mandatory evidence
  Client->>API: Digital acceptance
  API->>OLTP: Activate asset and warranty atomically
  OLTP-->>Finance: Installation accepted event
  Finance->>API: Issue invoice
```

## Breakdown service and spare consumption

```mermaid
sequenceDiagram
  actor Client
  participant API
  participant Contract
  participant Dispatch
  participant Engineer
  participant Inventory
  participant OLTP
  Client->>API: Raise breakdown for serial number
  API->>Contract: Resolve coverage and SLA
  API->>OLTP: Create request, SLA clock and audit event
  API->>Dispatch: Rank engineer by skill, geography and load
  Dispatch-->>Engineer: Assign work order
  Engineer->>API: Accept and start travel/work
  Engineer->>Inventory: Reserve likely parts
  Engineer->>API: Diagnose, consume part, record labor and root cause
  API->>Inventory: Commit inventory issue
  API->>OLTP: Resolve work and machine downtime
  API-->>Client: Resolution summary and feedback request
```

## Authentication and permission enforcement

```mermaid
sequenceDiagram
  actor User
  participant Portal
  participant IdP
  participant API
  participant PG as PostgreSQL/RLS
  User->>Portal: Sign in
  Portal->>IdP: OIDC Authorization Code + PKCE
  IdP-->>Portal: ID/access token after MFA policy
  Portal->>API: Request + bearer token
  API->>API: Verify token, role grants, overrides and resource action
  API->>PG: SET LOCAL app.current_tenant_id
  PG->>PG: Apply row-level security policy
  PG-->>API: Only scoped rows
  API-->>Portal: Response or 403
```

## Actionable insight to measured outcome

```mermaid
sequenceDiagram
  participant DW as Analytics warehouse
  participant Model as Risk scoring
  participant API
  actor Manager
  participant Workflow
  DW->>Model: Machine history, PM recency, errors and parts
  Model-->>API: Risk score + explanatory signals + confidence
  API-->>Manager: Finding, impact and recommended action
  Manager->>API: Approve and assign inspection action
  API->>Workflow: Create permissioned PM/work order
  Workflow-->>DW: Completion, findings and avoided/actual failure outcome
  DW->>Model: Evaluation and drift dataset
```

