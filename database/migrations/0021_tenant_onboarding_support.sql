-- database/migrations/0021_tenant_onboarding_support.sql
-- Hardened database-level support session auditing and financial column-level masking.

-- Ensure consent column exists on tenants
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS support_access_allowed_until TIMESTAMP WITH TIME ZONE;

-- Re-apply non-recursive tenants_select policy to prevent infinite recursion in RLS
DROP POLICY IF EXISTS tenants_select ON tenants;
CREATE POLICY tenants_select ON tenants FOR SELECT USING (id = current_tenant_id() OR EXISTS (SELECT 1 FROM tenant_memberships tm WHERE tm.tenant_id = tenants.id AND tm.user_id = current_user_id() AND tm.status = 'Active'));


-- Create onboarding_requests table
CREATE TABLE IF NOT EXISTS onboarding_requests (
  idempotency_key VARCHAR(255) PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  tenant_code VARCHAR(100) NOT NULL,
  response_body JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- 1. Create support_sessions table
CREATE TABLE IF NOT EXISTS support_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  support_agent_id INTEGER NOT NULL REFERENCES users(id),
  target_tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  support_ticket_id VARCHAR(100) NOT NULL,
  approved_reason TEXT NOT NULL,
  permitted_scopes VARCHAR(50)[] NOT NULL,
  issued_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  revoked_at TIMESTAMP WITH TIME ZONE,
  ip_address VARCHAR(45) NOT NULL,
  user_agent TEXT NOT NULL,
  token_hash VARCHAR(64) NOT NULL
);

-- Enable RLS on support_sessions
ALTER TABLE support_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_sessions FORCE ROW LEVEL SECURITY;

-- Immutability and revocation trigger for support_sessions
CREATE OR REPLACE FUNCTION prevent_support_sessions_modification()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Support sessions are audit-records and cannot be deleted!';
  ELSIF TG_OP = 'UPDATE' THEN
    -- Allow updating ONLY the revoked_at field from NULL to a value
    IF OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL AND
       OLD.id = NEW.id AND
       OLD.support_agent_id = NEW.support_agent_id AND
       OLD.target_tenant_id = NEW.target_tenant_id AND
       OLD.support_ticket_id = NEW.support_ticket_id AND
       OLD.approved_reason = NEW.approved_reason AND
       OLD.permitted_scopes = NEW.permitted_scopes AND
       OLD.issued_at = NEW.issued_at AND
       OLD.expires_at = NEW.expires_at AND
       OLD.ip_address = NEW.ip_address AND
       OLD.user_agent = NEW.user_agent AND
       OLD.token_hash = NEW.token_hash THEN
      RETURN NEW;
    ELSE
      RAISE EXCEPTION 'Support session properties (except revocation) are immutable and cannot be modified!';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_prevent_support_sessions_modification ON support_sessions;
CREATE TRIGGER trigger_prevent_support_sessions_modification
  BEFORE UPDATE OR DELETE ON support_sessions
  FOR EACH ROW EXECUTE FUNCTION prevent_support_sessions_modification();

-- 2. Define custom RLS policies for support_sessions
DROP POLICY IF EXISTS support_sessions_select ON support_sessions;
CREATE POLICY support_sessions_select ON support_sessions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM tenant_memberships
      WHERE user_id = current_user_id() AND (role = 'PlatformOperator' OR role = 'SupportAgent') AND status = 'Active'
    )
  );

DROP POLICY IF EXISTS support_sessions_insert ON support_sessions;
CREATE POLICY support_sessions_insert ON support_sessions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM tenant_memberships
      WHERE user_id = current_user_id() AND (role = 'PlatformOperator' OR role = 'SupportAgent') AND status = 'Active'
    )
  );

DROP POLICY IF EXISTS support_sessions_update ON support_sessions;
CREATE POLICY support_sessions_update ON support_sessions FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM tenant_memberships
      WHERE user_id = current_user_id() AND (role = 'PlatformOperator' OR role = 'SupportAgent') AND status = 'Active'
    )
  );

-- 3. Define platform_support_role
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'platform_support_role') THEN
    CREATE ROLE platform_support_role;
  END IF;
  EXECUTE format('GRANT platform_support_role TO %I', CURRENT_USER);
END $$;

-- Seed system roles table
INSERT INTO roles (role, description) VALUES ('PlatformOperator', 'Platform operations operator') ON CONFLICT DO NOTHING;
INSERT INTO roles (role, description) VALUES ('SupportAgent', 'Customer support agent') ON CONFLICT DO NOTHING;

-- 4. Create Masked Views to hide raw financial values
CREATE OR REPLACE VIEW masked_journal_entry_lines WITH (security_invoker = true) AS
SELECT
  id, journal_id, account_code, 
  0::numeric AS debit, 
  0::numeric AS credit, 
  notes, created_at, updated_at, deleted_at, created_by, updated_by, 
  tenant_id, legal_company_id, journal_entry_id, account_id, 
  0::numeric AS original_credit, 
  0::numeric AS original_debit, 
  exchange_rate, currency_code
FROM journal_entry_lines;

CREATE OR REPLACE VIEW masked_accounts WITH (security_invoker = true) AS
SELECT
  account_code, company_id, name_ar, name_en, parent_code, account_type, nature, currency, 
  0::numeric AS opening_balance, 
  0::numeric AS current_balance, 
  status, notes, created_at, updated_at, deleted_at, created_by, updated_by, 
  tenant_id, legal_company_id, account_id
FROM accounts;

CREATE OR REPLACE VIEW masked_sales_invoices WITH (security_invoker = true) AS
SELECT
  invoice_no, company_id, invoice_date, customer_id, payment_type, payment_status, currency, exchange_rate, 
  0::numeric AS subtotal, 
  0::numeric AS discount, 
  0::numeric AS tax, 
  tax_rate, 
  0::numeric AS grand_total, 
  0::numeric AS paid_amount, 
  0::numeric AS remaining_amount, 
  payment_account, payment_date, linked_receipt_voucher_id, payment_notes, notes, invoice_type, keep_change, 
  0::numeric AS change_amount, 
  table_number, waiter_name, created_by, created_at, updated_at, deleted_at, created_by_user, updated_by_user, 
  tenant_id, legal_company_id, branch_id, fiscal_year_id, invoice_id
FROM sales_invoices;

CREATE OR REPLACE VIEW masked_purchase_invoices WITH (security_invoker = true) AS
SELECT
  invoice_no, company_id, invoice_date, supplier_id, payment_type, payment_status, currency, exchange_rate, 
  0::numeric AS subtotal, 
  0::numeric AS discount, 
  0::numeric AS tax, 
  tax_rate, 
  0::numeric AS grand_total, 
  0::numeric AS paid_amount, 
  0::numeric AS remaining_amount, 
  payment_account, payment_date, linked_payment_voucher_id, payment_notes, notes, created_by, created_at, updated_at, deleted_at, updated_by, 
  tenant_id, legal_company_id, branch_id, fiscal_year_id, invoice_id
FROM purchase_invoices;

CREATE OR REPLACE VIEW masked_salary_payments WITH (security_invoker = true) AS
SELECT
  id, company_id, employee_id, payment_date, 
  0::numeric AS amount, 
  payment_method, paid_from_account, notes, created_by, created_at, updated_at, deleted_at, updated_by, 
  tenant_id, legal_company_id
FROM salary_payments;

CREATE OR REPLACE VIEW masked_fixed_assets WITH (security_invoker = true) AS
SELECT
  id, company_id, code, name_ar, name_en, category, purchase_date, 
  0::numeric AS purchase_cost, 
  currency, useful_life_months, depreciation_method, depreciation_rate, 
  0::numeric AS accumulated_depreciation, 
  0::numeric AS net_book_value, 
  asset_account, accum_deprec_account, deprec_expense_account, status, notes, created_at, updated_at, deleted_at, created_by, updated_by, 
  tenant_id, legal_company_id
FROM fixed_assets;

CREATE OR REPLACE VIEW masked_inventory_movements WITH (security_invoker = true) AS
SELECT
  id, company_id, product_id, movement_type, ref_no, movement_date, quantity, 
  0::numeric AS cost_price, 
  0::numeric AS sales_price, 
  notes, batch_no, expiry_date, created_by, created_at, updated_at, deleted_at, updated_by, warehouse_id, 
  tenant_id, legal_company_id, branch_id
FROM inventory_movements;

CREATE OR REPLACE VIEW masked_cashbox_transactions WITH (security_invoker = true) AS
SELECT
  id, company_id, ref_no, transaction_date, account_code, party_type, party_id, 
  0::numeric AS amount, 
  transaction_type, source_type, source_id, invoice_no, notes, currency, exchange_rate, created_by, created_at, updated_at, deleted_at, updated_by, 
  tenant_id, legal_company_id, branch_id
FROM cashbox_transactions;

CREATE OR REPLACE VIEW masked_expenses WITH (security_invoker = true) AS
SELECT
  id, company_id, voucher_no, expense_date, account_code, 
  0::numeric AS amount, 
  notes, paid_from, created_by, created_at, updated_at, deleted_at, updated_by, 
  tenant_id, legal_company_id, branch_id
FROM expenses;

-- 5. Revoke SELECT on raw tables and grant SELECT on views to platform_support_role
REVOKE SELECT ON TABLE journal_entry_lines FROM platform_support_role;
REVOKE SELECT ON TABLE accounts FROM platform_support_role;
REVOKE SELECT ON TABLE sales_invoices FROM platform_support_role;
REVOKE SELECT ON TABLE purchase_invoices FROM platform_support_role;
REVOKE SELECT ON TABLE salary_payments FROM platform_support_role;
REVOKE SELECT ON TABLE fixed_assets FROM platform_support_role;
REVOKE SELECT ON TABLE inventory_movements FROM platform_support_role;
REVOKE SELECT ON TABLE cashbox_transactions FROM platform_support_role;
REVOKE SELECT ON TABLE expenses FROM platform_support_role;

GRANT SELECT ON TABLE masked_journal_entry_lines TO platform_support_role;
GRANT SELECT ON TABLE masked_accounts TO platform_support_role;
GRANT SELECT ON TABLE masked_sales_invoices TO platform_support_role;
GRANT SELECT ON TABLE masked_purchase_invoices TO platform_support_role;
GRANT SELECT ON TABLE masked_salary_payments TO platform_support_role;
GRANT SELECT ON TABLE masked_fixed_assets TO platform_support_role;
GRANT SELECT ON TABLE masked_inventory_movements TO platform_support_role;
GRANT SELECT ON TABLE masked_cashbox_transactions TO platform_support_role;
GRANT SELECT ON TABLE masked_expenses TO platform_support_role;

-- 6. Update is_active_tenant_member helper function to allow support impersonation SELECT bypass
CREATE OR REPLACE FUNCTION is_active_tenant_member(p_tenant_id UUID) RETURNS BOOLEAN AS $$
DECLARE
  v_status VARCHAR(50);
  v_user_id INTEGER;
  v_is_support VARCHAR(10);
  v_op_status VARCHAR(50);
BEGIN
  v_user_id := current_user_id();
  IF v_user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Support Impersonation Check: Allows SELECT for current_tenant_id ONLY
  v_is_support := NULLIF(current_setting('app.is_support_impersonating', true), '');
  IF v_is_support = 'true' THEN
    IF p_tenant_id = current_tenant_id() THEN
      SELECT status INTO v_op_status
      FROM tenant_memberships
      WHERE user_id = v_user_id AND (role = 'PlatformOperator' OR role = 'SupportAgent') AND status = 'Active'
      LIMIT 1;

      IF v_op_status = 'Active' THEN
        RETURN TRUE;
      END IF;
    ELSE
      RETURN FALSE;
    END IF;
  END IF;

  SELECT tm.status INTO v_status
  FROM tenant_memberships tm
  JOIN tenants t ON t.id = tm.tenant_id
  WHERE tm.tenant_id = p_tenant_id AND tm.user_id = v_user_id AND t.status = 'Active';

  RETURN (v_status = 'Active');
EXCEPTION WHEN OTHERS THEN
  RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

-- 7. Recreate RLS write policies to explicitly forbid write operations during support impersonation
DO $$
DECLARE
  r RECORD;
  sql_cmd TEXT;
BEGIN
  -- Re-create policies for BASE TABLES containing both tenant_id and legal_company_id
  FOR r IN
    SELECT t.table_name
    FROM information_schema.tables t
    JOIN information_schema.columns c1 ON c1.table_name = t.table_name AND c1.table_schema = t.table_schema
    WHERE t.table_schema = 'public'
      AND t.table_type = 'BASE TABLE'
      AND c1.column_name = 'tenant_id'
      AND t.table_name NOT IN ('tenants', 'legal_companies', 'tenant_roles', 'tenant_memberships', 'support_sessions')
      AND EXISTS (
        SELECT 1
        FROM information_schema.columns c2
        WHERE c2.table_schema = 'public'
          AND c2.table_name = t.table_name
          AND c2.column_name = 'legal_company_id'
      )
  LOOP
    -- Recreate INSERT policy
    EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.table_name || '_insert') || ' ON ' || quote_ident(r.table_name);
    sql_cmd := 'CREATE POLICY ' || quote_ident(r.table_name || '_insert') || ' ON ' || quote_ident(r.table_name) ||
               ' FOR INSERT WITH CHECK (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting(''app.is_support_impersonating'', true), ''false'') <> ''true'')';
    EXECUTE sql_cmd;

    -- Recreate UPDATE policy
    EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.table_name || '_update') || ' ON ' || quote_ident(r.table_name);
    sql_cmd := 'CREATE POLICY ' || quote_ident(r.table_name || '_update') || ' ON ' || quote_ident(r.table_name) ||
               ' FOR UPDATE USING (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting(''app.is_support_impersonating'', true), ''false'') <> ''true'')' ||
               ' WITH CHECK (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting(''app.is_support_impersonating'', true), ''false'') <> ''true'')';
    EXECUTE sql_cmd;

    -- Recreate DELETE policy
    EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.table_name || '_delete') || ' ON ' || quote_ident(r.table_name);
    sql_cmd := 'CREATE POLICY ' || quote_ident(r.table_name || '_delete') || ' ON ' || quote_ident(r.table_name) ||
               ' FOR DELETE USING (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting(''app.is_support_impersonating'', true), ''false'') <> ''true'')';
    EXECUTE sql_cmd;
  END LOOP;

  -- Re-create policies for BASE TABLES containing tenant_id but NOT legal_company_id
  FOR r IN
    SELECT table_name
    FROM (VALUES ('legal_companies'), ('tenant_roles'), ('tenant_memberships')) AS t(table_name)
  LOOP
    -- Recreate INSERT policy
    EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.table_name || '_insert') || ' ON ' || quote_ident(r.table_name);
    sql_cmd := 'CREATE POLICY ' || quote_ident(r.table_name || '_insert') || ' ON ' || quote_ident(r.table_name) ||
               ' FOR INSERT WITH CHECK (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting(''app.is_support_impersonating'', true), ''false'') <> ''true'')';
    EXECUTE sql_cmd;

    -- Recreate UPDATE policy
    EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.table_name || '_update') || ' ON ' || quote_ident(r.table_name);
    sql_cmd := 'CREATE POLICY ' || quote_ident(r.table_name || '_update') || ' ON ' || quote_ident(r.table_name) ||
               ' FOR UPDATE USING (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting(''app.is_support_impersonating'', true), ''false'') <> ''true'')' ||
               ' WITH CHECK (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting(''app.is_support_impersonating'', true), ''false'') <> ''true'')';
    EXECUTE sql_cmd;

    -- Recreate DELETE policy
    EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.table_name || '_delete') || ' ON ' || quote_ident(r.table_name);
    sql_cmd := 'CREATE POLICY ' || quote_ident(r.table_name || '_delete') || ' ON ' || quote_ident(r.table_name) ||
               ' FOR DELETE USING (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id) AND COALESCE(current_setting(''app.is_support_impersonating'', true), ''false'') <> ''true'')';
    EXECUTE sql_cmd;
  END LOOP;
END $$;
