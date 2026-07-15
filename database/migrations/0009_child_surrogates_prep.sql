-- database/migrations/0009_child_surrogates_prep.sql
-- Add surrogate parent columns to child tables.

ALTER TABLE sales_invoice_items 
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS invoice_id INTEGER;

ALTER TABLE purchase_invoice_items 
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS invoice_id INTEGER;

ALTER TABLE journal_entry_lines 
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS journal_entry_id INTEGER,
  ADD COLUMN IF NOT EXISTS account_id INTEGER,
  ADD COLUMN IF NOT EXISTS original_credit NUMERIC(18,4) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS original_debit NUMERIC(18,4) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(18,8) DEFAULT 1,
  ADD COLUMN IF NOT EXISTS currency_code VARCHAR(10) DEFAULT 'ILS';

ALTER TABLE sales_return_items 
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS return_id INTEGER;

ALTER TABLE purchase_return_items 
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS return_id INTEGER;

ALTER TABLE draft_invoice_items 
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER,
  ADD COLUMN IF NOT EXISTS draft_invoice_id INTEGER;

ALTER TABLE bom_items 
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;

ALTER TABLE restaurant_order_items 
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS legal_company_id INTEGER;
