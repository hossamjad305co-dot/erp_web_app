-- database/migrations/0008_alter_existing_tables_prep.sql
-- Alter all existing tables to add nullable tenant, company, branch columns, surrogate serial columns, and required unique parent constraints.

-- 1. accounts
ALTER TABLE accounts 
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS account_id SERIAL;

ALTER TABLE accounts ADD CONSTRAINT ux_accounts_company_code UNIQUE (legal_company_id, account_code);
ALTER TABLE accounts ADD CONSTRAINT ux_accounts_tenant_company UNIQUE (tenant_id, legal_company_id, account_id);

-- 2. currencies
ALTER TABLE currencies
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS currency_id SERIAL;

ALTER TABLE currencies ADD CONSTRAINT ux_currencies_company_code UNIQUE (legal_company_id, currency_code);
ALTER TABLE currencies ADD CONSTRAINT ux_currencies_tenant_company UNIQUE (tenant_id, legal_company_id, currency_id);

-- 3. products
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;

ALTER TABLE products ADD CONSTRAINT ux_products_company_code UNIQUE (legal_company_id, code);
ALTER TABLE products ADD CONSTRAINT ux_products_tenant_company UNIQUE (tenant_id, legal_company_id, id);

-- 4. customers
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;

ALTER TABLE customers ADD CONSTRAINT ux_customers_company_code UNIQUE (legal_company_id, code);
ALTER TABLE customers ADD CONSTRAINT ux_customers_tenant_company UNIQUE (tenant_id, legal_company_id, id);

-- 5. suppliers
ALTER TABLE suppliers
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;

ALTER TABLE suppliers ADD CONSTRAINT ux_suppliers_company_code UNIQUE (legal_company_id, code);
ALTER TABLE suppliers ADD CONSTRAINT ux_suppliers_tenant_company UNIQUE (tenant_id, legal_company_id, id);

-- 6. sales_invoices
ALTER TABLE sales_invoices
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS branch_id INTEGER,
  ADD COLUMN IF NOT EXISTS fiscal_year_id INTEGER,
  ADD COLUMN IF NOT EXISTS invoice_id SERIAL;

ALTER TABLE sales_invoices ADD CONSTRAINT ux_si_company_no UNIQUE (legal_company_id, fiscal_year_id, invoice_no);
ALTER TABLE sales_invoices ADD CONSTRAINT ux_sales_invoices_tenant_company UNIQUE (tenant_id, legal_company_id, invoice_id);

-- 7. purchase_invoices
ALTER TABLE purchase_invoices
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS branch_id INTEGER,
  ADD COLUMN IF NOT EXISTS fiscal_year_id INTEGER,
  ADD COLUMN IF NOT EXISTS invoice_id SERIAL;

ALTER TABLE purchase_invoices ADD CONSTRAINT ux_pi_company_no UNIQUE (legal_company_id, fiscal_year_id, invoice_no);
ALTER TABLE purchase_invoices ADD CONSTRAINT ux_purchase_invoices_tenant_company UNIQUE (tenant_id, legal_company_id, invoice_id);

-- 8. journal_entries
ALTER TABLE journal_entries
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS fiscal_year_id INTEGER,
  ADD COLUMN IF NOT EXISTS entry_id SERIAL;

ALTER TABLE journal_entries ADD CONSTRAINT ux_je_company_no UNIQUE (legal_company_id, fiscal_year_id, journal_id);
ALTER TABLE journal_entries ADD CONSTRAINT ux_journal_entries_tenant_company UNIQUE (tenant_id, legal_company_id, entry_id);

-- 9. sales_returns
ALTER TABLE sales_returns
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS branch_id INTEGER,
  ADD COLUMN IF NOT EXISTS fiscal_year_id INTEGER,
  ADD COLUMN IF NOT EXISTS return_id SERIAL;

ALTER TABLE sales_returns ADD CONSTRAINT ux_sr_company_no UNIQUE (legal_company_id, fiscal_year_id, return_no);
ALTER TABLE sales_returns ADD CONSTRAINT ux_sales_returns_tenant_company UNIQUE (tenant_id, legal_company_id, return_id);

-- 10. purchase_returns
ALTER TABLE purchase_returns
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS branch_id INTEGER,
  ADD COLUMN IF NOT EXISTS fiscal_year_id INTEGER,
  ADD COLUMN IF NOT EXISTS return_id SERIAL;

ALTER TABLE purchase_returns ADD CONSTRAINT ux_pr_company_no UNIQUE (legal_company_id, fiscal_year_id, return_no);
ALTER TABLE purchase_returns ADD CONSTRAINT ux_purchase_returns_tenant_company UNIQUE (tenant_id, legal_company_id, return_id);

-- 11. draft_invoices
ALTER TABLE draft_invoices
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS invoice_id SERIAL;

ALTER TABLE draft_invoices ADD CONSTRAINT ux_di_company_no UNIQUE (legal_company_id, invoice_no);
ALTER TABLE draft_invoices ADD CONSTRAINT ux_draft_invoices_tenant_company UNIQUE (tenant_id, legal_company_id, invoice_id);

-- 12. warehouses
ALTER TABLE warehouses
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS branch_id INTEGER;

ALTER TABLE warehouses ADD CONSTRAINT ux_warehouses_tenant_company_branch UNIQUE (tenant_id, legal_company_id, branch_id, id);

-- 13. product_warehouse_stock
ALTER TABLE product_warehouse_stock
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS branch_id INTEGER;

-- 14. employees
ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS department_id INTEGER;

ALTER TABLE employees ADD CONSTRAINT ux_employees_company_code UNIQUE (legal_company_id, code);
ALTER TABLE employees ADD CONSTRAINT ux_employees_tenant_company UNIQUE (tenant_id, legal_company_id, id);

-- 15. fixed_assets
ALTER TABLE fixed_assets
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;

ALTER TABLE fixed_assets ADD CONSTRAINT ux_fixed_assets_company_code UNIQUE (legal_company_id, code);
ALTER TABLE fixed_assets ADD CONSTRAINT ux_fixed_assets_tenant_company UNIQUE (tenant_id, legal_company_id, id);

-- 16. Alter other domain tables to add tenant_id and legal_company_id
ALTER TABLE settings ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE audit_trail_logs ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE print_logs ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER, ADD COLUMN IF NOT EXISTS branch_id INTEGER;
ALTER TABLE cashbox_transactions ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER, ADD COLUMN IF NOT EXISTS branch_id INTEGER;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER, ADD COLUMN IF NOT EXISTS branch_id INTEGER;
ALTER TABLE attachments ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE user_dashboard_settings ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE waste_transactions ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE deleted_records ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE backups ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE expense_categories ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE recurring_expenses ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE employee_advances ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE payroll_runs ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE payroll_items ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE employee_attendance ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE salary_payments ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE asset_depreciation_schedule ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE asset_transactions ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE bom_formulas ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE bom_formulas ADD CONSTRAINT ux_bom_formulas_tenant_company UNIQUE (tenant_id, legal_company_id, id);
ALTER TABLE manufacturing_operations ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE restaurant_orders ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER, ADD COLUMN IF NOT EXISTS branch_id INTEGER;
ALTER TABLE restaurant_orders ADD CONSTRAINT ux_restaurant_orders_tenant_company UNIQUE (tenant_id, legal_company_id, id);
ALTER TABLE report_favorites ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE report_saved_filters ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE report_saved_layouts ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE report_templates ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE report_custom_definitions ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE report_pivot_definitions ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE report_background_jobs ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE report_materialized_cache ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
ALTER TABLE report_audit_logs ADD COLUMN IF NOT EXISTS tenant_id UUID, ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
