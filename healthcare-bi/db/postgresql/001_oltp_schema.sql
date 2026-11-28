-- VitalView Enterprise OLTP schema (PostgreSQL 16+)
-- 80 normalized tables, tenant isolation, UUID keys and an auditable outbox.
-- The SQLite database remains the zero-infrastructure portfolio demo only.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE SCHEMA IF NOT EXISTS app;
SET search_path = app, public;

CREATE TYPE portal_type AS ENUM ('employee','client','vendor','super_admin');
CREATE TYPE party_status AS ENUM ('active','inactive','suspended');
CREATE TYPE document_status AS ENUM ('draft','submitted','approved','rejected','cancelled','closed');

-- 01-14: tenancy, organization and authorization ---------------------------
CREATE TABLE tenants (
  tenant_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE,
  legal_name text NOT NULL, display_name text NOT NULL, status party_status NOT NULL DEFAULT 'active',
  base_currency char(3) NOT NULL DEFAULT 'INR', timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE tenant_settings (
  tenant_id uuid NOT NULL REFERENCES tenants ON DELETE CASCADE, setting_key text NOT NULL,
  setting_value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, setting_key)
);
CREATE TABLE branches (
  branch_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  code text NOT NULL, name text NOT NULL, email text, phone text, tax_registration_no text,
  address jsonb NOT NULL DEFAULT '{}', active boolean NOT NULL DEFAULT true,
  UNIQUE (tenant_id, code)
);
CREATE TABLE departments (
  department_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  branch_id uuid REFERENCES branches, parent_department_id uuid REFERENCES departments,
  code text NOT NULL, name text NOT NULL, cost_center_code text, active boolean NOT NULL DEFAULT true,
  UNIQUE (tenant_id, code)
);
CREATE TABLE employees (
  employee_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  employee_no text NOT NULL, department_id uuid REFERENCES departments, branch_id uuid REFERENCES branches,
  manager_id uuid REFERENCES employees, first_name text NOT NULL, last_name text NOT NULL,
  work_email text NOT NULL, phone text, designation text, hired_on date, status party_status NOT NULL DEFAULT 'active',
  UNIQUE (tenant_id, employee_no), UNIQUE (tenant_id, work_email)
);
CREATE TABLE user_accounts (
  user_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid REFERENCES tenants,
  employee_id uuid REFERENCES employees, portal portal_type NOT NULL, username citext NOT NULL,
  password_hash text, identity_provider_subject text, mfa_required boolean NOT NULL DEFAULT false,
  failed_login_count smallint NOT NULL DEFAULT 0, locked_until timestamptz, last_login_at timestamptz,
  status party_status NOT NULL DEFAULT 'active', created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, username)
);
CREATE TABLE roles (
  role_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid REFERENCES tenants,
  code text NOT NULL, name text NOT NULL, description text, portal portal_type NOT NULL,
  system_role boolean NOT NULL DEFAULT false, UNIQUE NULLS NOT DISTINCT (tenant_id, code)
);
CREATE TABLE permissions (
  permission_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), resource text NOT NULL,
  action text NOT NULL, description text, risk_level smallint NOT NULL DEFAULT 1,
  UNIQUE (resource, action)
);
CREATE TABLE role_permissions (
  role_id uuid NOT NULL REFERENCES roles ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES permissions ON DELETE CASCADE,
  conditions jsonb NOT NULL DEFAULT '{}', PRIMARY KEY (role_id, permission_id)
);
CREATE TABLE user_roles (
  user_id uuid NOT NULL REFERENCES user_accounts ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles ON DELETE CASCADE, branch_id uuid REFERENCES branches,
  valid_from timestamptz NOT NULL DEFAULT now(), valid_until timestamptz,
  PRIMARY KEY (user_id, role_id, valid_from)
);
CREATE TABLE user_permission_overrides (
  user_id uuid NOT NULL REFERENCES user_accounts ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES permissions ON DELETE CASCADE,
  effect text NOT NULL CHECK (effect IN ('allow','deny')), reason text, expires_at timestamptz,
  PRIMARY KEY (user_id, permission_id)
);
CREATE TABLE user_sessions (
  session_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES user_accounts ON DELETE CASCADE,
  refresh_token_hash text NOT NULL, ip_address inet, user_agent text, issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL, revoked_at timestamptz
);
CREATE TABLE api_keys (
  api_key_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  name text NOT NULL, key_hash text NOT NULL UNIQUE, scopes text[] NOT NULL DEFAULT '{}',
  expires_at timestamptz, last_used_at timestamptz, revoked_at timestamptz
);
CREATE TABLE audit_logs (
  audit_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, tenant_id uuid REFERENCES tenants,
  actor_user_id uuid REFERENCES user_accounts, action text NOT NULL, resource_type text NOT NULL,
  resource_id text, before_state jsonb, after_state jsonb, correlation_id uuid,
  ip_address inet, occurred_at timestamptz NOT NULL DEFAULT now()
);

-- 15-23: clients and OEM/vendor partners -----------------------------------
CREATE TABLE client_accounts (
  client_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  account_no text NOT NULL, legal_name text NOT NULL, display_name text NOT NULL, segment text,
  tax_registration_no text, credit_limit numeric(18,2) NOT NULL DEFAULT 0,
  payment_terms_days integer NOT NULL DEFAULT 30, status party_status NOT NULL DEFAULT 'active',
  owner_employee_id uuid REFERENCES employees, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, account_no)
);
CREATE TABLE client_sites (
  site_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  client_id uuid NOT NULL REFERENCES client_accounts ON DELETE CASCADE, site_code text NOT NULL,
  name text NOT NULL, site_type text, address jsonb NOT NULL, geo_lat numeric(9,6), geo_lng numeric(9,6),
  operating_hours jsonb, active boolean NOT NULL DEFAULT true, UNIQUE (client_id, site_code)
);
CREATE TABLE client_contacts (
  contact_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  client_id uuid NOT NULL REFERENCES client_accounts ON DELETE CASCADE, site_id uuid REFERENCES client_sites,
  name text NOT NULL, title text, email text, phone text, is_primary boolean NOT NULL DEFAULT false,
  communication_preferences jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE client_portal_users (
  user_id uuid PRIMARY KEY REFERENCES user_accounts ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES client_accounts ON DELETE CASCADE,
  contact_id uuid REFERENCES client_contacts, all_sites_access boolean NOT NULL DEFAULT false
);
CREATE TABLE vendors (
  vendor_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  vendor_no text NOT NULL, legal_name text NOT NULL, vendor_type text NOT NULL,
  tax_registration_no text, payment_terms_days integer NOT NULL DEFAULT 30,
  quality_rating numeric(4,2), status party_status NOT NULL DEFAULT 'active',
  UNIQUE (tenant_id, vendor_no)
);
CREATE TABLE vendor_contacts (
  contact_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  vendor_id uuid NOT NULL REFERENCES vendors ON DELETE CASCADE, name text NOT NULL,
  title text, email text, phone text, is_primary boolean NOT NULL DEFAULT false
);
CREATE TABLE vendor_portal_users (
  user_id uuid PRIMARY KEY REFERENCES user_accounts ON DELETE CASCADE,
  vendor_id uuid NOT NULL REFERENCES vendors ON DELETE CASCADE,
  contact_id uuid REFERENCES vendor_contacts
);
CREATE TABLE vendor_products (
  vendor_product_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  vendor_id uuid NOT NULL REFERENCES vendors, vendor_sku text NOT NULL, manufacturer_part_no text,
  lead_time_days integer, minimum_order_qty numeric(14,3) NOT NULL DEFAULT 1,
  active boolean NOT NULL DEFAULT true, UNIQUE (vendor_id, vendor_sku)
);
CREATE TABLE vendor_price_lists (
  vendor_price_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  vendor_product_id uuid NOT NULL REFERENCES vendor_products ON DELETE CASCADE,
  currency char(3) NOT NULL, unit_price numeric(18,2) NOT NULL, valid_from date NOT NULL,
  valid_until date, UNIQUE (vendor_product_id, valid_from)
);

-- 24-32: CRM, quotation and order-to-delivery -------------------------------
CREATE TABLE leads (
  lead_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  source text, organization_name text NOT NULL, contact_name text, email text, phone text,
  estimated_value numeric(18,2), score smallint CHECK (score BETWEEN 0 AND 100),
  stage text NOT NULL, owner_employee_id uuid REFERENCES employees, next_action_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE opportunities (
  opportunity_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  client_id uuid REFERENCES client_accounts, lead_id uuid REFERENCES leads, name text NOT NULL,
  stage text NOT NULL, probability smallint CHECK (probability BETWEEN 0 AND 100),
  expected_value numeric(18,2) NOT NULL DEFAULT 0, expected_close_date date,
  owner_employee_id uuid REFERENCES employees, loss_reason text, closed_at timestamptz
);
CREATE TABLE opportunity_activities (
  activity_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  opportunity_id uuid NOT NULL REFERENCES opportunities ON DELETE CASCADE,
  activity_type text NOT NULL, subject text NOT NULL, notes text, due_at timestamptz,
  completed_at timestamptz, owner_employee_id uuid REFERENCES employees
);
CREATE TABLE quotations (
  quotation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  quote_no text NOT NULL, opportunity_id uuid REFERENCES opportunities, client_id uuid NOT NULL REFERENCES client_accounts,
  site_id uuid REFERENCES client_sites, status document_status NOT NULL DEFAULT 'draft', currency char(3) NOT NULL,
  valid_until date, subtotal numeric(18,2) NOT NULL DEFAULT 0, tax_amount numeric(18,2) NOT NULL DEFAULT 0,
  total_amount numeric(18,2) NOT NULL DEFAULT 0, version integer NOT NULL DEFAULT 1,
  created_by uuid REFERENCES user_accounts, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (tenant_id, quote_no, version)
);
CREATE TABLE quotation_items (
  quotation_item_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), quotation_id uuid NOT NULL REFERENCES quotations ON DELETE CASCADE,
  line_no integer NOT NULL, item_type text NOT NULL, reference_id uuid, description text NOT NULL,
  quantity numeric(14,3) NOT NULL, unit_price numeric(18,2) NOT NULL, discount_pct numeric(5,2) NOT NULL DEFAULT 0,
  tax_rate numeric(5,2) NOT NULL DEFAULT 0, line_total numeric(18,2) NOT NULL, UNIQUE (quotation_id, line_no)
);
CREATE TABLE sales_orders (
  sales_order_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  order_no text NOT NULL, quotation_id uuid REFERENCES quotations, client_id uuid NOT NULL REFERENCES client_accounts,
  site_id uuid REFERENCES client_sites, customer_po_no text, status document_status NOT NULL DEFAULT 'draft',
  order_date date NOT NULL, promised_date date, currency char(3) NOT NULL, total_amount numeric(18,2) NOT NULL,
  approved_by uuid REFERENCES user_accounts, UNIQUE (tenant_id, order_no)
);
CREATE TABLE sales_order_items (
  sales_order_item_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sales_order_id uuid NOT NULL REFERENCES sales_orders ON DELETE CASCADE,
  line_no integer NOT NULL, item_type text NOT NULL, reference_id uuid, description text NOT NULL,
  quantity numeric(14,3) NOT NULL, unit_price numeric(18,2) NOT NULL, tax_amount numeric(18,2) NOT NULL DEFAULT 0,
  UNIQUE (sales_order_id, line_no)
);
CREATE TABLE delivery_notes (
  delivery_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  delivery_no text NOT NULL, sales_order_id uuid NOT NULL REFERENCES sales_orders,
  site_id uuid NOT NULL REFERENCES client_sites, status document_status NOT NULL DEFAULT 'draft',
  dispatched_at timestamptz, delivered_at timestamptz, carrier text, tracking_no text,
  received_by text, proof_of_delivery_url text, UNIQUE (tenant_id, delivery_no)
);
CREATE TABLE delivery_note_items (
  delivery_item_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), delivery_id uuid NOT NULL REFERENCES delivery_notes ON DELETE CASCADE,
  sales_order_item_id uuid NOT NULL REFERENCES sales_order_items, quantity numeric(14,3) NOT NULL,
  UNIQUE (delivery_id, sales_order_item_id)
);

-- 33-41: machine catalogue, installed base and commissioning ----------------
CREATE TABLE equipment_categories (
  category_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  parent_category_id uuid REFERENCES equipment_categories, code text NOT NULL, name text NOT NULL,
  risk_class text, UNIQUE (tenant_id, code)
);
CREATE TABLE equipment_models (
  model_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  category_id uuid NOT NULL REFERENCES equipment_categories, oem_vendor_id uuid REFERENCES vendors,
  model_code text NOT NULL, name text NOT NULL, manufacturer text NOT NULL,
  specifications jsonb NOT NULL DEFAULT '{}', expected_life_months integer, warranty_months integer NOT NULL DEFAULT 12,
  active boolean NOT NULL DEFAULT true, UNIQUE (tenant_id, model_code)
);
CREATE TABLE machine_assets (
  asset_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  asset_tag text NOT NULL, serial_no text NOT NULL, model_id uuid NOT NULL REFERENCES equipment_models,
  client_id uuid NOT NULL REFERENCES client_accounts, site_id uuid NOT NULL REFERENCES client_sites,
  sales_order_item_id uuid REFERENCES sales_order_items, installed_on date, commissioned_on date,
  status text NOT NULL, criticality text NOT NULL DEFAULT 'medium', meter_reading numeric(18,2),
  last_seen_at timestamptz, UNIQUE (tenant_id, asset_tag), UNIQUE (tenant_id, serial_no)
);
CREATE TABLE asset_status_history (
  history_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES tenants,
  asset_id uuid NOT NULL REFERENCES machine_assets ON DELETE CASCADE, from_status text,
  to_status text NOT NULL, reason text, changed_by uuid REFERENCES user_accounts,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE warranties (
  warranty_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  asset_id uuid NOT NULL REFERENCES machine_assets, provider_vendor_id uuid REFERENCES vendors,
  starts_on date NOT NULL, ends_on date NOT NULL, coverage jsonb NOT NULL DEFAULT '{}', status text NOT NULL,
  CHECK (ends_on >= starts_on)
);
CREATE TABLE installations (
  installation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  asset_id uuid NOT NULL REFERENCES machine_assets, delivery_id uuid REFERENCES delivery_notes,
  scheduled_at timestamptz, started_at timestamptz, completed_at timestamptz,
  lead_engineer_id uuid REFERENCES employees, status document_status NOT NULL DEFAULT 'draft',
  acceptance_contact_id uuid REFERENCES client_contacts, acceptance_signed_at timestamptz
);
CREATE TABLE installation_checklists (
  checklist_item_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), installation_id uuid NOT NULL REFERENCES installations ON DELETE CASCADE,
  sequence_no integer NOT NULL, item text NOT NULL, mandatory boolean NOT NULL DEFAULT true,
  result text, notes text, completed_by uuid REFERENCES employees, completed_at timestamptz,
  UNIQUE (installation_id, sequence_no)
);
CREATE TABLE commissioning_readings (
  reading_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), installation_id uuid NOT NULL REFERENCES installations ON DELETE CASCADE,
  parameter text NOT NULL, measured_value numeric(18,6), unit text, acceptable_min numeric(18,6),
  acceptable_max numeric(18,6), passed boolean, recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE asset_documents (
  asset_document_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  asset_id uuid NOT NULL REFERENCES machine_assets ON DELETE CASCADE, document_type text NOT NULL,
  file_name text NOT NULL, storage_key text NOT NULL, version integer NOT NULL DEFAULT 1,
  uploaded_by uuid REFERENCES user_accounts, uploaded_at timestamptz NOT NULL DEFAULT now()
);

-- 42-54: AMC, preventive maintenance and breakdown service ------------------
CREATE TABLE contracts (
  contract_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  contract_no text NOT NULL, client_id uuid NOT NULL REFERENCES client_accounts,
  contract_type text NOT NULL, status text NOT NULL, starts_on date NOT NULL, ends_on date NOT NULL,
  value numeric(18,2) NOT NULL, billing_frequency text, auto_renew boolean NOT NULL DEFAULT false,
  owner_employee_id uuid REFERENCES employees, UNIQUE (tenant_id, contract_no), CHECK (ends_on >= starts_on)
);
CREATE TABLE contract_assets (
  contract_id uuid NOT NULL REFERENCES contracts ON DELETE CASCADE,
  asset_id uuid NOT NULL REFERENCES machine_assets, coverage_start date NOT NULL,
  coverage_end date NOT NULL, coverage_level text NOT NULL, PRIMARY KEY (contract_id, asset_id)
);
CREATE TABLE contract_slas (
  contract_sla_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contract_id uuid NOT NULL REFERENCES contracts ON DELETE CASCADE,
  priority text NOT NULL, response_minutes integer NOT NULL, resolution_minutes integer NOT NULL,
  availability_target numeric(5,2), penalty_rule jsonb, UNIQUE (contract_id, priority)
);
CREATE TABLE pm_plans (
  pm_plan_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  model_id uuid REFERENCES equipment_models, name text NOT NULL, frequency_unit text NOT NULL,
  frequency_value integer NOT NULL, estimated_minutes integer, checklist_template jsonb NOT NULL DEFAULT '[]',
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE pm_schedules (
  pm_schedule_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  asset_id uuid NOT NULL REFERENCES machine_assets, pm_plan_id uuid NOT NULL REFERENCES pm_plans,
  contract_id uuid REFERENCES contracts, due_on date NOT NULL, window_starts_on date,
  window_ends_on date, status text NOT NULL DEFAULT 'scheduled', generated_work_order_id uuid,
  UNIQUE (asset_id, pm_plan_id, due_on)
);
CREATE TABLE service_requests (
  service_request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  ticket_no text NOT NULL, client_id uuid NOT NULL REFERENCES client_accounts, site_id uuid NOT NULL REFERENCES client_sites,
  asset_id uuid REFERENCES machine_assets, requested_by_contact_id uuid REFERENCES client_contacts,
  source text NOT NULL, request_type text NOT NULL, priority text NOT NULL, subject text NOT NULL,
  description text, status text NOT NULL, opened_at timestamptz NOT NULL DEFAULT now(),
  first_response_at timestamptz, resolved_at timestamptz, closed_at timestamptz,
  UNIQUE (tenant_id, ticket_no)
);
CREATE TABLE work_orders (
  work_order_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  work_order_no text NOT NULL, service_request_id uuid REFERENCES service_requests,
  pm_schedule_id uuid REFERENCES pm_schedules, asset_id uuid NOT NULL REFERENCES machine_assets,
  type text NOT NULL, status text NOT NULL, scheduled_start timestamptz, scheduled_end timestamptz,
  actual_start timestamptz, actual_end timestamptz, resolution_summary text,
  root_cause_code_id uuid, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (tenant_id, work_order_no)
);
CREATE TABLE work_order_assignments (
  assignment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), work_order_id uuid NOT NULL REFERENCES work_orders ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES employees, assignment_role text NOT NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(), accepted_at timestamptz, released_at timestamptz
);
CREATE TABLE work_order_labor (
  labor_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), work_order_id uuid NOT NULL REFERENCES work_orders ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES employees, started_at timestamptz NOT NULL,
  ended_at timestamptz, billable_minutes integer, notes text
);
CREATE TABLE work_order_parts (
  work_order_part_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), work_order_id uuid NOT NULL REFERENCES work_orders ON DELETE CASCADE,
  part_id uuid NOT NULL, warehouse_id uuid NOT NULL, quantity numeric(14,3) NOT NULL,
  unit_cost numeric(18,2), inventory_transaction_id uuid
);
CREATE TABLE work_order_checklists (
  checklist_item_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), work_order_id uuid NOT NULL REFERENCES work_orders ON DELETE CASCADE,
  sequence_no integer NOT NULL, item text NOT NULL, result text, measured_value text,
  completed_by uuid REFERENCES employees, completed_at timestamptz, UNIQUE (work_order_id, sequence_no)
);
CREATE TABLE service_escalations (
  escalation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  service_request_id uuid NOT NULL REFERENCES service_requests ON DELETE CASCADE,
  level smallint NOT NULL, reason text NOT NULL, escalated_to uuid REFERENCES employees,
  escalated_at timestamptz NOT NULL DEFAULT now(), acknowledged_at timestamptz, resolved_at timestamptz
);
CREATE TABLE root_cause_codes (
  root_cause_code_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  code text NOT NULL, category text NOT NULL, description text NOT NULL, active boolean NOT NULL DEFAULT true,
  UNIQUE (tenant_id, code)
);

-- 55-66: warehouses, stock control and procure-to-receipt -------------------
CREATE TABLE warehouses (
  warehouse_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  branch_id uuid REFERENCES branches, code text NOT NULL, name text NOT NULL, address jsonb,
  manager_employee_id uuid REFERENCES employees, active boolean NOT NULL DEFAULT true,
  UNIQUE (tenant_id, code)
);
CREATE TABLE storage_locations (
  location_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), warehouse_id uuid NOT NULL REFERENCES warehouses ON DELETE CASCADE,
  code text NOT NULL, zone text, aisle text, bin text, temperature_controlled boolean NOT NULL DEFAULT false,
  UNIQUE (warehouse_id, code)
);
CREATE TABLE parts (
  part_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  part_no text NOT NULL, name text NOT NULL, category text, unit_of_measure text NOT NULL,
  serialized boolean NOT NULL DEFAULT false, lot_controlled boolean NOT NULL DEFAULT false,
  reorder_level numeric(14,3) NOT NULL DEFAULT 0, standard_cost numeric(18,2), active boolean NOT NULL DEFAULT true,
  UNIQUE (tenant_id, part_no)
);
CREATE TABLE inventory_batches (
  batch_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  part_id uuid NOT NULL REFERENCES parts, warehouse_id uuid NOT NULL REFERENCES warehouses,
  location_id uuid REFERENCES storage_locations, lot_no text, serial_no text,
  received_on date NOT NULL, expires_on date, quantity_on_hand numeric(14,3) NOT NULL,
  unit_cost numeric(18,2) NOT NULL, CHECK (quantity_on_hand >= 0)
);
CREATE TABLE inventory_transactions (
  inventory_transaction_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  part_id uuid NOT NULL REFERENCES parts, warehouse_id uuid NOT NULL REFERENCES warehouses,
  batch_id uuid REFERENCES inventory_batches, transaction_type text NOT NULL,
  quantity numeric(14,3) NOT NULL, unit_cost numeric(18,2), reference_type text,
  reference_id uuid, performed_by uuid REFERENCES user_accounts, occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE stock_reservations (
  reservation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  part_id uuid NOT NULL REFERENCES parts, warehouse_id uuid NOT NULL REFERENCES warehouses,
  reference_type text NOT NULL, reference_id uuid NOT NULL, quantity numeric(14,3) NOT NULL,
  reserved_until timestamptz, released_at timestamptz
);
CREATE TABLE purchase_requisitions (
  requisition_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  requisition_no text NOT NULL, branch_id uuid REFERENCES branches, requested_by uuid NOT NULL REFERENCES employees,
  required_by date, status document_status NOT NULL DEFAULT 'draft', justification text,
  approved_by uuid REFERENCES employees, approved_at timestamptz, UNIQUE (tenant_id, requisition_no)
);
CREATE TABLE purchase_requisition_items (
  requisition_item_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), requisition_id uuid NOT NULL REFERENCES purchase_requisitions ON DELETE CASCADE,
  part_id uuid REFERENCES parts, description text NOT NULL, quantity numeric(14,3) NOT NULL,
  estimated_unit_cost numeric(18,2), preferred_vendor_id uuid REFERENCES vendors
);
CREATE TABLE purchase_orders (
  purchase_order_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  po_no text NOT NULL, vendor_id uuid NOT NULL REFERENCES vendors, warehouse_id uuid NOT NULL REFERENCES warehouses,
  requisition_id uuid REFERENCES purchase_requisitions, status document_status NOT NULL DEFAULT 'draft',
  ordered_on date, expected_on date, currency char(3) NOT NULL, total_amount numeric(18,2) NOT NULL,
  approved_by uuid REFERENCES employees, UNIQUE (tenant_id, po_no)
);
CREATE TABLE purchase_order_items (
  purchase_order_item_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), purchase_order_id uuid NOT NULL REFERENCES purchase_orders ON DELETE CASCADE,
  line_no integer NOT NULL, part_id uuid REFERENCES parts, vendor_product_id uuid REFERENCES vendor_products,
  description text NOT NULL, quantity numeric(14,3) NOT NULL, unit_price numeric(18,2) NOT NULL,
  received_quantity numeric(14,3) NOT NULL DEFAULT 0, UNIQUE (purchase_order_id, line_no)
);
CREATE TABLE goods_receipts (
  goods_receipt_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  receipt_no text NOT NULL, purchase_order_id uuid NOT NULL REFERENCES purchase_orders,
  warehouse_id uuid NOT NULL REFERENCES warehouses, received_at timestamptz NOT NULL,
  received_by uuid REFERENCES employees, supplier_document_no text, status document_status NOT NULL DEFAULT 'draft',
  UNIQUE (tenant_id, receipt_no)
);
CREATE TABLE goods_receipt_items (
  goods_receipt_item_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), goods_receipt_id uuid NOT NULL REFERENCES goods_receipts ON DELETE CASCADE,
  purchase_order_item_id uuid NOT NULL REFERENCES purchase_order_items, quantity_received numeric(14,3) NOT NULL,
  quantity_rejected numeric(14,3) NOT NULL DEFAULT 0, lot_no text, serial_no text, expires_on date,
  quality_status text NOT NULL DEFAULT 'pending'
);

-- 67-73: finance, billing, receipts and tax ---------------------------------
CREATE TABLE invoices (
  invoice_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  invoice_no text NOT NULL, client_id uuid NOT NULL REFERENCES client_accounts,
  sales_order_id uuid REFERENCES sales_orders, contract_id uuid REFERENCES contracts,
  status text NOT NULL, issued_on date NOT NULL, due_on date NOT NULL, currency char(3) NOT NULL,
  subtotal numeric(18,2) NOT NULL, tax_amount numeric(18,2) NOT NULL, total_amount numeric(18,2) NOT NULL,
  balance_due numeric(18,2) NOT NULL, UNIQUE (tenant_id, invoice_no)
);
CREATE TABLE invoice_lines (
  invoice_line_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), invoice_id uuid NOT NULL REFERENCES invoices ON DELETE CASCADE,
  line_no integer NOT NULL, source_type text, source_id uuid, description text NOT NULL,
  quantity numeric(14,3) NOT NULL, unit_price numeric(18,2) NOT NULL, tax_rate numeric(5,2) NOT NULL,
  line_total numeric(18,2) NOT NULL, UNIQUE (invoice_id, line_no)
);
CREATE TABLE payments (
  payment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  payment_no text NOT NULL, client_id uuid NOT NULL REFERENCES client_accounts,
  received_on date NOT NULL, amount numeric(18,2) NOT NULL, currency char(3) NOT NULL,
  method text NOT NULL, reference_no text, bank_account_ref text, status text NOT NULL,
  UNIQUE (tenant_id, payment_no)
);
CREATE TABLE payment_allocations (
  allocation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), payment_id uuid NOT NULL REFERENCES payments ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES invoices, amount numeric(18,2) NOT NULL,
  allocated_at timestamptz NOT NULL DEFAULT now(), UNIQUE (payment_id, invoice_id)
);
CREATE TABLE credit_notes (
  credit_note_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  credit_note_no text NOT NULL, client_id uuid NOT NULL REFERENCES client_accounts,
  invoice_id uuid REFERENCES invoices, issued_on date NOT NULL, reason text NOT NULL,
  status text NOT NULL, total_amount numeric(18,2) NOT NULL, UNIQUE (tenant_id, credit_note_no)
);
CREATE TABLE credit_note_lines (
  credit_note_line_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), credit_note_id uuid NOT NULL REFERENCES credit_notes ON DELETE CASCADE,
  invoice_line_id uuid REFERENCES invoice_lines, description text NOT NULL, amount numeric(18,2) NOT NULL
);
CREATE TABLE tax_rates (
  tax_rate_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  code text NOT NULL, name text NOT NULL, rate numeric(5,2) NOT NULL, jurisdiction text,
  effective_from date NOT NULL, effective_until date, UNIQUE (tenant_id, code, effective_from)
);

-- 74-80: communication, feedback, activity, files and integration -----------
CREATE TABLE notification_templates (
  template_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  code text NOT NULL, channel text NOT NULL, subject_template text, body_template text NOT NULL,
  variables jsonb NOT NULL DEFAULT '[]', active boolean NOT NULL DEFAULT true,
  UNIQUE (tenant_id, code, channel)
);
CREATE TABLE notifications (
  notification_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  template_id uuid REFERENCES notification_templates, recipient_user_id uuid REFERENCES user_accounts,
  channel text NOT NULL, recipient_address text, subject text, body text NOT NULL,
  status text NOT NULL DEFAULT 'queued', scheduled_at timestamptz, sent_at timestamptz,
  read_at timestamptz, failure_reason text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE activity_timeline (
  activity_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES tenants,
  entity_type text NOT NULL, entity_id uuid NOT NULL, activity_type text NOT NULL,
  title text NOT NULL, details jsonb NOT NULL DEFAULT '{}', actor_user_id uuid REFERENCES user_accounts,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE feedback_surveys (
  survey_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  code text NOT NULL, name text NOT NULL, trigger_event text NOT NULL, questions jsonb NOT NULL,
  active boolean NOT NULL DEFAULT true, UNIQUE (tenant_id, code)
);
CREATE TABLE feedback_responses (
  response_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  survey_id uuid NOT NULL REFERENCES feedback_surveys, client_id uuid NOT NULL REFERENCES client_accounts,
  contact_id uuid REFERENCES client_contacts, service_request_id uuid REFERENCES service_requests,
  rating smallint CHECK (rating BETWEEN 1 AND 5), nps_score smallint CHECK (nps_score BETWEEN 0 AND 10),
  answers jsonb NOT NULL DEFAULT '{}', comments text, submitted_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE attachments (
  attachment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
  entity_type text NOT NULL, entity_id uuid NOT NULL, file_name text NOT NULL,
  content_type text NOT NULL, byte_size bigint NOT NULL, storage_key text NOT NULL,
  checksum_sha256 text NOT NULL, uploaded_by uuid REFERENCES user_accounts,
  uploaded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE integration_outbox (
  outbox_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES tenants,
  aggregate_type text NOT NULL, aggregate_id uuid NOT NULL, event_type text NOT NULL,
  payload jsonb NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz, attempt_count integer NOT NULL DEFAULT 0, last_error text
);

-- Deferred FKs break legitimate circular domain references.
ALTER TABLE work_orders ADD CONSTRAINT fk_work_order_root_cause
  FOREIGN KEY (root_cause_code_id) REFERENCES root_cause_codes;
ALTER TABLE work_order_parts ADD CONSTRAINT fk_work_order_part
  FOREIGN KEY (part_id) REFERENCES parts;
ALTER TABLE work_order_parts ADD CONSTRAINT fk_work_order_warehouse
  FOREIGN KEY (warehouse_id) REFERENCES warehouses;
ALTER TABLE work_order_parts ADD CONSTRAINT fk_work_order_inventory_txn
  FOREIGN KEY (inventory_transaction_id) REFERENCES inventory_transactions;
ALTER TABLE pm_schedules ADD CONSTRAINT fk_pm_generated_work_order
  FOREIGN KEY (generated_work_order_id) REFERENCES work_orders;

CREATE INDEX ix_assets_client_site ON machine_assets (tenant_id, client_id, site_id);
CREATE INDEX ix_service_open_queue ON service_requests (tenant_id, status, priority, opened_at);
CREATE INDEX ix_work_orders_schedule ON work_orders (tenant_id, status, scheduled_start);
CREATE INDEX ix_pm_due ON pm_schedules (tenant_id, status, due_on);
CREATE INDEX ix_contract_renewal ON contracts (tenant_id, status, ends_on);
CREATE INDEX ix_invoice_ar ON invoices (tenant_id, status, due_on) WHERE balance_due > 0;
CREATE INDEX ix_inventory_part_warehouse ON inventory_transactions (tenant_id, part_id, warehouse_id, occurred_at DESC);
CREATE INDEX ix_timeline_entity ON activity_timeline (tenant_id, entity_type, entity_id, occurred_at DESC);
CREATE INDEX ix_audit_actor_time ON audit_logs (tenant_id, actor_user_id, occurred_at DESC);
CREATE INDEX ix_outbox_unpublished ON integration_outbox (occurred_at) WHERE published_at IS NULL;

-- Tenant context is set by the API after authentication:
--   SET LOCAL app.current_tenant_id = '<uuid>'
CREATE OR REPLACE FUNCTION current_tenant_id() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.current_tenant_id', true), '')::uuid $$;

DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT table_name FROM information_schema.columns
           WHERE table_schema='app' AND column_name='tenant_id'
  LOOP
    EXECUTE format('ALTER TABLE app.%I ENABLE ROW LEVEL SECURITY', t.table_name);
    EXECUTE format('CREATE POLICY tenant_isolation ON app.%I USING (tenant_id = app.current_tenant_id()) WITH CHECK (tenant_id = app.current_tenant_id())', t.table_name);
  END LOOP;
END $$;
