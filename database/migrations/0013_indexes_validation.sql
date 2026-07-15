-- database/migrations/0013_indexes_validation.sql
-- Validate composite foreign keys and create composite lookup indexes.

-- 1. Validate constraints
ALTER TABLE currencies VALIDATE CONSTRAINT fk_currencies_lc;
ALTER TABLE accounts VALIDATE CONSTRAINT fk_accounts_lc;
ALTER TABLE products VALIDATE CONSTRAINT fk_products_lc;
ALTER TABLE customers VALIDATE CONSTRAINT fk_customers_lc;
ALTER TABLE suppliers VALIDATE CONSTRAINT fk_suppliers_lc;
ALTER TABLE warehouses VALIDATE CONSTRAINT fk_warehouses_lc;
ALTER TABLE warehouses VALIDATE CONSTRAINT fk_warehouses_branch;
ALTER TABLE product_warehouse_stock VALIDATE CONSTRAINT fk_pws_warehouse;

ALTER TABLE sales_invoices VALIDATE CONSTRAINT fk_si_lc;
ALTER TABLE sales_invoices VALIDATE CONSTRAINT fk_si_branch;
ALTER TABLE sales_invoices VALIDATE CONSTRAINT fk_si_fy;
ALTER TABLE sales_invoice_items VALIDATE CONSTRAINT fk_sii_parent;

ALTER TABLE purchase_invoices VALIDATE CONSTRAINT fk_pi_lc;
ALTER TABLE purchase_invoices VALIDATE CONSTRAINT fk_pi_branch;
ALTER TABLE purchase_invoices VALIDATE CONSTRAINT fk_pi_fy;
ALTER TABLE purchase_invoice_items VALIDATE CONSTRAINT fk_pii_parent;

ALTER TABLE journal_entries VALIDATE CONSTRAINT fk_je_lc;
ALTER TABLE journal_entries VALIDATE CONSTRAINT fk_je_fy;

ALTER TABLE journal_entry_lines VALIDATE CONSTRAINT fk_jel_parent;
ALTER TABLE journal_entry_lines VALIDATE CONSTRAINT fk_jel_account;

ALTER TABLE sales_returns VALIDATE CONSTRAINT fk_sr_lc;
ALTER TABLE sales_returns VALIDATE CONSTRAINT fk_sr_branch;
ALTER TABLE sales_returns VALIDATE CONSTRAINT fk_sr_fy;
ALTER TABLE sales_return_items VALIDATE CONSTRAINT fk_sri_parent;

ALTER TABLE purchase_returns VALIDATE CONSTRAINT fk_pr_lc;
ALTER TABLE purchase_returns VALIDATE CONSTRAINT fk_pr_branch;
ALTER TABLE purchase_returns VALIDATE CONSTRAINT fk_pr_fy;
ALTER TABLE purchase_return_items VALIDATE CONSTRAINT fk_pri_parent;

ALTER TABLE draft_invoices VALIDATE CONSTRAINT fk_di_lc;
ALTER TABLE draft_invoice_items VALIDATE CONSTRAINT fk_dii_parent;

ALTER TABLE employees VALIDATE CONSTRAINT fk_employees_lc;
ALTER TABLE fixed_assets VALIDATE CONSTRAINT fk_fixed_assets_lc;

-- 2. Build composite lookup indexes (to optimize tenant scoping queries)
CREATE INDEX IF NOT EXISTS idx_currencies_scoping ON currencies (tenant_id, legal_company_id);
CREATE INDEX IF NOT EXISTS idx_accounts_scoping ON accounts (tenant_id, legal_company_id);
CREATE INDEX IF NOT EXISTS idx_products_scoping ON products (tenant_id, legal_company_id);
CREATE INDEX IF NOT EXISTS idx_customers_scoping ON customers (tenant_id, legal_company_id);
CREATE INDEX IF NOT EXISTS idx_suppliers_scoping ON suppliers (tenant_id, legal_company_id);
CREATE INDEX IF NOT EXISTS idx_warehouses_scoping ON warehouses (tenant_id, legal_company_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_pws_scoping ON product_warehouse_stock (tenant_id, legal_company_id, branch_id, warehouse_id);

CREATE INDEX IF NOT EXISTS idx_si_scoping ON sales_invoices (tenant_id, legal_company_id, branch_id, fiscal_year_id);
CREATE INDEX IF NOT EXISTS idx_sii_scoping ON sales_invoice_items (tenant_id, legal_company_id, invoice_id);

CREATE INDEX IF NOT EXISTS idx_pi_scoping ON purchase_invoices (tenant_id, legal_company_id, branch_id, fiscal_year_id);
CREATE INDEX IF NOT EXISTS idx_pii_scoping ON purchase_invoice_items (tenant_id, legal_company_id, invoice_id);

CREATE INDEX IF NOT EXISTS idx_je_scoping ON journal_entries (tenant_id, legal_company_id, fiscal_year_id);
CREATE INDEX IF NOT EXISTS idx_jel_scoping ON journal_entry_lines (tenant_id, legal_company_id, journal_entry_id, account_id);

CREATE INDEX IF NOT EXISTS idx_sr_scoping ON sales_returns (tenant_id, legal_company_id, branch_id, fiscal_year_id);
CREATE INDEX IF NOT EXISTS idx_sri_scoping ON sales_return_items (tenant_id, legal_company_id, return_id);

CREATE INDEX IF NOT EXISTS idx_pr_scoping ON purchase_returns (tenant_id, legal_company_id, branch_id, fiscal_year_id);
CREATE INDEX IF NOT EXISTS idx_pri_scoping ON purchase_return_items (tenant_id, legal_company_id, return_id);
