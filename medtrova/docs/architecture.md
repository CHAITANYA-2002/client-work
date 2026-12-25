# System Architecture

## Logical architecture

```mermaid
flowchart LR
  subgraph Channels
    EMP["Employee portal"]
    CLI["Hospital client portal"]
    OEM["OEM/vendor portal"]
    ADM["Super admin console"]
  end
  subgraph Edge
    CDN["CDN + WAF"]
    API["FastAPI application API"]
    IAM["OIDC / MFA identity provider"]
  end
  subgraph Domain["Modular domain services"]
    CRM["CRM & sales"]
    AST["Assets & installation"]
    SVC["Contracts, PM & service"]
    SCM["Inventory & procurement"]
    FIN["Billing & payments"]
    COM["Notifications & feedback"]
  end
  subgraph Data
    PG[("PostgreSQL OLTP\n80 normalized tables + RLS")]
    REDIS[("Redis cache / job state")]
    OBJ[("Object storage")]
    BUS["Event bus / outbox relay"]
    DW[("Analytics warehouse\n20 dimensions/facts")]
  end
  subgraph Intelligence
    ETL["CDC / ELT transformations"]
    BI["Semantic metrics & reports"]
    ML["Risk scoring services"]
  end
  EMP & CLI & OEM & ADM --> CDN --> API
  API <--> IAM
  API --> CRM & AST & SVC & SCM & FIN & COM
  CRM & AST & SVC & SCM & FIN & COM --> PG
  API --> REDIS
  API --> OBJ
  PG --> BUS --> COM
  PG --> ETL --> DW
  DW --> BI & ML
  BI & ML --> API
```

## Architectural decisions

1. **Modular monolith first.** Commercial, service and finance modules share transactions and master data. Module boundaries and an outbox allow later extraction without starting with distributed failure modes.
2. **PostgreSQL is the OLTP authority.** Every tenant-owned row carries `tenant_id`; API authorization is reinforced with row-level security.
3. **Analytics is physically separate.** Operational queries never scan reporting facts. Slowly changing dimensions preserve historical organization, client, employee and machine attributes.
4. **Permission, not role, is the API contract.** Roles package grants; overrides handle exceptions; scope restricts which rows a granted action may touch.
5. **Outbox for reliable integrations.** Domain writes and the event to be published commit together. Consumers are idempotent.
6. **Human-governed AI.** Predictions are advisory. Recommended actions enter ordinary permissioned workflows and outcomes feed future model evaluation.

## Deployable topology

```mermaid
flowchart TB
  USER["Browser / mobile web"] --> DNS["DNS + CDN + WAF"]
  DNS --> WEB["Static React assets"]
  DNS --> LB["HTTPS load balancer"]
  LB --> API1["API replica A"] & API2["API replica B"]
  API1 & API2 --> PGW[("PostgreSQL primary")]
  PGW --> PGR[("Read replica")]
  API1 & API2 --> CACHE[("Redis")]
  API1 & API2 --> STORE[("Object storage")]
  API1 & API2 --> OTEL["OpenTelemetry collector"]
  PGW --> CDC["CDC / scheduled ELT"] --> DWH[("Analytics warehouse")]
  WORKER["Outbox + notification workers"] --> PGW
  WORKER --> MSG["Email / SMS / WhatsApp"]
```

## Repository mapping

| Path | Responsibility |
|---|---|
| `web/` | React portal shell, permission-aware navigation, workflow workspaces and static snapshots |
| `api/` | FastAPI auth, granular permissions, portal scoping, business commands and BI reads |
| `db/postgresql/` | production OLTP and analytics DDL |
| `db/schema_ops.sql` | reduced SQLite projection used by the portable demo |
| `etl/` | synthetic source generation, clinical BI example pipeline and enterprise demo seed |
| `docs/` | product, system, data, API and operations documentation |

