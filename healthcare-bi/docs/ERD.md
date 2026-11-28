# Entity Relationship Design

The production DDL contains exactly 80 normalized OLTP tables. This diagram shows the primary lifecycle and omits secondary contact, checklist, attachment, session and audit entities for readability. The [database dictionary](database-dictionary.md) enumerates every table.

```mermaid
erDiagram
  TENANTS ||--o{ BRANCHES : owns
  TENANTS ||--o{ EMPLOYEES : employs
  EMPLOYEES ||--o| USER_ACCOUNTS : authenticates_as
  USER_ACCOUNTS ||--o{ USER_ROLES : receives
  ROLES ||--o{ USER_ROLES : assigned
  ROLES ||--o{ ROLE_PERMISSIONS : grants
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : included

  TENANTS ||--o{ CLIENT_ACCOUNTS : serves
  CLIENT_ACCOUNTS ||--o{ CLIENT_SITES : operates
  CLIENT_ACCOUNTS ||--o{ CLIENT_CONTACTS : has
  TENANTS ||--o{ VENDORS : partners
  VENDORS ||--o{ VENDOR_PRODUCTS : supplies

  LEADS ||--o| OPPORTUNITIES : converts_to
  CLIENT_ACCOUNTS ||--o{ OPPORTUNITIES : owns
  OPPORTUNITIES ||--o{ QUOTATIONS : quoted_as
  QUOTATIONS ||--|{ QUOTATION_ITEMS : contains
  QUOTATIONS ||--o| SALES_ORDERS : accepted_as
  SALES_ORDERS ||--|{ SALES_ORDER_ITEMS : contains
  SALES_ORDERS ||--o{ DELIVERY_NOTES : fulfilled_by
  DELIVERY_NOTES ||--|{ DELIVERY_NOTE_ITEMS : contains

  VENDORS ||--o{ EQUIPMENT_MODELS : manufactures
  EQUIPMENT_CATEGORIES ||--o{ EQUIPMENT_MODELS : classifies
  EQUIPMENT_MODELS ||--o{ MACHINE_ASSETS : instantiates
  CLIENT_SITES ||--o{ MACHINE_ASSETS : hosts
  MACHINE_ASSETS ||--o{ INSTALLATIONS : commissioned_by
  INSTALLATIONS ||--|{ INSTALLATION_CHECKLISTS : verifies
  INSTALLATIONS ||--|{ COMMISSIONING_READINGS : records
  MACHINE_ASSETS ||--o{ WARRANTIES : protected_by

  CLIENT_ACCOUNTS ||--o{ CONTRACTS : signs
  CONTRACTS ||--o{ CONTRACT_ASSETS : covers
  MACHINE_ASSETS ||--o{ CONTRACT_ASSETS : covered
  CONTRACTS ||--o{ CONTRACT_SLAS : defines
  MACHINE_ASSETS ||--o{ PM_SCHEDULES : requires
  PM_PLANS ||--o{ PM_SCHEDULES : generates
  CLIENT_SITES ||--o{ SERVICE_REQUESTS : raises
  MACHINE_ASSETS ||--o{ SERVICE_REQUESTS : concerns
  SERVICE_REQUESTS ||--o{ WORK_ORDERS : fulfilled_by
  PM_SCHEDULES ||--o| WORK_ORDERS : generates
  WORK_ORDERS ||--o{ WORK_ORDER_ASSIGNMENTS : assigns
  WORK_ORDERS ||--o{ WORK_ORDER_LABOR : records
  WORK_ORDERS ||--o{ WORK_ORDER_PARTS : consumes

  WAREHOUSES ||--o{ STORAGE_LOCATIONS : contains
  PARTS ||--o{ INVENTORY_BATCHES : stocked_as
  WAREHOUSES ||--o{ INVENTORY_BATCHES : stores
  PARTS ||--o{ INVENTORY_TRANSACTIONS : moves
  PURCHASE_REQUISITIONS ||--|{ PURCHASE_REQUISITION_ITEMS : requests
  PURCHASE_REQUISITIONS ||--o{ PURCHASE_ORDERS : sources
  VENDORS ||--o{ PURCHASE_ORDERS : receives
  PURCHASE_ORDERS ||--|{ PURCHASE_ORDER_ITEMS : contains
  PURCHASE_ORDERS ||--o{ GOODS_RECEIPTS : received_by

  SALES_ORDERS ||--o{ INVOICES : billed_by
  CONTRACTS ||--o{ INVOICES : billed_by
  INVOICES ||--|{ INVOICE_LINES : contains
  CLIENT_ACCOUNTS ||--o{ PAYMENTS : pays
  PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : allocates
  INVOICES ||--o{ PAYMENT_ALLOCATIONS : settled_by

  SERVICE_REQUESTS ||--o| FEEDBACK_RESPONSES : evaluated_by
  USER_ACCOUNTS ||--o{ NOTIFICATIONS : receives
  USER_ACCOUNTS ||--o{ AUDIT_LOGS : performs
```

## Normalization and historical rules

- Master, transaction, line, assignment and history concerns are separate; repeating item/checklist arrays do not live on headers.
- Money uses `numeric(18,2)` and currency is explicit on commercial documents.
- Status histories, immutable transactions and audit events preserve business history instead of overwriting it.
- Soft business deactivation is distinct from referential deletion.
- Operational surrogate UUIDs do not become warehouse keys; the star schema owns integer keys and SCD2 history.

