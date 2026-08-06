-- 1. Composite uniqueness and surrogate key sequence default on accounts
DO $$
BEGIN
    CREATE SEQUENCE IF NOT EXISTS accounts_account_id_seq;
    ALTER TABLE accounts ALTER COLUMN account_id SET DEFAULT nextval('accounts_account_id_seq');
    UPDATE accounts SET account_id = nextval('accounts_account_id_seq') WHERE account_id IS NULL;
    PERFORM setval('accounts_account_id_seq', (SELECT COALESCE(MAX(account_id), 1000) FROM accounts) + 1);

    -- Drop legacy single-tenant foreign keys referencing accounts(account_code)
    ALTER TABLE sales_invoices DROP CONSTRAINT IF EXISTS sales_invoices_payment_account_fkey;
    ALTER TABLE purchase_invoices DROP CONSTRAINT IF EXISTS purchase_invoices_payment_account_fkey;
    ALTER TABLE cashbox_transactions DROP CONSTRAINT IF EXISTS cashbox_transactions_account_code_fkey;
    ALTER TABLE expenses DROP CONSTRAINT IF EXISTS expenses_account_code_fkey;
    ALTER TABLE expenses DROP CONSTRAINT IF EXISTS expenses_paid_from_fkey;
    ALTER TABLE journal_entry_lines DROP CONSTRAINT IF EXISTS journal_entry_lines_account_code_fkey;
    ALTER TABLE recurring_expenses DROP CONSTRAINT IF EXISTS recurring_expenses_account_code_fkey;
    ALTER TABLE payroll_items DROP CONSTRAINT IF EXISTS payroll_items_paid_from_account_fkey;
    ALTER TABLE fixed_assets DROP CONSTRAINT IF EXISTS fixed_assets_asset_account_fkey;
    ALTER TABLE fixed_assets DROP CONSTRAINT IF EXISTS fixed_assets_accum_deprec_account_fkey;
    ALTER TABLE fixed_assets DROP CONSTRAINT IF EXISTS fixed_assets_deprec_expense_account_fkey;
    ALTER TABLE salary_payments DROP CONSTRAINT IF EXISTS salary_payments_paid_from_account_fkey;

    -- Drop legacy primary key and legacy unique constraint on (company_id, account_code)
    ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_pkey;
    ALTER TABLE accounts DROP CONSTRAINT IF EXISTS ux_accounts_company_code;
    DROP INDEX IF EXISTS ux_accounts_company_code;
    
    -- Set surrogate account_id as primary key
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'accounts_pkey' AND contype = 'p'
    ) THEN
        ALTER TABLE accounts ADD PRIMARY KEY (account_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ux_accounts_legal_company_code'
    ) THEN
        ALTER TABLE accounts ADD CONSTRAINT ux_accounts_legal_company_code UNIQUE (legal_company_id, account_code);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ux_accounts_tenant_company_code'
    ) THEN
        ALTER TABLE accounts ADD CONSTRAINT ux_accounts_tenant_company_code UNIQUE (tenant_id, legal_company_id, account_code);
    END IF;
END $$;

-- 2. Accounting Periods table for monthly and closing periods of fiscal years
CREATE TABLE IF NOT EXISTS accounting_periods (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    legal_company_id INT NOT NULL REFERENCES legal_companies(id) ON DELETE CASCADE,
    fiscal_year_id INT NOT NULL REFERENCES fiscal_years(id) ON DELETE CASCADE,
    period_number INT NOT NULL,
    name_ar VARCHAR(100) NOT NULL,
    name_en VARCHAR(100),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'SoftClosed', 'HardClosed', 'Reopened')),
    is_closing_period BOOLEAN NOT NULL DEFAULT FALSE,
    locked_at TIMESTAMP WITH TIME ZONE,
    locked_by_user_id UUID,
    reopened_at TIMESTAMP WITH TIME ZONE,
    reopened_by_user_id UUID,
    reopen_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ux_period_tenant_company_fy_num UNIQUE (tenant_id, legal_company_id, fiscal_year_id, period_number)
);

-- 3. Exchange Rates table
CREATE TABLE IF NOT EXISTS exchange_rates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    legal_company_id INT REFERENCES legal_companies(id) ON DELETE CASCADE,
    from_currency VARCHAR(10) NOT NULL,
    to_currency VARCHAR(10) NOT NULL,
    effective_date TIMESTAMP WITH TIME ZONE NOT NULL,
    rate NUMERIC(18, 8) NOT NULL CHECK (rate > 0),
    rate_source VARCHAR(50) DEFAULT 'Manual',
    version INT NOT NULL DEFAULT 1,
    created_by UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Numbering Sequences table
CREATE TABLE IF NOT EXISTS numbering_sequences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    legal_company_id INT REFERENCES legal_companies(id) ON DELETE CASCADE,
    accounting_client_id INT,
    document_type VARCHAR(50) NOT NULL,
    branch_id INT REFERENCES branches(id) ON DELETE CASCADE,
    fiscal_year_id INT REFERENCES fiscal_years(id) ON DELETE CASCADE,
    prefix VARCHAR(20) DEFAULT '',
    suffix VARCHAR(20) DEFAULT '',
    current_number INT NOT NULL DEFAULT 0,
    padding INT NOT NULL DEFAULT 6,
    reset_policy VARCHAR(20) DEFAULT 'FiscalYear' CHECK (reset_policy IN ('FiscalYear', 'Monthly', 'Never')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. Cost Centers table
CREATE TABLE IF NOT EXISTS cost_centers (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    legal_company_id INT REFERENCES legal_companies(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL,
    name_ar VARCHAR(255) NOT NULL,
    name_en VARCHAR(255),
    parent_id INT REFERENCES cost_centers(id),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ux_cost_centers_tenant_company_code UNIQUE (tenant_id, legal_company_id, code)
);

-- 6. Tag Groups table
CREATE TABLE IF NOT EXISTS tag_groups (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    legal_company_id INT REFERENCES legal_companies(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL,
    name_ar VARCHAR(255) NOT NULL,
    name_en VARCHAR(255),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ux_tag_groups_tenant_company_code UNIQUE (tenant_id, legal_company_id, code)
);

-- 7. Tags table
CREATE TABLE IF NOT EXISTS tags (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    tag_group_id INT NOT NULL REFERENCES tag_groups(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL,
    name_ar VARCHAR(255) NOT NULL,
    name_en VARCHAR(255),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ux_tags_tenant_group_code UNIQUE (tenant_id, tag_group_id, code)
);

-- 2. Ensure fn_derive_company_scope respects explicit multi-tenant parameters
CREATE OR REPLACE FUNCTION fn_derive_company_scope()
RETURNS TRIGGER AS $$
DECLARE
  v_count INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
BEGIN
  IF NEW.tenant_id IS NOT NULL AND NEW.legal_company_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*), MIN(id)
  INTO v_count, v_lc_id
  FROM legal_companies
  WHERE legacy_company_id = NEW.company_id;

  IF v_count = 0 THEN
    RETURN NEW;
  ELSIF v_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = '21000';
  END IF;

  SELECT tenant_id INTO v_tenant_id
  FROM legal_companies
  WHERE id = v_lc_id;

  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 8. Accounting Dimensions table
CREATE TABLE IF NOT EXISTS accounting_dimensions (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    legal_company_id INT REFERENCES legal_companies(id) ON DELETE CASCADE,
    dimension_type VARCHAR(50) NOT NULL CHECK (dimension_type IN ('Branch', 'Department', 'CostCenter', 'ProjectRef', 'TagGroup', 'Custom')),
    code VARCHAR(50) NOT NULL,
    name_ar VARCHAR(255) NOT NULL,
    name_en VARCHAR(255),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ux_dimensions_tenant_company_type_code UNIQUE (tenant_id, legal_company_id, dimension_type, code)
);

-- 9. Opening Balance Batches table
CREATE TABLE IF NOT EXISTS opening_balance_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    legal_company_id INT NOT NULL REFERENCES legal_companies(id) ON DELETE CASCADE,
    fiscal_year_id INT NOT NULL REFERENCES fiscal_years(id) ON DELETE CASCADE,
    opening_date DATE NOT NULL,
    batch_number VARCHAR(50) NOT NULL,
    idempotency_key VARCHAR(255) UNIQUE,
    source_hash VARCHAR(64),
    total_debits NUMERIC(18, 4) NOT NULL DEFAULT 0.0000,
    total_credits NUMERIC(18, 4) NOT NULL DEFAULT 0.0000,
    status VARCHAR(20) NOT NULL DEFAULT 'Staged' CHECK (status IN ('Staged', 'Validated', 'Approved', 'Applied', 'Rejected', 'RolledBack')),
    approved_by_user_id UUID,
    applied_by_user_id UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 10. Opening Balance Rows table
CREATE TABLE IF NOT EXISTS opening_balance_rows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID NOT NULL REFERENCES opening_balance_batches(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    account_id INT NOT NULL REFERENCES accounts(account_id),
    account_code VARCHAR(50) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'ILS',
    exchange_rate NUMERIC(18, 8) DEFAULT 1.00000000,
    debit_amount NUMERIC(18, 4) DEFAULT 0.0000,
    credit_amount NUMERIC(18, 4) DEFAULT 0.0000,
    cost_center_id INT REFERENCES cost_centers(id),
    notes TEXT,
    validation_status VARCHAR(20) DEFAULT 'Valid' CHECK (validation_status IN ('Valid', 'Error')),
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 11. Account Mappings table
CREATE TABLE IF NOT EXISTS account_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    legal_company_id INT NOT NULL REFERENCES legal_companies(id) ON DELETE CASCADE,
    mapping_key VARCHAR(100) NOT NULL,
    account_id INT NOT NULL REFERENCES accounts(account_id),
    account_code VARCHAR(50) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by_user_id UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ux_account_mappings_tenant_company_key UNIQUE (tenant_id, legal_company_id, mapping_key)
);

-- Indexing for performance
CREATE INDEX IF NOT EXISTS idx_periods_tenant_company_fy ON accounting_periods (tenant_id, legal_company_id, fiscal_year_id);
CREATE INDEX IF NOT EXISTS idx_exchange_rates_lookup ON exchange_rates (tenant_id, legal_company_id, from_currency, to_currency, effective_date DESC);
CREATE INDEX IF NOT EXISTS idx_numbering_seq_lookup ON numbering_sequences (tenant_id, legal_company_id, document_type);
CREATE INDEX IF NOT EXISTS idx_cost_centers_tenant_company ON cost_centers (tenant_id, legal_company_id);
CREATE INDEX IF NOT EXISTS idx_opening_batches_tenant_company ON opening_balance_batches (tenant_id, legal_company_id);
CREATE INDEX IF NOT EXISTS idx_account_mappings_lookup ON account_mappings (tenant_id, legal_company_id, mapping_key);

-- RLS Enforcement
ALTER TABLE accounting_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounting_periods FORCE ROW LEVEL SECURITY;

ALTER TABLE exchange_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE exchange_rates FORCE ROW LEVEL SECURITY;

ALTER TABLE numbering_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE numbering_sequences FORCE ROW LEVEL SECURITY;

ALTER TABLE cost_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE cost_centers FORCE ROW LEVEL SECURITY;

ALTER TABLE tag_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE tag_groups FORCE ROW LEVEL SECURITY;

ALTER TABLE tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE tags FORCE ROW LEVEL SECURITY;

ALTER TABLE accounting_dimensions ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounting_dimensions FORCE ROW LEVEL SECURITY;

ALTER TABLE opening_balance_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE opening_balance_batches FORCE ROW LEVEL SECURITY;

ALTER TABLE opening_balance_rows ENABLE ROW LEVEL SECURITY;
ALTER TABLE opening_balance_rows FORCE ROW LEVEL SECURITY;

ALTER TABLE account_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_mappings FORCE ROW LEVEL SECURITY;

-- RLS Policies
DROP POLICY IF EXISTS tenant_isolation_accounting_periods ON accounting_periods;
CREATE POLICY tenant_isolation_accounting_periods ON accounting_periods
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS tenant_isolation_exchange_rates ON exchange_rates;
CREATE POLICY tenant_isolation_exchange_rates ON exchange_rates
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS tenant_isolation_numbering_sequences ON numbering_sequences;
CREATE POLICY tenant_isolation_numbering_sequences ON numbering_sequences
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS tenant_isolation_cost_centers ON cost_centers;
CREATE POLICY tenant_isolation_cost_centers ON cost_centers
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS tenant_isolation_tag_groups ON tag_groups;
CREATE POLICY tenant_isolation_tag_groups ON tag_groups
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS tenant_isolation_tags ON tags;
CREATE POLICY tenant_isolation_tags ON tags
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS tenant_isolation_accounting_dimensions ON accounting_dimensions;
CREATE POLICY tenant_isolation_accounting_dimensions ON accounting_dimensions
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS tenant_isolation_opening_balance_batches ON opening_balance_batches;
CREATE POLICY tenant_isolation_opening_balance_batches ON opening_balance_batches
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS tenant_isolation_opening_balance_rows ON opening_balance_rows;
CREATE POLICY tenant_isolation_opening_balance_rows ON opening_balance_rows
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS tenant_isolation_account_mappings ON account_mappings;
CREATE POLICY tenant_isolation_account_mappings ON account_mappings
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- Ensure non-recursive tenant_memberships policy
DROP POLICY IF EXISTS tenant_memberships_select ON tenant_memberships;
DROP POLICY IF EXISTS tenant_memberships_insert ON tenant_memberships;
DROP POLICY IF EXISTS tenant_memberships_update ON tenant_memberships;
DROP POLICY IF EXISTS tenant_memberships_delete ON tenant_memberships;

CREATE POLICY tenant_memberships_select ON tenant_memberships FOR SELECT 
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid AND user_id = current_user_id());
CREATE POLICY tenant_memberships_insert ON tenant_memberships FOR INSERT 
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
CREATE POLICY tenant_memberships_update ON tenant_memberships FOR UPDATE 
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid AND user_id = current_user_id());
CREATE POLICY tenant_memberships_delete ON tenant_memberships FOR DELETE 
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- Update autofill trigger for journal_entry_lines to handle surrogate account_id when account_code is omitted
CREATE OR REPLACE FUNCTION fn_autofill_journal_entry_lines()
RETURNS TRIGGER AS $$
DECLARE
  v_parent_count INTEGER;
  v_parent_id INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
  v_acc_count INTEGER;
  v_acc_id INTEGER;
  v_context_tenant TEXT;
BEGIN
  v_context_tenant := NULLIF(current_setting('app.current_tenant_id', true), '');

  -- Look up parent journal entry
  SELECT COUNT(*), MIN(entry_id)
  INTO v_parent_count, v_parent_id
  FROM journal_entries
  WHERE journal_id = NEW.journal_id
    AND (NEW.tenant_id IS NULL OR tenant_id = NEW.tenant_id)
    AND (NEW.legal_company_id IS NULL OR legal_company_id = NEW.legal_company_id)
    AND (v_context_tenant IS NULL OR tenant_id = v_context_tenant::uuid);

  IF v_parent_count = 0 THEN
    RAISE EXCEPTION 'No parent journal_entry found for journal_id %', NEW.journal_id
      USING ERRCODE = 'P0002';
  ELSIF v_parent_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous parent journal_entry (multiple matches) found for journal_id %', NEW.journal_id
      USING ERRCODE = '21000';
  END IF;

  SELECT tenant_id, legal_company_id INTO v_tenant_id, v_lc_id
  FROM journal_entries
  WHERE entry_id = v_parent_id;

  NEW.journal_entry_id := v_parent_id;
  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;

  -- Look up account_id or account_code under derived scopes
  IF NEW.account_id IS NOT NULL AND NEW.account_code IS NULL THEN
    SELECT account_code INTO NEW.account_code
    FROM accounts
    WHERE account_id = NEW.account_id;
  ELSIF NEW.account_id IS NULL THEN
    SELECT COUNT(*), MAX(account_id)
    INTO v_acc_count, v_acc_id
    FROM accounts
    WHERE account_code = NEW.account_code
      AND tenant_id = v_tenant_id
      AND legal_company_id = v_lc_id;

    IF v_acc_count = 0 THEN
      RAISE EXCEPTION 'No account found for account_code % in tenant % and legal company %', NEW.account_code, v_tenant_id, v_lc_id
        USING ERRCODE = 'P0002';
    ELSIF v_acc_count > 1 THEN
      RAISE EXCEPTION 'Ambiguous account (multiple matches) for account_code % in tenant % and legal company %', NEW.account_code, v_tenant_id, v_lc_id
        USING ERRCODE = '21000';
    END IF;

    NEW.account_id := v_acc_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
