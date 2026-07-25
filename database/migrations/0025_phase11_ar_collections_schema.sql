-- ============================================================================
-- Migration 0025: Phase 11 Accounts Receivable, Collections, Receipts & Statements
-- Authoritative Schema for Al-Baraka Accounting System (Al-Razzaq Investment Co.)
-- ============================================================================

-- Ensure unique constraint on sales_invoices.invoice_id
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'uq_sales_invoices_invoice_id'
    ) THEN
        ALTER TABLE sales_invoices ADD CONSTRAINT uq_sales_invoices_invoice_id UNIQUE (invoice_id);
    END IF;
END $$;

-- 1. CUSTOMER RECEIPTS
CREATE TABLE IF NOT EXISTS customer_receipts (
    receipt_id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL,
    company_id INTEGER NOT NULL DEFAULT 1,
    legal_company_id INTEGER,
    branch_id INTEGER,
    fiscal_year_id INTEGER,
    receipt_no VARCHAR(50) NOT NULL,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    receipt_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    value_date TIMESTAMPTZ,
    payment_method VARCHAR(50) NOT NULL, -- 'cash', 'bank', 'check', 'card', 'transfer', 'deposit', 'advance', 'unapplied'
    account_id INTEGER, -- GL Account ID for Cashbox / Bank Account
    check_number VARCHAR(50),
    bank_name VARCHAR(100),
    reference_number VARCHAR(100),
    currency VARCHAR(10) NOT NULL DEFAULT 'ILS',
    exchange_rate NUMERIC(15, 6) NOT NULL DEFAULT 1.000000,
    amount NUMERIC(15, 2) NOT NULL, -- Gross receipt amount in txn currency
    base_amount NUMERIC(15, 2) NOT NULL, -- Gross receipt amount in base currency
    applied_amount NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    unapplied_amount NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(30) NOT NULL DEFAULT 'posted', -- 'draft', 'posted', 'reversed', 'refunded', 'bounced'
    journal_entry_id INTEGER,
    reversal_journal_entry_id INTEGER,
    description TEXT,
    notes TEXT,
    idempotency_key VARCHAR(100),
    correlation_id VARCHAR(100),
    created_by VARCHAR(100),
    approved_by VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ,
    CONSTRAINT uq_customer_receipts_no UNIQUE (tenant_id, company_id, receipt_no)
);

CREATE INDEX IF NOT EXISTS idx_customer_receipts_tenant_customer ON customer_receipts(tenant_id, customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_receipts_status ON customer_receipts(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_customer_receipts_date ON customer_receipts(tenant_id, receipt_date);

-- 2. RECEIPT ALLOCATIONS
CREATE TABLE IF NOT EXISTS receipt_allocations (
    allocation_id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL,
    company_id INTEGER NOT NULL DEFAULT 1,
    receipt_id INTEGER NOT NULL REFERENCES customer_receipts(receipt_id),
    invoice_id INTEGER REFERENCES sales_invoices(invoice_id),
    credit_note_id INTEGER,
    applied_amount NUMERIC(15, 2) NOT NULL,
    base_amount NUMERIC(15, 2) NOT NULL,
    exchange_rate NUMERIC(15, 6) NOT NULL DEFAULT 1.000000,
    allocation_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(30) NOT NULL DEFAULT 'active', -- 'active', 'reversed'
    reversal_allocation_id INTEGER,
    correlation_id VARCHAR(100),
    created_by VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_receipt_allocations_tenant_receipt ON receipt_allocations(tenant_id, receipt_id);
CREATE INDEX IF NOT EXISTS idx_receipt_allocations_tenant_invoice ON receipt_allocations(tenant_id, invoice_id);

-- 3. CUSTOMER REFUNDS
CREATE TABLE IF NOT EXISTS customer_refunds (
    refund_id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL,
    company_id INTEGER NOT NULL DEFAULT 1,
    receipt_id INTEGER REFERENCES customer_receipts(receipt_id),
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    refund_no VARCHAR(50) NOT NULL,
    refund_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    payment_method VARCHAR(50) NOT NULL,
    account_id INTEGER,
    currency VARCHAR(10) NOT NULL DEFAULT 'ILS',
    exchange_rate NUMERIC(15, 6) NOT NULL DEFAULT 1.000000,
    amount NUMERIC(15, 2) NOT NULL,
    base_amount NUMERIC(15, 2) NOT NULL,
    reason TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'posted',
    journal_entry_id INTEGER,
    correlation_id VARCHAR(100),
    created_by VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_customer_refunds_no UNIQUE (tenant_id, company_id, refund_no)
);

CREATE INDEX IF NOT EXISTS idx_customer_refunds_tenant_customer ON customer_refunds(tenant_id, customer_id);

-- 4. BOUNCED PAYMENTS
CREATE TABLE IF NOT EXISTS bounced_payments (
    bounced_id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL,
    company_id INTEGER NOT NULL DEFAULT 1,
    receipt_id INTEGER NOT NULL REFERENCES customer_receipts(receipt_id),
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    bounced_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    bounced_reason TEXT,
    bank_charge_amount NUMERIC(15, 2) DEFAULT 0.00,
    journal_entry_id INTEGER,
    status VARCHAR(30) NOT NULL DEFAULT 'processed',
    created_by VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bounced_payments_tenant_receipt ON bounced_payments(tenant_id, receipt_id);

-- 5. COLLECTION RECORDS & NOTES & PROMISES
CREATE TABLE IF NOT EXISTS collection_records (
    record_id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL,
    company_id INTEGER NOT NULL DEFAULT 1,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    assigned_collector_id VARCHAR(100),
    priority VARCHAR(20) DEFAULT 'medium', -- 'low', 'medium', 'high', 'urgent'
    recovery_status VARCHAR(50) DEFAULT 'open', -- 'open', 'contacted', 'promise_made', 'disputed', 'escalated', 'closed'
    last_contact_date TIMESTAMPTZ,
    next_action_date TIMESTAMPTZ,
    next_action TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_collection_records_tenant_cust UNIQUE (tenant_id, company_id, customer_id)
);

CREATE TABLE IF NOT EXISTS collection_notes (
    note_id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL,
    company_id INTEGER NOT NULL DEFAULT 1,
    collection_record_id INTEGER NOT NULL REFERENCES collection_records(record_id),
    note_text TEXT NOT NULL,
    contact_type VARCHAR(50) DEFAULT 'phone', -- 'phone', 'email', 'in_person', 'letter'
    created_by VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS promises_to_pay (
    promise_id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL,
    company_id INTEGER NOT NULL DEFAULT 1,
    collection_record_id INTEGER REFERENCES collection_records(record_id),
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    promise_amount NUMERIC(15, 2) NOT NULL,
    promise_date TIMESTAMPTZ NOT NULL,
    promise_status VARCHAR(30) DEFAULT 'pending', -- 'pending', 'kept', 'broken', 'cancelled'
    notes TEXT,
    created_by VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 6. CREDIT LIMITS & OVERRIDES
CREATE TABLE IF NOT EXISTS customer_credit_limits (
    limit_id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL,
    company_id INTEGER NOT NULL DEFAULT 1,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    credit_limit NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    warning_threshold_percent NUMERIC(5, 2) DEFAULT 80.00,
    hard_block_enabled BOOLEAN DEFAULT TRUE,
    overdue_block_enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_customer_credit_limits UNIQUE (tenant_id, company_id, customer_id)
);

CREATE TABLE IF NOT EXISTS credit_overrides (
    override_id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL,
    company_id INTEGER NOT NULL DEFAULT 1,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    invoice_id INTEGER,
    sales_order_id UUID,
    override_amount NUMERIC(15, 2) NOT NULL,
    reason TEXT NOT NULL,
    approved_by VARCHAR(100) NOT NULL,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 7. ENABLE ROW-LEVEL SECURITY (RLS)
ALTER TABLE customer_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipt_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE bounced_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE collection_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE collection_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE promises_to_pay ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_credit_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_overrides ENABLE ROW LEVEL SECURITY;

-- RLS Policies for tenant isolation
DROP POLICY IF EXISTS customer_receipts_tenant_policy ON customer_receipts;
CREATE POLICY customer_receipts_tenant_policy ON customer_receipts
    FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS receipt_allocations_tenant_policy ON receipt_allocations;
CREATE POLICY receipt_allocations_tenant_policy ON receipt_allocations
    FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS customer_refunds_tenant_policy ON customer_refunds;
CREATE POLICY customer_refunds_tenant_policy ON customer_refunds
    FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS bounced_payments_tenant_policy ON bounced_payments;
CREATE POLICY bounced_payments_tenant_policy ON bounced_payments
    FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS collection_records_tenant_policy ON collection_records;
CREATE POLICY collection_records_tenant_policy ON collection_records
    FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS collection_notes_tenant_policy ON collection_notes;
CREATE POLICY collection_notes_tenant_policy ON collection_notes
    FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS promises_to_pay_tenant_policy ON promises_to_pay;
CREATE POLICY promises_to_pay_tenant_policy ON promises_to_pay
    FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS customer_credit_limits_tenant_policy ON customer_credit_limits;
CREATE POLICY customer_credit_limits_tenant_policy ON customer_credit_limits
    FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS credit_overrides_tenant_policy ON credit_overrides;
CREATE POLICY credit_overrides_tenant_policy ON credit_overrides
    FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- Grant privileges to app_runtime_role and authenticated
GRANT ALL ON customer_receipts TO authenticated, app_runtime_role;
GRANT ALL ON receipt_allocations TO authenticated, app_runtime_role;
GRANT ALL ON customer_refunds TO authenticated, app_runtime_role;
GRANT ALL ON bounced_payments TO authenticated, app_runtime_role;
GRANT ALL ON collection_records TO authenticated, app_runtime_role;
GRANT ALL ON collection_notes TO authenticated, app_runtime_role;
GRANT ALL ON promises_to_pay TO authenticated, app_runtime_role;
GRANT ALL ON customer_credit_limits TO authenticated, app_runtime_role;
GRANT ALL ON credit_overrides TO authenticated, app_runtime_role;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, app_runtime_role;

-- 8. SECURITY-MASKED VIEWS
CREATE OR REPLACE VIEW vw_masked_customer_receipts AS
SELECT
    receipt_id,
    tenant_id,
    company_id,
    receipt_no,
    customer_id,
    receipt_date,
    payment_method,
    currency,
    amount,
    applied_amount,
    unapplied_amount,
    status,
    created_at
FROM customer_receipts;

CREATE OR REPLACE VIEW vw_masked_receipt_allocations AS
SELECT
    allocation_id,
    tenant_id,
    company_id,
    receipt_id,
    invoice_id,
    applied_amount,
    allocation_date,
    status
FROM receipt_allocations;

CREATE OR REPLACE VIEW vw_masked_collections AS
SELECT
    record_id,
    tenant_id,
    company_id,
    customer_id,
    assigned_collector_id,
    priority,
    recovery_status,
    next_action_date
FROM collection_records;

GRANT SELECT ON vw_masked_customer_receipts TO authenticated, app_runtime_role;
GRANT SELECT ON vw_masked_receipt_allocations TO authenticated, app_runtime_role;
GRANT SELECT ON vw_masked_collections TO authenticated, app_runtime_role;
