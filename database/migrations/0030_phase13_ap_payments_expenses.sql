-- Phase 13: Accounts Payable, Vendor Payments, Expenses, and Payables Reports Schema Extension
-- Migration 0030

BEGIN;

-- Ensure invoice_id is unique on purchase_invoices so foreign keys can reference it
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ux_purchase_invoices_invoice_id'
    ) THEN
        ALTER TABLE purchase_invoices ADD CONSTRAINT ux_purchase_invoices_invoice_id UNIQUE (invoice_id);
    END IF;
END $$;

-- 1. Vendor Payment Allocations Table
CREATE TABLE IF NOT EXISTS vendor_payment_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    legal_company_id INT,
    accounting_client_id UUID,
    branch_id INT,
    payment_id INT NOT NULL REFERENCES payment_vouchers(id) ON DELETE RESTRICT,
    bill_id INT NOT NULL REFERENCES purchase_invoices(invoice_id) ON DELETE RESTRICT,
    amount_applied NUMERIC(15,4) NOT NULL CHECK (amount_applied > 0),
    transaction_currency_amount NUMERIC(15,4) DEFAULT 0,
    base_currency_amount NUMERIC(15,4) DEFAULT 0,
    exchange_rate NUMERIC(12,6) DEFAULT 1.0,
    allocation_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    correlation_id VARCHAR(100),
    reversal_id UUID,
    created_by VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vpa_tenant_comp ON vendor_payment_allocations (tenant_id);
CREATE INDEX IF NOT EXISTS idx_vpa_payment_id ON vendor_payment_allocations (payment_id);
CREATE INDEX IF NOT EXISTS idx_vpa_bill_id ON vendor_payment_allocations (bill_id);

ALTER TABLE vendor_payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_payment_allocations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vpa_tenant_isolation ON vendor_payment_allocations;
CREATE POLICY vpa_tenant_isolation ON vendor_payment_allocations
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);

-- 2. Vendor Refunds Table
CREATE TABLE IF NOT EXISTS vendor_refunds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    legal_company_id INT,
    accounting_client_id UUID,
    branch_id INT,
    fiscal_year_id INT,
    fiscal_period_id INT,
    vendor_id INT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    payment_id INT REFERENCES payment_vouchers(id),
    refund_number VARCHAR(100) NOT NULL,
    refund_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    amount NUMERIC(15,4) NOT NULL CHECK (amount > 0),
    currency VARCHAR(10) NOT NULL DEFAULT 'ILS',
    exchange_rate NUMERIC(12,6) DEFAULT 1.0,
    payment_method VARCHAR(50) NOT NULL, -- CASH, BANK, CHECK
    cashbox_id UUID,
    bank_account_id UUID,
    reference_no VARCHAR(100),
    reason TEXT,
    posted_journal_id INT,
    status VARCHAR(50) DEFAULT 'POSTED',
    created_by VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vr_tenant_comp ON vendor_refunds (tenant_id);
CREATE INDEX IF NOT EXISTS idx_vr_vendor_id ON vendor_refunds (vendor_id);

ALTER TABLE vendor_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_refunds FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vr_tenant_isolation ON vendor_refunds;
CREATE POLICY vr_tenant_isolation ON vendor_refunds
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);

-- 3. Bounced Vendor Checks Table
CREATE TABLE IF NOT EXISTS bounced_vendor_checks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    legal_company_id INT,
    payment_id INT NOT NULL REFERENCES payment_vouchers(id),
    bounce_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    penalty_fee NUMERIC(15,4) DEFAULT 0,
    reason TEXT,
    journal_entry_id INT,
    created_by VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bvc_tenant_comp ON bounced_vendor_checks (tenant_id);
CREATE INDEX IF NOT EXISTS idx_bvc_payment_id ON bounced_vendor_checks (payment_id);

ALTER TABLE bounced_vendor_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE bounced_vendor_checks FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS bvc_tenant_isolation ON bounced_vendor_checks;
CREATE POLICY bvc_tenant_isolation ON bounced_vendor_checks
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);

-- 4. Extend Expenses Table if missing columns
ALTER TABLE expenses 
    ADD COLUMN IF NOT EXISTS category_id INT,
    ADD COLUMN IF NOT EXISTS vendor_id INT,
    ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50) DEFAULT 'Cash',
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS tax NUMERIC(15,4) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS currency VARCHAR(10) DEFAULT 'ILS',
    ADD COLUMN IF NOT EXISTS approval_status VARCHAR(50) DEFAULT 'DRAFT',
    ADD COLUMN IF NOT EXISTS approved_by VARCHAR(100),
    ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS is_billable BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS customer_id INT,
    ADD COLUMN IF NOT EXISTS project_id UUID,
    ADD COLUMN IF NOT EXISTS department_id INT,
    ADD COLUMN IF NOT EXISTS employee_id INT,
    ADD COLUMN IF NOT EXISTS markup_type VARCHAR(20) DEFAULT 'PERCENTAGE',
    ADD COLUMN IF NOT EXISTS markup_value NUMERIC(15,4) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS sales_invoice_id INT,
    ADD COLUMN IF NOT EXISTS is_reimbursed BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS reimbursement_payment_id INT,
    ADD COLUMN IF NOT EXISTS posted_journal_id INT,
    ADD COLUMN IF NOT EXISTS accounting_client_id UUID,
    ADD COLUMN IF NOT EXISTS is_employee_paid BOOLEAN DEFAULT FALSE;

-- 5. Record Migration History
INSERT INTO _migrations_history (id, migration_name, applied_at)
VALUES (30, '0030_phase13_ap_payments_expenses.sql', NOW())
ON CONFLICT (id) DO NOTHING;

COMMIT;
