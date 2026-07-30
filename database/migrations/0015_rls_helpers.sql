-- database/migrations/0015_rls_helpers.sql
-- Create PostgreSQL helper functions to extract session variables and validate tenant/company contexts.

-- 1. Helper function to retrieve current user_id
CREATE OR REPLACE FUNCTION current_user_id() RETURNS INTEGER AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_user_id', true), '')::INTEGER;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- 2. Helper function to retrieve current tenant_id
CREATE OR REPLACE FUNCTION current_tenant_id() RETURNS UUID AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_tenant_id', true), '')::UUID;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- 3. Helper function to retrieve current company_id
CREATE OR REPLACE FUNCTION current_company_id() RETURNS INTEGER AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_company_id', true), '')::INTEGER;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- 4. Helper function to retrieve current branch_id
CREATE OR REPLACE FUNCTION current_branch_id() RETURNS INTEGER AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_branch_id', true), '')::INTEGER;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- 5. Helper function to retrieve current warehouse_id
CREATE OR REPLACE FUNCTION current_warehouse_id() RETURNS INTEGER AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_warehouse_id', true), '')::INTEGER;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- 6. Helper function to retrieve current fiscal_year_id
CREATE OR REPLACE FUNCTION current_fiscal_year_id() RETURNS INTEGER AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_fiscal_year_id', true), '')::INTEGER;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- 7. Helper function to check active tenant membership
CREATE OR REPLACE FUNCTION is_active_tenant_member(p_tenant_id UUID) RETURNS BOOLEAN AS $$
DECLARE
  v_status VARCHAR(50);
  v_user_id INTEGER;
BEGIN
  v_user_id := current_user_id();
  IF v_user_id IS NULL THEN
    RETURN FALSE;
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

-- 8. Helper function to set transaction session context
CREATE OR REPLACE FUNCTION set_app_context(
  p_user_id INTEGER,
  p_tenant_id UUID,
  p_company_id INTEGER DEFAULT NULL
) RETURNS VOID AS $$
BEGIN
  PERFORM set_config('app.current_user_id', COALESCE(p_user_id::text, ''), true);
  PERFORM set_config('app.current_tenant_id', COALESCE(p_tenant_id::text, ''), true);
  PERFORM set_config('app.current_company_id', COALESCE(p_company_id::text, ''), true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;
