-- database/migrations/0029_phase12_purchasing_integrity.sql
-- Phase 12 Purchasing Integrity Extensions (Purchase Requests, Purchase Receipts, Vendor Credit Allocations, Account Mappings, and Matching Rules)

-- 1. PURCHASE REQUESTS & ITEMS
CREATE TABLE IF NOT EXISTS purchase_requests (
  id SERIAL PRIMARY KEY,
  pr_no VARCHAR(50) NOT NULL,
  company_id INT NOT NULL DEFAULT 1,
  legal_company_id INT NOT NULL DEFAULT 1,
  tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001',
  branch_id INT NOT NULL DEFAULT 1,
  department VARCHAR(100),
  requested_by VARCHAR(100) NOT NULL,
  approved_by VARCHAR(100),
  rejected_by VARCHAR(100),
  rejection_reason TEXT,
  request_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  required_date DATE,
  status VARCHAR(50) NOT NULL DEFAULT 'Draft', -- Draft, Submitted, Approved, Rejected, Cancelled, Converted
  converted_po_id INT,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT uq_pr_tenant_no UNIQUE (tenant_id, pr_no)
);

CREATE TABLE IF NOT EXISTS purchase_request_items (
  id SERIAL PRIMARY KEY,
  pr_id INT NOT NULL,
  pr_no VARCHAR(50) NOT NULL,
  tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001',
  legal_company_id INT NOT NULL DEFAULT 1,
  product_id INT NOT NULL,
  quantity NUMERIC(15, 4) NOT NULL DEFAULT 1,
  estimated_unit_price NUMERIC(15, 4) DEFAULT 0,
  unit_used VARCHAR(20) DEFAULT 'PCS',
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP
);

-- 2. TRANSACTIONAL GOODS & SERVICE RECEIPTS
CREATE TABLE IF NOT EXISTS purchase_receipts (
  id SERIAL PRIMARY KEY,
  receipt_no VARCHAR(50) NOT NULL,
  company_id INT NOT NULL DEFAULT 1,
  legal_company_id INT NOT NULL DEFAULT 1,
  tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001',
  branch_id INT NOT NULL DEFAULT 1,
  fiscal_year_id INT NOT NULL DEFAULT 1,
  po_id INT NOT NULL,
  po_no VARCHAR(50) NOT NULL,
  supplier_id INT NOT NULL,
  warehouse_id INT NOT NULL DEFAULT 1,
  receipt_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  receipt_type VARCHAR(20) NOT NULL DEFAULT 'Goods', -- Goods | Service
  status VARCHAR(50) NOT NULL DEFAULT 'Received', -- Received | Reversed | Corrected
  reversal_of_receipt_id INT,
  created_by VARCHAR(100) NOT NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT uq_prc_tenant_no UNIQUE (tenant_id, receipt_no)
);

CREATE TABLE IF NOT EXISTS purchase_receipt_items (
  id SERIAL PRIMARY KEY,
  receipt_id INT NOT NULL,
  receipt_no VARCHAR(50) NOT NULL,
  po_item_id INT NOT NULL,
  product_id INT NOT NULL,
  tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001',
  legal_company_id INT NOT NULL DEFAULT 1,
  accepted_quantity NUMERIC(15, 4) NOT NULL DEFAULT 0,
  rejected_quantity NUMERIC(15, 4) NOT NULL DEFAULT 0,
  unit_price NUMERIC(15, 4) NOT NULL DEFAULT 0,
  unit_used VARCHAR(20) NOT NULL DEFAULT 'PCS',
  subtotal NUMERIC(15, 4) NOT NULL DEFAULT 0,
  warehouse_id INT DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP
);

-- 3. IMMUTABLE VENDOR CREDIT ALLOCATIONS
CREATE TABLE IF NOT EXISTS vendor_credit_applications (
  id SERIAL PRIMARY KEY,
  application_no VARCHAR(50) NOT NULL,
  tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001',
  legal_company_id INT NOT NULL DEFAULT 1,
  branch_id INT NOT NULL DEFAULT 1,
  fiscal_year_id INT NOT NULL DEFAULT 1,
  vendor_credit_id INT NOT NULL,
  credit_no VARCHAR(50) NOT NULL,
  bill_id INT NOT NULL,
  bill_no VARCHAR(50) NOT NULL,
  supplier_id INT NOT NULL,
  applied_amount NUMERIC(15, 4) NOT NULL,
  amount_transaction NUMERIC(15, 4) NOT NULL,
  amount_base NUMERIC(15, 4) NOT NULL,
  exchange_rate NUMERIC(15, 6) DEFAULT 1.0,
  application_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  correlation_id VARCHAR(100),
  status VARCHAR(50) NOT NULL DEFAULT 'Active', -- Active | Reversed
  reversal_id INT,
  created_by VARCHAR(100) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT uq_vca_tenant_no UNIQUE (tenant_id, application_no)
);

-- 4. INDEXES & CONSTRAINTS
CREATE INDEX IF NOT EXISTS idx_pr_tenant_status ON purchase_requests(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_prc_tenant_poid ON purchase_receipts(tenant_id, po_id);
CREATE INDEX IF NOT EXISTS idx_vca_tenant_credit ON vendor_credit_applications(tenant_id, vendor_credit_id);
CREATE INDEX IF NOT EXISTS idx_vca_tenant_bill ON vendor_credit_applications(tenant_id, bill_id);

-- Ensure Account Mappings for Purchasing & Inventory
INSERT INTO tenant_account_mappings (tenant_id, legal_company_id, mapping_key, account_id, is_active, effective_date)
VALUES 
  ('00000000-0000-0000-0000-000000000001', 1, 'INVENTORY_ASSET', 1201, true, '2020-01-01'),
  ('00000000-0000-0000-0000-000000000001', 1, 'GOODS_RECEIVED_NOT_INVOICED', 2105, true, '2020-01-01'),
  ('00000000-0000-0000-0000-000000000001', 1, 'PURCHASE_PRICE_VARIANCE', 5104, true, '2020-01-01'),
  ('00000000-0000-0000-0000-000000000001', 1, 'PURCHASE_TAX_VARIANCE', 5105, true, '2020-01-01')
ON CONFLICT DO NOTHING;
