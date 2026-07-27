-- database/migrations/0028_phase12_ap_purchases_schema.sql
-- Phase 12 AP & Purchasing Extensions (Purchase Orders, Items, AP Mappings, and Indexes)

CREATE TABLE IF NOT EXISTS purchase_orders (
  id SERIAL PRIMARY KEY,
  po_no VARCHAR(50) NOT NULL,
  company_id INT NOT NULL DEFAULT 1,
  legal_company_id INT NOT NULL DEFAULT 1,
  tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001',
  branch_id INT NOT NULL DEFAULT 1,
  fiscal_year_id INT NOT NULL DEFAULT 1,
  supplier_id INT NOT NULL,
  order_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expected_delivery_date DATE,
  status VARCHAR(50) NOT NULL DEFAULT 'Draft',
  currency VARCHAR(10) NOT NULL DEFAULT 'SAR',
  exchange_rate NUMERIC(15, 6) DEFAULT 1.0,
  subtotal NUMERIC(15, 4) DEFAULT 0.0,
  discount NUMERIC(15, 4) DEFAULT 0.0,
  tax NUMERIC(15, 4) DEFAULT 0.0,
  grand_total NUMERIC(15, 4) DEFAULT 0.0,
  payment_terms VARCHAR(100),
  notes TEXT,
  created_by VARCHAR(100),
  updated_by VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT uq_po_tenant_no UNIQUE (tenant_id, po_no)
);

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id SERIAL PRIMARY KEY,
  po_id INT NOT NULL,
  po_no VARCHAR(50) NOT NULL,
  tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001',
  legal_company_id INT NOT NULL DEFAULT 1,
  product_id INT NOT NULL,
  quantity NUMERIC(15, 4) NOT NULL DEFAULT 1,
  received_quantity NUMERIC(15, 4) NOT NULL DEFAULT 0,
  billed_quantity NUMERIC(15, 4) NOT NULL DEFAULT 0,
  unit_price NUMERIC(15, 4) NOT NULL DEFAULT 0,
  unit_used VARCHAR(20) NOT NULL DEFAULT 'PCS',
  subtotal NUMERIC(15, 4) NOT NULL DEFAULT 0,
  tax NUMERIC(15, 4) DEFAULT 0,
  warehouse_id INT DEFAULT 1,
  created_by VARCHAR(100),
  updated_by VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS payment_vouchers (
  id SERIAL PRIMARY KEY,
  voucher_no VARCHAR(50) NOT NULL,
  company_id INT NOT NULL DEFAULT 1,
  legal_company_id INT NOT NULL DEFAULT 1,
  tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001',
  branch_id INT NOT NULL DEFAULT 1,
  fiscal_year_id INT NOT NULL DEFAULT 1,
  voucher_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  payment_type VARCHAR(50) NOT NULL DEFAULT 'SupplierPayment',
  beneficiary_name VARCHAR(255),
  amount NUMERIC(15, 4) NOT NULL DEFAULT 0,
  payment_mode VARCHAR(50) NOT NULL DEFAULT 'Bank',
  reference_no VARCHAR(100),
  status VARCHAR(50) NOT NULL DEFAULT 'Approved',
  notes TEXT,
  created_by VARCHAR(100),
  updated_by VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT uq_pv_tenant_no UNIQUE (tenant_id, voucher_no)
);

CREATE INDEX IF NOT EXISTS idx_po_tenant_supplier ON purchase_orders(tenant_id, supplier_id);
CREATE INDEX IF NOT EXISTS idx_po_status ON purchase_orders(status);
CREATE INDEX IF NOT EXISTS idx_po_items_poid ON purchase_order_items(po_id);
CREATE INDEX IF NOT EXISTS idx_purchase_invoices_supplier ON purchase_invoices(tenant_id, supplier_id, invoice_date);
CREATE INDEX IF NOT EXISTS idx_purchase_returns_supplier ON purchase_returns(tenant_id, supplier_id, return_date);
CREATE INDEX IF NOT EXISTS idx_payment_vouchers_tenant ON payment_vouchers(tenant_id, voucher_date);

-- Ensure AP Default Account Mappings
INSERT INTO tenant_account_mappings (tenant_id, legal_company_id, mapping_key, account_id, is_active, effective_date)
VALUES 
  ('00000000-0000-0000-0000-000000000001', 1, 'ACCOUNTS_PAYABLE', 2101, true, '2020-01-01'),
  ('00000000-0000-0000-0000-000000000001', 1, 'PAYABLES_CONTROL', 2101, true, '2020-01-01'),
  ('00000000-0000-0000-0000-000000000001', 1, 'PURCHASE_EXPENSE', 5101, true, '2020-01-01'),
  ('00000000-0000-0000-0000-000000000001', 1, 'VAT_INPUT_TAX', 2201, true, '2020-01-01'),
  ('00000000-0000-0000-0000-000000000001', 1, 'PURCHASE_DISCOUNT', 5102, true, '2020-01-01'),
  ('00000000-0000-0000-0000-000000000001', 1, 'PURCHASE_RETURN', 5103, true, '2020-01-01')
ON CONFLICT DO NOTHING;
