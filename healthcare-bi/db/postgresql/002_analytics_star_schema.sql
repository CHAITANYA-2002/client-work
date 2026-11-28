-- VitalView Enterprise analytics warehouse.
-- Separate schema and load cadence from OLTP; facts keep immutable event grain.

CREATE SCHEMA IF NOT EXISTS analytics;
SET search_path = analytics, public;

CREATE TABLE dim_date (
  date_key integer PRIMARY KEY, full_date date NOT NULL UNIQUE, day_of_week smallint NOT NULL,
  day_name text NOT NULL, week_of_year smallint NOT NULL, month_no smallint NOT NULL,
  month_name text NOT NULL, quarter_no smallint NOT NULL, year_no smallint NOT NULL,
  fiscal_month smallint NOT NULL, fiscal_year smallint NOT NULL, is_weekend boolean NOT NULL
);
CREATE TABLE dim_tenant (
  tenant_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, tenant_id uuid NOT NULL,
  tenant_code text NOT NULL, tenant_name text NOT NULL, effective_from timestamptz NOT NULL,
  effective_to timestamptz, is_current boolean NOT NULL, UNIQUE (tenant_id, effective_from)
);
CREATE TABLE dim_branch (
  branch_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, branch_id uuid NOT NULL,
  tenant_key bigint NOT NULL REFERENCES dim_tenant, branch_code text NOT NULL, branch_name text NOT NULL,
  city text, state text, effective_from timestamptz NOT NULL, effective_to timestamptz,
  is_current boolean NOT NULL, UNIQUE (branch_id, effective_from)
);
CREATE TABLE dim_client (
  client_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, client_id uuid NOT NULL,
  tenant_key bigint NOT NULL REFERENCES dim_tenant, account_no text NOT NULL, client_name text NOT NULL,
  segment text, city text, state text, account_owner text, effective_from timestamptz NOT NULL,
  effective_to timestamptz, is_current boolean NOT NULL, UNIQUE (client_id, effective_from)
);
CREATE TABLE dim_employee (
  employee_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, employee_id uuid NOT NULL,
  tenant_key bigint NOT NULL REFERENCES dim_tenant, employee_no text NOT NULL, employee_name text NOT NULL,
  department text, branch text, designation text, manager_name text, effective_from timestamptz NOT NULL,
  effective_to timestamptz, is_current boolean NOT NULL, UNIQUE (employee_id, effective_from)
);
CREATE TABLE dim_machine (
  machine_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, asset_id uuid NOT NULL,
  tenant_key bigint NOT NULL REFERENCES dim_tenant, asset_tag text NOT NULL, serial_no text NOT NULL,
  model_code text NOT NULL, model_name text NOT NULL, category text, manufacturer text,
  criticality text, installed_on date, effective_from timestamptz NOT NULL,
  effective_to timestamptz, is_current boolean NOT NULL, UNIQUE (asset_id, effective_from)
);
CREATE TABLE dim_part (
  part_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, part_id uuid NOT NULL,
  tenant_key bigint NOT NULL REFERENCES dim_tenant, part_no text NOT NULL, part_name text NOT NULL,
  category text, unit_of_measure text, effective_from timestamptz NOT NULL,
  effective_to timestamptz, is_current boolean NOT NULL, UNIQUE (part_id, effective_from)
);
CREATE TABLE dim_vendor (
  vendor_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, vendor_id uuid NOT NULL,
  tenant_key bigint NOT NULL REFERENCES dim_tenant, vendor_no text NOT NULL, vendor_name text NOT NULL,
  vendor_type text, effective_from timestamptz NOT NULL, effective_to timestamptz,
  is_current boolean NOT NULL, UNIQUE (vendor_id, effective_from)
);
CREATE TABLE dim_contract (
  contract_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, contract_id uuid NOT NULL,
  tenant_key bigint NOT NULL REFERENCES dim_tenant, contract_no text NOT NULL, contract_type text NOT NULL,
  coverage_level text, starts_on date, ends_on date, effective_from timestamptz NOT NULL,
  effective_to timestamptz, is_current boolean NOT NULL, UNIQUE (contract_id, effective_from)
);
CREATE TABLE dim_service_priority (
  priority_key smallint PRIMARY KEY, priority_code text NOT NULL UNIQUE,
  priority_name text NOT NULL, target_response_minutes integer, target_resolution_minutes integer
);
CREATE TABLE fact_sales_pipeline (
  pipeline_fact_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, snapshot_date_key integer NOT NULL REFERENCES dim_date,
  tenant_key bigint NOT NULL REFERENCES dim_tenant, client_key bigint REFERENCES dim_client,
  employee_key bigint REFERENCES dim_employee, opportunity_id uuid NOT NULL, stage text NOT NULL,
  probability smallint NOT NULL, expected_value numeric(18,2) NOT NULL, weighted_value numeric(18,2) NOT NULL,
  expected_close_date_key integer REFERENCES dim_date, age_days integer NOT NULL
);
CREATE TABLE fact_sales_order (
  sales_fact_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_date_key integer NOT NULL REFERENCES dim_date,
  tenant_key bigint NOT NULL REFERENCES dim_tenant, branch_key bigint REFERENCES dim_branch,
  client_key bigint NOT NULL REFERENCES dim_client, employee_key bigint REFERENCES dim_employee,
  sales_order_id uuid NOT NULL, line_count integer NOT NULL, ordered_amount numeric(18,2) NOT NULL,
  delivered_amount numeric(18,2) NOT NULL DEFAULT 0, gross_margin_amount numeric(18,2), cycle_days integer
);
CREATE TABLE fact_invoice (
  invoice_fact_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, issue_date_key integer NOT NULL REFERENCES dim_date,
  due_date_key integer NOT NULL REFERENCES dim_date, paid_date_key integer REFERENCES dim_date,
  tenant_key bigint NOT NULL REFERENCES dim_tenant, client_key bigint NOT NULL REFERENCES dim_client,
  invoice_id uuid NOT NULL UNIQUE, invoiced_amount numeric(18,2) NOT NULL,
  tax_amount numeric(18,2) NOT NULL, paid_amount numeric(18,2) NOT NULL,
  balance_amount numeric(18,2) NOT NULL, payment_cycle_days integer, overdue_days integer NOT NULL
);
CREATE TABLE fact_service_ticket (
  ticket_fact_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, opened_date_key integer NOT NULL REFERENCES dim_date,
  resolved_date_key integer REFERENCES dim_date, tenant_key bigint NOT NULL REFERENCES dim_tenant,
  client_key bigint NOT NULL REFERENCES dim_client, machine_key bigint REFERENCES dim_machine,
  employee_key bigint REFERENCES dim_employee, contract_key bigint REFERENCES dim_contract,
  priority_key smallint NOT NULL REFERENCES dim_service_priority, service_request_id uuid NOT NULL UNIQUE,
  response_minutes integer, resolution_minutes integer, sla_response_met boolean,
  sla_resolution_met boolean, first_time_fix boolean, reopen_count integer NOT NULL DEFAULT 0,
  labor_minutes integer NOT NULL DEFAULT 0, parts_cost numeric(18,2) NOT NULL DEFAULT 0
);
CREATE TABLE fact_machine_daily (
  date_key integer NOT NULL REFERENCES dim_date, tenant_key bigint NOT NULL REFERENCES dim_tenant,
  client_key bigint NOT NULL REFERENCES dim_client, machine_key bigint NOT NULL REFERENCES dim_machine,
  available_minutes integer NOT NULL, downtime_minutes integer NOT NULL,
  ticket_count integer NOT NULL DEFAULT 0, breakdown_count integer NOT NULL DEFAULT 0,
  tests_processed integer, error_count integer, health_score numeric(5,2),
  failure_probability_30d numeric(6,5), PRIMARY KEY (date_key, machine_key)
);
CREATE TABLE fact_pm_compliance (
  pm_fact_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, due_date_key integer NOT NULL REFERENCES dim_date,
  completion_date_key integer REFERENCES dim_date, tenant_key bigint NOT NULL REFERENCES dim_tenant,
  client_key bigint NOT NULL REFERENCES dim_client, machine_key bigint NOT NULL REFERENCES dim_machine,
  employee_key bigint REFERENCES dim_employee, pm_schedule_id uuid NOT NULL UNIQUE,
  scheduled_count smallint NOT NULL DEFAULT 1, completed_count smallint NOT NULL DEFAULT 0,
  overdue_days integer NOT NULL DEFAULT 0, on_time boolean
);
CREATE TABLE fact_inventory_snapshot (
  snapshot_date_key integer NOT NULL REFERENCES dim_date, tenant_key bigint NOT NULL REFERENCES dim_tenant,
  branch_key bigint REFERENCES dim_branch, part_key bigint NOT NULL REFERENCES dim_part,
  quantity_on_hand numeric(14,3) NOT NULL, quantity_reserved numeric(14,3) NOT NULL,
  quantity_available numeric(14,3) NOT NULL, inventory_value numeric(18,2) NOT NULL,
  days_of_cover numeric(10,2), stockout_risk boolean NOT NULL, PRIMARY KEY (snapshot_date_key, tenant_key, part_key)
);
CREATE TABLE fact_procurement (
  procurement_fact_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_date_key integer NOT NULL REFERENCES dim_date,
  expected_date_key integer REFERENCES dim_date, receipt_date_key integer REFERENCES dim_date,
  tenant_key bigint NOT NULL REFERENCES dim_tenant, vendor_key bigint NOT NULL REFERENCES dim_vendor,
  part_key bigint REFERENCES dim_part, purchase_order_id uuid NOT NULL,
  ordered_quantity numeric(14,3) NOT NULL, received_quantity numeric(14,3) NOT NULL,
  rejected_quantity numeric(14,3) NOT NULL, ordered_value numeric(18,2) NOT NULL,
  lead_time_days integer, on_time boolean, in_full boolean
);
CREATE TABLE fact_contract_snapshot (
  snapshot_date_key integer NOT NULL REFERENCES dim_date, tenant_key bigint NOT NULL REFERENCES dim_tenant,
  client_key bigint NOT NULL REFERENCES dim_client, contract_key bigint NOT NULL REFERENCES dim_contract,
  active_asset_count integer NOT NULL, annual_contract_value numeric(18,2) NOT NULL,
  revenue_recognized_ytd numeric(18,2) NOT NULL, service_cost_ytd numeric(18,2) NOT NULL,
  gross_margin_ytd numeric(18,2) NOT NULL, renewal_probability numeric(5,2),
  churn_risk_score numeric(5,2), PRIMARY KEY (snapshot_date_key, contract_key)
);
CREATE TABLE fact_customer_feedback (
  feedback_fact_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, submitted_date_key integer NOT NULL REFERENCES dim_date,
  tenant_key bigint NOT NULL REFERENCES dim_tenant, client_key bigint NOT NULL REFERENCES dim_client,
  employee_key bigint REFERENCES dim_employee, service_request_id uuid,
  rating smallint, nps_score smallint, sentiment_score numeric(5,4), response_id uuid NOT NULL UNIQUE
);

CREATE INDEX ix_fact_ticket_tenant_date ON fact_service_ticket (tenant_key, opened_date_key);
CREATE INDEX ix_fact_invoice_tenant_due ON fact_invoice (tenant_key, due_date_key, balance_amount);
CREATE INDEX ix_fact_machine_risk ON fact_machine_daily (tenant_key, date_key, failure_probability_30d DESC);
CREATE INDEX ix_fact_contract_risk ON fact_contract_snapshot (tenant_key, snapshot_date_key, churn_risk_score DESC);
