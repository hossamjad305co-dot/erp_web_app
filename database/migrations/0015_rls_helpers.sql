-- database/migrations/0015_rls_helpers.sql
-- Create PostgreSQL helper functions to extract session variables and validate tenant/company contexts.

-- 1. Helper function to check if RLS is bypassed (e.g. for migrations or platform operations)
CREATE OR REPLACE FUNCTION is_rls_bypassed() RETURNS BOOLEAN AS $$
BEGIN
  RETURN COALESCE(current_setting('app.bypass_rls', true) = 'true', false);
END;
$$ LANGUAGE plpgsql STABLE;

-- 2. Helper function to retrieve current user_id
CREATE OR REPLACE FUNCTION current_user_id() RETURNS INTEGER AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_user_id', true), '')::INTEGER;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- 3. Helper function to retrieve current tenant_id
CREATE OR REPLACE FUNCTION current_tenant_id() RETURNS UUID AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_tenant_id', true), '')::UUID;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- 4. Helper function to retrieve current company_id
CREATE OR REPLACE FUNCTION current_company_id() RETURNS INTEGER AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_company_id', true), '')::INTEGER;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- 5. Helper function to retrieve current branch_id
CREATE OR REPLACE FUNCTION current_branch_id() RETURNS INTEGER AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_branch_id', true), '')::INTEGER;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- 6. Helper function to retrieve current warehouse_id
CREATE OR REPLACE FUNCTION current_warehouse_id() RETURNS INTEGER AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_warehouse_id', true), '')::INTEGER;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- 7. Helper function to retrieve current fiscal_year_id
CREATE OR REPLACE FUNCTION current_fiscal_year_id() RETURNS INTEGER AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_fiscal_year_id', true), '')::INTEGER;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION is_active_tenant_member(p_tenant_id UUID) RETURNS BOOLEAN AS $$
DECLARE
  v_status VARCHAR(50);
  v_user_id INTEGER;
  v_old_bypass TEXT;
BEGIN
  v_user_id := current_user_id();
  IF v_user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Temporarily set app.bypass_rls = 'true' to query tenant_memberships without recursion
  BEGIN
    v_old_bypass := current_setting('app.bypass_rls', true);
  EXCEPTION WHEN OTHERS THEN
    v_old_bypass := '';
  END;

  PERFORM set_config('app.bypass_rls', 'true', true);

  SELECT status INTO v_status
  FROM tenant_memberships
  WHERE tenant_id = p_tenant_id AND user_id = v_user_id;

  PERFORM set_config('app.bypass_rls', COALESCE(v_old_bypass, ''), true);

  RETURN (v_status = 'Active');
EXCEPTION WHEN OTHERS THEN
  -- Make sure we try to restore state even on error
  BEGIN
    PERFORM set_config('app.bypass_rls', COALESCE(v_old_bypass, ''), true);
  EXCEPTION WHEN OTHERS THEN
    -- ignore
  END;
  RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp;
