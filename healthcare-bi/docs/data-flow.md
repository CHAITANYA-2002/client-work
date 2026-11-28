# Data Flow Diagram

## Level 0 context

```mermaid
flowchart LR
  EMP[Employees] -->|commercial, service, stock, finance actions| VV((VitalView Enterprise))
  HOS[Hospital clients] -->|requests, acceptance, feedback| VV
  OEM[OEM and vendors] -->|catalogue, order, quality and shipment data| VV
  IDP[Identity provider] <-->|identity and MFA claims| VV
  MSG[Email / SMS / WhatsApp] <-->|delivery and replies| VV
  ERP[Accounting / ERP] <-->|invoices, payments, taxes| VV
  TEL[Machine telemetry] -->|health and usage signals| VV
  VV -->|role-scoped workflows, reports and recommendations| EMP & HOS & OEM
```

## Level 1 processes and stores

```mermaid
flowchart TB
  A["1. Commercial management"]
  B["2. Equipment lifecycle"]
  C["3. Service execution"]
  D["4. Supply chain"]
  E["5. Billing & collection"]
  F["6. Communication & feedback"]
  G["7. Analytics & AI"]
  M[("Master data")]
  T[("OLTP transactions")]
  O[("Integration outbox")]
  X[("Files / evidence")]
  W[("Analytics warehouse")]
  A --> T
  A <--> M
  A --> B
  B <--> T
  B --> C
  C <--> T
  C <--> D
  D <--> T
  B & C --> E
  E <--> T
  A & B & C & D & E --> O
  O --> F
  B & C --> X
  T -->|CDC / ELT| W
  W --> G
  G -->|scored, explainable recommendations| A & C & D & E
  F -->|responses and delivery status| T
```

## Data classification

| Class | Examples | Controls |
|---|---|---|
| Restricted | password hashes, tokens, API secrets | secret manager, hashing, least privilege, never in analytics |
| Confidential | contacts, prices, invoices, service notes | tenant RLS, encryption, field/export permission, audit |
| Internal | asset status, operational KPIs, inventory | tenant/portal scope and role permissions |
| Public/demo | synthetic catalogue and generated portfolio data | visibly labelled synthetic; no real identifiers |

