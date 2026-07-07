-- 0003_stabilize_financial_schema.sql
-- Surgical database stabilization for PostgreSQL/Supabase.
-- Keeps existing behavior while fixing schema drift, exact numeric storage,
-- duplicate-risk constraints, and report tables that runtime code expects.

-- 1. Settings must match application upsert logic: one setting name per company.
ALTER TABLE settings DROP CONSTRAINT IF EXISTS settings_pkey;
ALTER TABLE settings ADD CONSTRAINT settings_pkey PRIMARY KEY (company_id, name);

-- 2. Create report tables in migrations so runtime startup no longer owns schema.
CREATE TABLE IF NOT EXISTS report_favorites (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  company_id INTEGER NOT NULL REFERENCES companies(id),
  type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_version TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS report_saved_filters (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  company_id INTEGER NOT NULL REFERENCES companies(id),
  report_id TEXT NOT NULL,
  report_version TEXT NOT NULL,
  name TEXT NOT NULL,
  filter_json TEXT NOT NULL,
  is_default INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS report_saved_layouts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  company_id INTEGER NOT NULL REFERENCES companies(id),
  report_id TEXT NOT NULL,
  report_version TEXT NOT NULL,
  layout_json TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS report_templates (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  company_id INTEGER NOT NULL REFERENCES companies(id),
  report_id TEXT NOT NULL,
  report_version TEXT NOT NULL,
  name TEXT NOT NULL,
  config_json TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS report_schedules (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  company_id INTEGER NOT NULL REFERENCES companies(id),
  report_id TEXT NOT NULL,
  report_version TEXT NOT NULL,
  frequency TEXT NOT NULL,
  format TEXT NOT NULL,
  emails TEXT NOT NULL,
  filter_json TEXT NOT NULL,
  next_run TIMESTAMP,
  last_run TIMESTAMP,
  status TEXT DEFAULT 'Active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS report_custom_definitions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  company_id INTEGER NOT NULL REFERENCES companies(id),
  name TEXT NOT NULL,
  description TEXT,
  config_json TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS report_pivot_definitions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  company_id INTEGER NOT NULL REFERENCES companies(id),
  name TEXT NOT NULL,
  report_id TEXT NOT NULL,
  config_json TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS report_background_jobs (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  report_id TEXT NOT NULL,
  params_json TEXT,
  status TEXT NOT NULL,
  progress NUMERIC(18,6) DEFAULT 0,
  file_path TEXT,
  error_message TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS report_materialized_cache (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  report_id TEXT NOT NULL,
  params_hash TEXT NOT NULL,
  cache_data TEXT NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS report_audit_logs (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  username TEXT NOT NULL,
  report_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  execution_duration_ms INTEGER,
  record_count INTEGER,
  details TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Convert money, quantities, rates, and totals to exact NUMERIC storage.
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('currencies','exchange_rate','NUMERIC(18,8)'),
      ('accounts','opening_balance','NUMERIC(18,4)'),
      ('accounts','current_balance','NUMERIC(18,4)'),
      ('products','conversion_factor','NUMERIC(18,6)'),
      ('products','purchase_price','NUMERIC(18,4)'),
      ('products','retail_price','NUMERIC(18,4)'),
      ('products','wholesale_price','NUMERIC(18,4)'),
      ('products','current_stock','NUMERIC(18,6)'),
      ('products','min_stock_level','NUMERIC(18,6)'),
      ('products','purchase_carton_price','NUMERIC(18,4)'),
      ('products','sale_carton_price','NUMERIC(18,4)'),
      ('customers','credit_limit','NUMERIC(18,4)'),
      ('customers','opening_balance','NUMERIC(18,4)'),
      ('customers','current_balance','NUMERIC(18,4)'),
      ('suppliers','opening_balance','NUMERIC(18,4)'),
      ('suppliers','current_balance','NUMERIC(18,4)'),
      ('sales_invoices','exchange_rate','NUMERIC(18,8)'),
      ('sales_invoices','subtotal','NUMERIC(18,4)'),
      ('sales_invoices','discount','NUMERIC(18,4)'),
      ('sales_invoices','tax','NUMERIC(18,4)'),
      ('sales_invoices','tax_rate','NUMERIC(18,8)'),
      ('sales_invoices','grand_total','NUMERIC(18,4)'),
      ('sales_invoices','paid_amount','NUMERIC(18,4)'),
      ('sales_invoices','remaining_amount','NUMERIC(18,4)'),
      ('sales_invoices','change_amount','NUMERIC(18,4)'),
      ('sales_invoice_items','quantity','NUMERIC(18,6)'),
      ('sales_invoice_items','unit_price','NUMERIC(18,4)'),
      ('sales_invoice_items','subtotal','NUMERIC(18,4)'),
      ('sales_invoice_items','cost_price','NUMERIC(18,4)'),
      ('sales_invoice_items','profit','NUMERIC(18,4)'),
      ('purchase_invoices','exchange_rate','NUMERIC(18,8)'),
      ('purchase_invoices','subtotal','NUMERIC(18,4)'),
      ('purchase_invoices','discount','NUMERIC(18,4)'),
      ('purchase_invoices','tax','NUMERIC(18,4)'),
      ('purchase_invoices','tax_rate','NUMERIC(18,8)'),
      ('purchase_invoices','grand_total','NUMERIC(18,4)'),
      ('purchase_invoices','paid_amount','NUMERIC(18,4)'),
      ('purchase_invoices','remaining_amount','NUMERIC(18,4)'),
      ('purchase_invoice_items','quantity','NUMERIC(18,6)'),
      ('purchase_invoice_items','unit_price','NUMERIC(18,4)'),
      ('purchase_invoice_items','subtotal','NUMERIC(18,4)'),
      ('inventory_movements','quantity','NUMERIC(18,6)'),
      ('inventory_movements','cost_price','NUMERIC(18,4)'),
      ('inventory_movements','sales_price','NUMERIC(18,4)'),
      ('cashbox_transactions','amount','NUMERIC(18,4)'),
      ('cashbox_transactions','exchange_rate','NUMERIC(18,8)'),
      ('expenses','amount','NUMERIC(18,4)'),
      ('journal_entry_lines','debit','NUMERIC(18,4)'),
      ('journal_entry_lines','credit','NUMERIC(18,4)'),
      ('sales_returns','exchange_rate','NUMERIC(18,8)'),
      ('sales_returns','subtotal','NUMERIC(18,4)'),
      ('sales_returns','discount','NUMERIC(18,4)'),
      ('sales_returns','tax','NUMERIC(18,4)'),
      ('sales_returns','tax_rate','NUMERIC(18,8)'),
      ('sales_returns','grand_total','NUMERIC(18,4)'),
      ('sales_return_items','quantity','NUMERIC(18,6)'),
      ('sales_return_items','unit_price','NUMERIC(18,4)'),
      ('sales_return_items','subtotal','NUMERIC(18,4)'),
      ('sales_return_items','cost_price','NUMERIC(18,4)'),
      ('sales_return_items','profit','NUMERIC(18,4)'),
      ('purchase_returns','exchange_rate','NUMERIC(18,8)'),
      ('purchase_returns','subtotal','NUMERIC(18,4)'),
      ('purchase_returns','discount','NUMERIC(18,4)'),
      ('purchase_returns','tax','NUMERIC(18,4)'),
      ('purchase_returns','tax_rate','NUMERIC(18,8)'),
      ('purchase_returns','grand_total','NUMERIC(18,4)'),
      ('purchase_return_items','quantity','NUMERIC(18,6)'),
      ('purchase_return_items','unit_price','NUMERIC(18,4)'),
      ('purchase_return_items','subtotal','NUMERIC(18,4)'),
      ('draft_invoices','exchange_rate','NUMERIC(18,8)'),
      ('draft_invoices','subtotal','NUMERIC(18,4)'),
      ('draft_invoices','discount','NUMERIC(18,4)'),
      ('draft_invoices','tax','NUMERIC(18,4)'),
      ('draft_invoices','grand_total','NUMERIC(18,4)'),
      ('draft_invoices','paid_amount','NUMERIC(18,4)'),
      ('draft_invoices','remaining_amount','NUMERIC(18,4)'),
      ('draft_invoice_items','quantity','NUMERIC(18,6)'),
      ('draft_invoice_items','unit_price','NUMERIC(18,4)'),
      ('draft_invoice_items','subtotal','NUMERIC(18,4)'),
      ('draft_invoice_items','cost_price','NUMERIC(18,4)'),
      ('draft_invoice_items','profit','NUMERIC(18,4)'),
      ('recurring_expenses','amount','NUMERIC(18,4)'),
      ('employees','basic_salary','NUMERIC(18,4)'),
      ('employees','allowances','NUMERIC(18,4)'),
      ('employees','deductions','NUMERIC(18,4)'),
      ('employees','weekly_salary','NUMERIC(18,4)'),
      ('employees','current_balance','NUMERIC(18,4)'),
      ('employee_advances','amount','NUMERIC(18,4)'),
      ('employee_advances','settled_amount','NUMERIC(18,4)'),
      ('payroll_runs','total_basic','NUMERIC(18,4)'),
      ('payroll_runs','total_allowances','NUMERIC(18,4)'),
      ('payroll_runs','total_deductions','NUMERIC(18,4)'),
      ('payroll_runs','total_net','NUMERIC(18,4)'),
      ('payroll_items','basic_salary','NUMERIC(18,4)'),
      ('payroll_items','allowances','NUMERIC(18,4)'),
      ('payroll_items','overtime','NUMERIC(18,4)'),
      ('payroll_items','bonuses','NUMERIC(18,4)'),
      ('payroll_items','advances_deducted','NUMERIC(18,4)'),
      ('payroll_items','other_deductions','NUMERIC(18,4)'),
      ('payroll_items','net_salary','NUMERIC(18,4)'),
      ('fixed_assets','purchase_cost','NUMERIC(18,4)'),
      ('fixed_assets','depreciation_rate','NUMERIC(18,8)'),
      ('fixed_assets','accumulated_depreciation','NUMERIC(18,4)'),
      ('fixed_assets','net_book_value','NUMERIC(18,4)'),
      ('asset_depreciation_schedule','depreciation_amount','NUMERIC(18,4)'),
      ('asset_transactions','amount','NUMERIC(18,4)'),
      ('waste_transactions','quantity','NUMERIC(18,6)'),
      ('employee_attendance','hours_worked','NUMERIC(18,6)'),
      ('salary_payments','amount','NUMERIC(18,4)'),
      ('bom_formulas','production_quantity','NUMERIC(18,6)'),
      ('bom_items','quantity','NUMERIC(18,6)'),
      ('manufacturing_operations','quantity_produced','NUMERIC(18,6)'),
      ('restaurant_orders','subtotal','NUMERIC(18,4)'),
      ('restaurant_orders','discount','NUMERIC(18,4)'),
      ('restaurant_orders','tax','NUMERIC(18,4)'),
      ('restaurant_orders','grand_total','NUMERIC(18,4)'),
      ('restaurant_order_items','quantity','NUMERIC(18,6)'),
      ('restaurant_order_items','unit_price','NUMERIC(18,4)'),
      ('restaurant_order_items','subtotal','NUMERIC(18,4)'),
      ('report_background_jobs','progress','NUMERIC(18,6)')
    ) AS v(table_name, column_name, data_type)
  LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = r.table_name
        AND column_name = r.column_name
    ) THEN
      EXECUTE format(
        'ALTER TABLE %I ALTER COLUMN %I TYPE %s USING %I::numeric',
        r.table_name,
        r.column_name,
        r.data_type,
        r.column_name
      );
    END IF;
  END LOOP;
END $$;

-- 4. Add only duplicate-prevention constraints that match existing behavior.
DELETE FROM permissions p
USING permissions older
WHERE p.id > older.id
  AND p.role = older.role
  AND p.module_name = older.module_name;

CREATE UNIQUE INDEX IF NOT EXISTS ux_permissions_role_module
  ON permissions(role, module_name);

CREATE UNIQUE INDEX IF NOT EXISTS ux_cashbox_transactions_company_ref
  ON cashbox_transactions(company_id, ref_no)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ux_expenses_company_voucher
  ON expenses(company_id, voucher_no)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ux_report_favorites_user_target
  ON report_favorites(user_id, company_id, type, target_id, target_version);

CREATE UNIQUE INDEX IF NOT EXISTS ux_report_cache_key
  ON report_materialized_cache(company_id, report_id, params_hash);

CREATE INDEX IF NOT EXISTS idx_report_audit_logs_company_created
  ON report_audit_logs(company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_report_jobs_company_created
  ON report_background_jobs(company_id, created_at DESC);
