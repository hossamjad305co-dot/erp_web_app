-- database/migrations/0012_constraint_hardening.sql
-- Harden newly added columns to NOT NULL and add composite foreign key constraints as NOT VALID.

-- 1. Set columns to NOT NULL
ALTER TABLE currencies ALTER COLUMN tenant_id SET NOT NULL, ALTER COLUMN legal_company_id SET NOT NULL;
ALTER TABLE accounts ALTER COLUMN tenant_id SET NOT NULL, ALTER COLUMN legal_company_id SET NOT NULL;
ALTER TABLE products ALTER COLUMN tenant_id SET NOT NULL, ALTER COLUMN legal_company_id SET NOT NULL;
ALTER TABLE customers ALTER COLUMN tenant_id SET NOT NULL, ALTER COLUMN legal_company_id SET NOT NULL;
ALTER TABLE suppliers ALTER COLUMN tenant_id SET NOT NULL, ALTER COLUMN legal_company_id SET NOT NULL;
ALTER TABLE warehouses ALTER COLUMN tenant_id SET NOT NULL, ALTER COLUMN legal_company_id SET NOT NULL, ALTER COLUMN branch_id SET NOT NULL;
ALTER TABLE product_warehouse_stock ALTER COLUMN tenant_id SET NOT NULL, ALTER COLUMN legal_company_id SET NOT NULL, ALTER COLUMN branch_id SET NOT NULL;

ALTER TABLE sales_invoices 
  ALTER COLUMN tenant_id SET NOT NULL, 
  ALTER COLUMN legal_company_id SET NOT NULL,
  ALTER COLUMN branch_id SET NOT NULL,
  ALTER COLUMN fiscal_year_id SET NOT NULL;

ALTER TABLE sales_invoice_items 
  ALTER COLUMN tenant_id SET NOT NULL, 
  ALTER COLUMN legal_company_id SET NOT NULL,
  ALTER COLUMN invoice_id SET NOT NULL;

ALTER TABLE purchase_invoices 
  ALTER COLUMN tenant_id SET NOT NULL, 
  ALTER COLUMN legal_company_id SET NOT NULL,
  ALTER COLUMN branch_id SET NOT NULL,
  ALTER COLUMN fiscal_year_id SET NOT NULL;

ALTER TABLE purchase_invoice_items 
  ALTER COLUMN tenant_id SET NOT NULL, 
  ALTER COLUMN legal_company_id SET NOT NULL,
  ALTER COLUMN invoice_id SET NOT NULL;

ALTER TABLE journal_entries 
  ALTER COLUMN tenant_id SET NOT NULL, 
  ALTER COLUMN legal_company_id SET NOT NULL,
  ALTER COLUMN fiscal_year_id SET NOT NULL;

ALTER TABLE journal_entry_lines 
  ALTER COLUMN tenant_id SET NOT NULL, 
  ALTER COLUMN legal_company_id SET NOT NULL,
  ALTER COLUMN journal_entry_id SET NOT NULL,
  ALTER COLUMN account_id SET NOT NULL;

ALTER TABLE sales_returns 
  ALTER COLUMN tenant_id SET NOT NULL, 
  ALTER COLUMN legal_company_id SET NOT NULL,
  ALTER COLUMN branch_id SET NOT NULL,
  ALTER COLUMN fiscal_year_id SET NOT NULL;

ALTER TABLE sales_return_items 
  ALTER COLUMN tenant_id SET NOT NULL, 
  ALTER COLUMN legal_company_id SET NOT NULL,
  ALTER COLUMN return_id SET NOT NULL;

ALTER TABLE purchase_returns 
  ALTER COLUMN tenant_id SET NOT NULL, 
  ALTER COLUMN legal_company_id SET NOT NULL,
  ALTER COLUMN branch_id SET NOT NULL,
  ALTER COLUMN fiscal_year_id SET NOT NULL;

ALTER TABLE purchase_return_items 
  ALTER COLUMN tenant_id SET NOT NULL, 
  ALTER COLUMN legal_company_id SET NOT NULL,
  ALTER COLUMN return_id SET NOT NULL;

ALTER TABLE draft_invoices 
  ALTER COLUMN tenant_id SET NOT NULL, 
  ALTER COLUMN legal_company_id SET NOT NULL;

ALTER TABLE draft_invoice_items 
  ALTER COLUMN tenant_id SET NOT NULL, 
  ALTER COLUMN legal_company_id SET NOT NULL,
  ALTER COLUMN draft_invoice_id SET NOT NULL;

ALTER TABLE employees 
  ALTER COLUMN tenant_id SET NOT NULL, 
  ALTER COLUMN legal_company_id SET NOT NULL;

ALTER TABLE fixed_assets 
  ALTER COLUMN tenant_id SET NOT NULL, 
  ALTER COLUMN legal_company_id SET NOT NULL;

-- 2. Add composite foreign key constraints NOT VALID
ALTER TABLE currencies ADD CONSTRAINT fk_currencies_lc FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE accounts ADD CONSTRAINT fk_accounts_lc FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE products ADD CONSTRAINT fk_products_lc FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE customers ADD CONSTRAINT fk_customers_lc FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE suppliers ADD CONSTRAINT fk_suppliers_lc FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT NOT VALID;

ALTER TABLE warehouses ADD CONSTRAINT fk_warehouses_lc FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE warehouses ADD CONSTRAINT fk_warehouses_branch FOREIGN KEY (tenant_id, legal_company_id, branch_id) REFERENCES branches(tenant_id, legal_company_id, id) ON DELETE RESTRICT NOT VALID;

ALTER TABLE product_warehouse_stock ADD CONSTRAINT fk_pws_warehouse FOREIGN KEY (tenant_id, legal_company_id, branch_id, warehouse_id) REFERENCES warehouses(tenant_id, legal_company_id, branch_id, id) ON DELETE RESTRICT NOT VALID;

ALTER TABLE sales_invoices ADD CONSTRAINT fk_si_lc FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE sales_invoices ADD CONSTRAINT fk_si_branch FOREIGN KEY (tenant_id, legal_company_id, branch_id) REFERENCES branches(tenant_id, legal_company_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE sales_invoices ADD CONSTRAINT fk_si_fy FOREIGN KEY (tenant_id, legal_company_id, fiscal_year_id) REFERENCES fiscal_years(tenant_id, legal_company_id, id) ON DELETE RESTRICT NOT VALID;

ALTER TABLE sales_invoice_items ADD CONSTRAINT fk_sii_parent FOREIGN KEY (tenant_id, legal_company_id, invoice_id) REFERENCES sales_invoices(tenant_id, legal_company_id, invoice_id) ON DELETE CASCADE NOT VALID;

ALTER TABLE purchase_invoices ADD CONSTRAINT fk_pi_lc FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE purchase_invoices ADD CONSTRAINT fk_pi_branch FOREIGN KEY (tenant_id, legal_company_id, branch_id) REFERENCES branches(tenant_id, legal_company_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE purchase_invoices ADD CONSTRAINT fk_pi_fy FOREIGN KEY (tenant_id, legal_company_id, fiscal_year_id) REFERENCES fiscal_years(tenant_id, legal_company_id, id) ON DELETE RESTRICT NOT VALID;

ALTER TABLE purchase_invoice_items ADD CONSTRAINT fk_pii_parent FOREIGN KEY (tenant_id, legal_company_id, invoice_id) REFERENCES purchase_invoices(tenant_id, legal_company_id, invoice_id) ON DELETE CASCADE NOT VALID;

ALTER TABLE journal_entries ADD CONSTRAINT fk_je_lc FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE journal_entries ADD CONSTRAINT fk_je_fy FOREIGN KEY (tenant_id, legal_company_id, fiscal_year_id) REFERENCES fiscal_years(tenant_id, legal_company_id, id) ON DELETE RESTRICT NOT VALID;

ALTER TABLE journal_entry_lines ADD CONSTRAINT fk_jel_parent FOREIGN KEY (tenant_id, legal_company_id, journal_entry_id) REFERENCES journal_entries(tenant_id, legal_company_id, entry_id) ON DELETE CASCADE NOT VALID;
ALTER TABLE journal_entry_lines ADD CONSTRAINT fk_jel_account FOREIGN KEY (tenant_id, legal_company_id, account_id) REFERENCES accounts(tenant_id, legal_company_id, account_id) ON DELETE RESTRICT NOT VALID;

ALTER TABLE sales_returns ADD CONSTRAINT fk_sr_lc FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE sales_returns ADD CONSTRAINT fk_sr_branch FOREIGN KEY (tenant_id, legal_company_id, branch_id) REFERENCES branches(tenant_id, legal_company_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE sales_returns ADD CONSTRAINT fk_sr_fy FOREIGN KEY (tenant_id, legal_company_id, fiscal_year_id) REFERENCES fiscal_years(tenant_id, legal_company_id, id) ON DELETE RESTRICT NOT VALID;

ALTER TABLE sales_return_items ADD CONSTRAINT fk_sri_parent FOREIGN KEY (tenant_id, legal_company_id, return_id) REFERENCES sales_returns(tenant_id, legal_company_id, return_id) ON DELETE CASCADE NOT VALID;

ALTER TABLE purchase_returns ADD CONSTRAINT fk_pr_lc FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE purchase_returns ADD CONSTRAINT fk_pr_branch FOREIGN KEY (tenant_id, legal_company_id, branch_id) REFERENCES branches(tenant_id, legal_company_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE purchase_returns ADD CONSTRAINT fk_pr_fy FOREIGN KEY (tenant_id, legal_company_id, fiscal_year_id) REFERENCES fiscal_years(tenant_id, legal_company_id, id) ON DELETE RESTRICT NOT VALID;

ALTER TABLE purchase_return_items ADD CONSTRAINT fk_pri_parent FOREIGN KEY (tenant_id, legal_company_id, return_id) REFERENCES purchase_returns(tenant_id, legal_company_id, return_id) ON DELETE CASCADE NOT VALID;

ALTER TABLE draft_invoices ADD CONSTRAINT fk_di_lc FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE draft_invoice_items ADD CONSTRAINT fk_dii_parent FOREIGN KEY (tenant_id, legal_company_id, draft_invoice_id) REFERENCES draft_invoices(tenant_id, legal_company_id, invoice_id) ON DELETE CASCADE NOT VALID;

ALTER TABLE employees ADD CONSTRAINT fk_employees_lc FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE fixed_assets ADD CONSTRAINT fk_fixed_assets_lc FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT NOT VALID;
