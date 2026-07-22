-- database/migrations/0022_accounting_foundation.sql
-- Phase 7 Accounting Foundation Migration: Chart of Accounts, Fiscal Control, Currency, and Dimensions.

-- 1. Safely Extend accounts Table
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS parent_account_id INTEGER;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS is_header BOOLEAN DEFAULT false;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS is_contra BOOLEAN DEFAULT false;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS is_system_reserved BOOLEAN DEFAULT false;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS display_order INTEGER DEFAULT 0;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS deactivated_by VARCHAR(100);

-- Prevent self-parenting constraint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_accounts_prevent_self_parent'
  ) THEN
    ALTER TABLE accounts ADD CONSTRAINT chk_accounts_prevent_self_parent CHECK (parent_account_id IS NULL OR parent_account_id <> account_id);
  END IF;
END $$;

-- Backfill parent_account_id from parent_code where applicable
UPDATE accounts child
SET parent_account_id = parent.account_id
FROM accounts parent
WHERE child.tenant_id = parent.tenant_id
  AND child.legal_company_id = parent.legal_company_id
  AND child.parent_code = parent.account_code
  AND child.parent_account_id IS NULL;

-- Create composite unique constraint on accounts to support parent FK
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_accounts_tenant_company_account_id'
  ) THEN
    ALTER TABLE accounts ADD CONSTRAINT uq_accounts_tenant_company_account_id UNIQUE (tenant_id, legal_company_id, account_id);
  END IF;
END $$;

-- Add parent account foreign key
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_accounts_parent_composite'
  ) THEN
    ALTER TABLE accounts ADD CONSTRAINT fk_accounts_parent_composite
      FOREIGN KEY (tenant_id, legal_company_id, parent_account_id)
      REFERENCES accounts (tenant_id, legal_company_id, account_id)
      ON DELETE RESTRICT NOT VALID;
  END IF;
END $$;

-- 2. Create account_code_history Table
CREATE TABLE IF NOT EXISTS account_code_history (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id),
  account_id INTEGER NOT NULL,
  previous_code VARCHAR(100) NOT NULL,
  new_code VARCHAR(100) NOT NULL,
  changed_by VARCHAR(100) NOT NULL,
  changed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  reason TEXT
);

ALTER TABLE account_code_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_code_history FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS account_code_history_select ON account_code_history;
CREATE POLICY account_code_history_select ON account_code_history FOR SELECT
  USING (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id));

DROP POLICY IF EXISTS account_code_history_insert ON account_code_history;
CREATE POLICY account_code_history_insert ON account_code_history FOR INSERT
  WITH CHECK (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting('app.is_support_impersonating', true), 'false') <> 'true');

-- 3. Safely Extend fiscal_years Table
ALTER TABLE fiscal_years ADD COLUMN IF NOT EXISTS is_closed BOOLEAN DEFAULT false;
ALTER TABLE fiscal_years ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE fiscal_years ADD COLUMN IF NOT EXISTS closed_by VARCHAR(100);

-- 4. Create fiscal_periods Table
CREATE TABLE IF NOT EXISTS fiscal_periods (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id),
  fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id),
  period_number INTEGER NOT NULL,
  period_name VARCHAR(100) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status VARCHAR(20) DEFAULT 'Open',
  closed_at TIMESTAMP WITH TIME ZONE,
  closed_by VARCHAR(100),
  reopened_at TIMESTAMP WITH TIME ZONE,
  reopened_by VARCHAR(100),
  close_reason TEXT,
  reopen_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_fiscal_period_status CHECK (status IN ('Open', 'SoftLocked', 'Closed')),
  CONSTRAINT chk_fiscal_period_dates CHECK (end_date >= start_date),
  CONSTRAINT uq_fiscal_period_num UNIQUE (tenant_id, legal_company_id, fiscal_year_id, period_number)
);

ALTER TABLE fiscal_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE fiscal_periods FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS fiscal_periods_select ON fiscal_periods;
CREATE POLICY fiscal_periods_select ON fiscal_periods FOR SELECT
  USING (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id));

DROP POLICY IF EXISTS fiscal_periods_insert ON fiscal_periods;
CREATE POLICY fiscal_periods_insert ON fiscal_periods FOR INSERT
  WITH CHECK (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting('app.is_support_impersonating', true), 'false') <> 'true');

DROP POLICY IF EXISTS fiscal_periods_update ON fiscal_periods;
CREATE POLICY fiscal_periods_update ON fiscal_periods FOR UPDATE
  USING (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting('app.is_support_impersonating', true), 'false') <> 'true');

-- 5. Create exchange_rates Table
CREATE TABLE IF NOT EXISTS exchange_rates (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id),
  base_currency VARCHAR(3) NOT NULL,
  target_currency VARCHAR(3) NOT NULL,
  rate_base_per_target NUMERIC(18,6) NOT NULL,
  effective_date DATE NOT NULL,
  source_type VARCHAR(50) DEFAULT 'Manual',
  is_approved BOOLEAN DEFAULT true,
  approved_by VARCHAR(100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_exchange_rate_positive CHECK (rate_base_per_target > 0),
  CONSTRAINT uq_exchange_rate_lookup UNIQUE (tenant_id, legal_company_id, base_currency, target_currency, effective_date)
);

ALTER TABLE exchange_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE exchange_rates FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS exchange_rates_select ON exchange_rates;
CREATE POLICY exchange_rates_select ON exchange_rates FOR SELECT
  USING (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id));

DROP POLICY IF EXISTS exchange_rates_insert ON exchange_rates;
CREATE POLICY exchange_rates_insert ON exchange_rates FOR INSERT
  WITH CHECK (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting('app.is_support_impersonating', true), 'false') <> 'true');

DROP POLICY IF EXISTS exchange_rates_update ON exchange_rates;
CREATE POLICY exchange_rates_update ON exchange_rates FOR UPDATE
  USING (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting('app.is_support_impersonating', true), 'false') <> 'true');

-- 6. Create cost_centers Table
CREATE TABLE IF NOT EXISTS cost_centers (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id),
  branch_id INTEGER REFERENCES branches(id),
  department_id INTEGER REFERENCES departments(id),
  code VARCHAR(50) NOT NULL,
  name_ar VARCHAR(200) NOT NULL,
  name_en VARCHAR(200) NOT NULL,
  parent_id INTEGER REFERENCES cost_centers(id),
  status VARCHAR(20) DEFAULT 'Active',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_cost_center_code UNIQUE (tenant_id, legal_company_id, code)
);

ALTER TABLE cost_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE cost_centers FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cost_centers_select ON cost_centers;
CREATE POLICY cost_centers_select ON cost_centers FOR SELECT
  USING (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id));

DROP POLICY IF EXISTS cost_centers_insert ON cost_centers;
CREATE POLICY cost_centers_insert ON cost_centers FOR INSERT
  WITH CHECK (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting('app.is_support_impersonating', true), 'false') <> 'true');

DROP POLICY IF EXISTS cost_centers_update ON cost_centers;
CREATE POLICY cost_centers_update ON cost_centers FOR UPDATE
  USING (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting('app.is_support_impersonating', true), 'false') <> 'true');

-- 7. Create account_dimension_rules Table
CREATE TABLE IF NOT EXISTS account_dimension_rules (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id),
  account_id INTEGER NOT NULL,
  dimension_type VARCHAR(50) NOT NULL, -- 'Branch', 'Department', 'CostCenter'
  is_required BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_account_dim_rule UNIQUE (tenant_id, legal_company_id, account_id, dimension_type)
);

ALTER TABLE account_dimension_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_dimension_rules FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS account_dimension_rules_select ON account_dimension_rules;
CREATE POLICY account_dimension_rules_select ON account_dimension_rules FOR SELECT
  USING (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id));

DROP POLICY IF EXISTS account_dimension_rules_insert ON account_dimension_rules;
CREATE POLICY account_dimension_rules_insert ON account_dimension_rules FOR INSERT
  WITH CHECK (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting('app.is_support_impersonating', true), 'false') <> 'true');

-- 8. Composite Foreign Key on journal_entry_lines -> accounts
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_jel_account_composite'
  ) THEN
    ALTER TABLE journal_entry_lines ADD CONSTRAINT fk_jel_account_composite
      FOREIGN KEY (tenant_id, legal_company_id, account_id)
      REFERENCES accounts (tenant_id, legal_company_id, account_id)
      ON DELETE RESTRICT NOT VALID;
  END IF;
END $$;

-- 9. Explicitly update accounts RLS write policies and masked_accounts view to block support impersonation writes and include Phase 7 fields
-- REVOKE raw access to accounts and all raw financial tables from platform_support_role and PUBLIC
REVOKE ALL ON accounts FROM platform_support_role, PUBLIC;
REVOKE ALL ON exchange_rates FROM platform_support_role, PUBLIC;
REVOKE ALL ON fiscal_years FROM platform_support_role, PUBLIC;
REVOKE ALL ON fiscal_periods FROM platform_support_role, PUBLIC;
REVOKE ALL ON cost_centers FROM platform_support_role, PUBLIC;
REVOKE ALL ON account_dimension_rules FROM platform_support_role, PUBLIC;
REVOKE ALL ON account_code_history FROM platform_support_role, PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON accounts, exchange_rates, fiscal_years, fiscal_periods, cost_centers, account_dimension_rules TO authenticated, app_runtime_role;
GRANT SELECT ON account_code_history TO authenticated, app_runtime_role;

ALTER DEFAULT PRIVILEGES REVOKE ALL ON TABLES FROM platform_support_role;
-- Helper function to check if active owner consent support session exists for tenant
CREATE OR REPLACE FUNCTION is_active_support_session(p_tenant_id UUID) RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.support_sessions s
    WHERE s.target_tenant_id = p_tenant_id
      AND s.expires_at > CURRENT_TIMESTAMP
      AND s.revoked_at IS NULL
  );
EXCEPTION WHEN OTHERS THEN
  RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public;

REVOKE EXECUTE ON FUNCTION is_active_support_session(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION is_active_support_session(UUID) TO authenticated, app_runtime_role, platform_support_role, accounting_support_projection_owner;

-- Create dedicated non-superuser, non-BYPASSRLS projection owner role for privacy-safe support views
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'accounting_support_projection_owner') THEN
    CREATE ROLE accounting_support_projection_owner NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT;
  END IF;
  EXECUTE format('GRANT accounting_support_projection_owner TO %I', CURRENT_USER);
END $$;

GRANT SELECT ON accounts TO accounting_support_projection_owner;

DROP VIEW IF EXISTS masked_accounts CASCADE;
CREATE VIEW masked_accounts WITH (security_barrier = true) AS
SELECT
  account_code, company_id, name_ar, name_en, parent_code, parent_account_id, account_type, nature, currency,
  0::numeric AS opening_balance,
  0::numeric AS current_balance,
  status, is_header, is_contra, is_system_reserved, notes, created_at, updated_at, deleted_at, created_by, updated_by,
  tenant_id, legal_company_id, account_id
FROM accounts
WHERE tenant_id = current_tenant_id()
  AND (legal_company_id = current_company_id() OR current_company_id() IS NULL)
  AND COALESCE(current_setting('app.is_support_impersonating', true), 'false') = 'true'
  AND is_active_support_session(tenant_id);

ALTER VIEW masked_accounts OWNER TO accounting_support_projection_owner;
REVOKE ALL ON masked_accounts FROM PUBLIC;
GRANT SELECT ON masked_accounts TO platform_support_role;

-- SECURITY DEFINER function for controlled support account projection (Internal RPC wrapper only)
CREATE OR REPLACE FUNCTION get_masked_accounts()
RETURNS TABLE (
  account_code VARCHAR,
  company_id INT,
  name_ar VARCHAR,
  name_en VARCHAR,
  parent_code VARCHAR,
  account_type VARCHAR,
  nature VARCHAR,
  currency VARCHAR,
  opening_balance NUMERIC,
  current_balance NUMERIC,
  status VARCHAR,
  notes TEXT,
  created_at TIMESTAMP,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP,
  created_by VARCHAR,
  updated_by VARCHAR,
  tenant_id UUID,
  legal_company_id INT,
  account_id INT,
  parent_account_id INT,
  is_header BOOLEAN,
  is_contra BOOLEAN,
  is_system_reserved BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF COALESCE(current_setting('app.is_support_impersonating', true), 'false') <> 'true' THEN
    RAISE EXCEPTION 'UNAUTHORIZED_SUPPORT_ACCESS: Support impersonation session is not active.' USING ERRCODE = '42501';
  END IF;

  IF NOT is_active_support_session(current_tenant_id()) THEN
    RAISE EXCEPTION 'EXPIRED_SUPPORT_SESSION: Active owner consent support session required.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    a.account_code, a.company_id, a.name_ar, a.name_en, a.parent_code, a.account_type, a.nature, a.currency,
    0::numeric AS opening_balance,
    0::numeric AS current_balance,
    a.status, a.notes, a.created_at, a.updated_at, a.deleted_at, a.created_by, a.updated_by,
    a.tenant_id, a.legal_company_id, a.account_id, a.parent_account_id, a.is_header, a.is_contra, a.is_system_reserved
  FROM public.accounts a
  WHERE a.tenant_id = current_tenant_id()
    AND (a.legal_company_id = current_company_id() OR current_company_id() IS NULL);
END;
$$;

ALTER FUNCTION get_masked_accounts() OWNER TO accounting_support_projection_owner;
REVOKE EXECUTE ON FUNCTION get_masked_accounts() FROM PUBLIC, platform_support_role;

-- Date overlap trigger for fiscal_periods
CREATE OR REPLACE FUNCTION check_fiscal_period_date_overlap() RETURNS TRIGGER AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.fiscal_periods
    WHERE tenant_id = NEW.tenant_id
      AND legal_company_id = NEW.legal_company_id
      AND id <> COALESCE(NEW.id, -1)
      AND daterange(start_date, end_date, '[]') && daterange(NEW.start_date, NEW.end_date, '[]')
  ) THEN
    RAISE EXCEPTION 'FISCAL_PERIOD_OVERLAP: Fiscal period date range [%, %] overlaps with an existing period for tenant % company %',
      NEW.start_date, NEW.end_date, NEW.tenant_id, NEW.legal_company_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = pg_catalog, public;

DROP TRIGGER IF EXISTS trg_check_fiscal_period_overlap ON fiscal_periods;
CREATE TRIGGER trg_check_fiscal_period_overlap
  BEFORE INSERT OR UPDATE ON fiscal_periods
  FOR EACH ROW EXECUTE FUNCTION check_fiscal_period_date_overlap();

-- Account code history immutability trigger
CREATE OR REPLACE FUNCTION prevent_account_code_history_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'ACCOUNT_CODE_HISTORY_IMMUTABLE: account_code_history records are immutable and cannot be updated or deleted.';
END;
$$ LANGUAGE plpgsql SET search_path = pg_catalog, public;

DROP TRIGGER IF EXISTS trg_prevent_account_code_history_mutation ON account_code_history;
CREATE TRIGGER trg_prevent_account_code_history_mutation
  BEFORE UPDATE OR DELETE ON account_code_history
  FOR EACH ROW EXECUTE FUNCTION prevent_account_code_history_mutation();

REVOKE UPDATE, DELETE ON account_code_history FROM PUBLIC, platform_support_role;

-- 10. Update is_active_tenant_member helper function to handle support impersonation without requiring user_id
CREATE OR REPLACE FUNCTION is_active_tenant_member(p_tenant_id UUID) RETURNS BOOLEAN AS $$
DECLARE
  v_status VARCHAR(50);
  v_user_id INTEGER;
  v_is_support VARCHAR(10);
BEGIN
  -- 1. Support Impersonation Check: Allows SELECT for current_tenant_id ONLY
  v_is_support := NULLIF(current_setting('app.is_support_impersonating', true), '');
  IF v_is_support = 'true' THEN
    IF p_tenant_id = current_tenant_id() THEN
      RETURN TRUE;
    ELSE
      RETURN FALSE;
    END IF;
  END IF;

  v_user_id := current_user_id();
  IF v_user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT tm.status INTO v_status
  FROM public.tenant_memberships tm
  JOIN public.tenants t ON t.id = tm.tenant_id
  WHERE tm.tenant_id = p_tenant_id AND tm.user_id = v_user_id AND t.status = 'Active';

  RETURN (v_status = 'Active');
EXCEPTION WHEN OTHERS THEN
  RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public;

-- 11. Explicitly update accounts RLS write policies to block support impersonation writes
DROP POLICY IF EXISTS accounts_update ON accounts;
CREATE POLICY accounts_update ON accounts FOR UPDATE
  USING (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting('app.is_support_impersonating', true), 'false') <> 'true')
  WITH CHECK (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting('app.is_support_impersonating', true), 'false') <> 'true');

DROP POLICY IF EXISTS accounts_delete ON accounts;
CREATE POLICY accounts_delete ON accounts FOR DELETE
  USING (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting('app.is_support_impersonating', true), 'false') <> 'true');

-- 12. Revoke CREATE on schema public from PUBLIC, support, runtime, and projection roles
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM platform_support_role;
REVOKE CREATE ON SCHEMA public FROM app_runtime_role;
REVOKE CREATE ON SCHEMA public FROM accounting_support_projection_owner;
