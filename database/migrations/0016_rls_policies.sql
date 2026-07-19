-- database/migrations/0016_rls_policies.sql
-- Enable Row Level Security and define policies on all platform, core, and transactional tables.

DO $$
DECLARE
  r RECORD;
  sql_cmd TEXT;
BEGIN
  -- 1. Enable RLS and define policies for all tables containing both tenant_id and legal_company_id
  FOR r IN 
    SELECT c1.table_name 
    FROM information_schema.columns c1 
    WHERE c1.table_schema = 'public' 
      AND c1.column_name = 'tenant_id'
      AND c1.table_name NOT IN ('tenants', 'legal_companies', 'tenant_roles', 'tenant_memberships')
      AND EXISTS (
        SELECT 1 
        FROM information_schema.columns c2 
        WHERE c2.table_schema = 'public' 
          AND c2.table_name = c1.table_name 
          AND c2.column_name = 'legal_company_id'
      )
  LOOP
    -- Enable & Force RLS
    EXECUTE 'ALTER TABLE ' || quote_ident(r.table_name) || ' ENABLE ROW LEVEL SECURITY';
    EXECUTE 'ALTER TABLE ' || quote_ident(r.table_name) || ' FORCE ROW LEVEL SECURITY';
    
    -- Drop existing policies
    EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.table_name || '_select') || ' ON ' || quote_ident(r.table_name);
    EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.table_name || '_insert') || ' ON ' || quote_ident(r.table_name);
    EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.table_name || '_update') || ' ON ' || quote_ident(r.table_name);
    EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.table_name || '_delete') || ' ON ' || quote_ident(r.table_name);
    
    -- SELECT policy
    sql_cmd := 'CREATE POLICY ' || quote_ident(r.table_name || '_select') || ' ON ' || quote_ident(r.table_name) || 
               ' FOR SELECT USING (is_rls_bypassed() OR (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id)))';
    EXECUTE sql_cmd;
    
    -- INSERT policy
    sql_cmd := 'CREATE POLICY ' || quote_ident(r.table_name || '_insert') || ' ON ' || quote_ident(r.table_name) || 
               ' FOR INSERT WITH CHECK (is_rls_bypassed() OR (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id)))';
    EXECUTE sql_cmd;
    
    -- UPDATE policy
    sql_cmd := 'CREATE POLICY ' || quote_ident(r.table_name || '_update') || ' ON ' || quote_ident(r.table_name) || 
               ' FOR UPDATE USING (is_rls_bypassed() OR (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id)))' ||
               ' WITH CHECK (is_rls_bypassed() OR (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id)))';
    EXECUTE sql_cmd;
    
    -- DELETE policy
    sql_cmd := 'CREATE POLICY ' || quote_ident(r.table_name || '_delete') || ' ON ' || quote_ident(r.table_name) || 
               ' FOR DELETE USING (is_rls_bypassed() OR (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id)))';
    EXECUTE sql_cmd;
  END LOOP;

  -- 2. Enable RLS and define policies for tables containing tenant_id but NOT legal_company_id
  FOR r IN 
    SELECT table_name 
    FROM (VALUES ('legal_companies'), ('tenant_roles'), ('tenant_memberships')) AS t(table_name)
  LOOP
    -- Enable & Force RLS
    EXECUTE 'ALTER TABLE ' || quote_ident(r.table_name) || ' ENABLE ROW LEVEL SECURITY';
    EXECUTE 'ALTER TABLE ' || quote_ident(r.table_name) || ' FORCE ROW LEVEL SECURITY';
    
    -- Drop existing policies
    EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.table_name || '_select') || ' ON ' || quote_ident(r.table_name);
    EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.table_name || '_insert') || ' ON ' || quote_ident(r.table_name);
    EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.table_name || '_update') || ' ON ' || quote_ident(r.table_name);
    EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.table_name || '_delete') || ' ON ' || quote_ident(r.table_name);
    
    -- SELECT policy
    sql_cmd := 'CREATE POLICY ' || quote_ident(r.table_name || '_select') || ' ON ' || quote_ident(r.table_name) || 
               ' FOR SELECT USING (is_rls_bypassed() OR (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id)))';
    EXECUTE sql_cmd;
    
    -- INSERT policy
    sql_cmd := 'CREATE POLICY ' || quote_ident(r.table_name || '_insert') || ' ON ' || quote_ident(r.table_name) || 
               ' FOR INSERT WITH CHECK (is_rls_bypassed() OR (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id)))';
    EXECUTE sql_cmd;
    
    -- UPDATE policy
    sql_cmd := 'CREATE POLICY ' || quote_ident(r.table_name || '_update') || ' ON ' || quote_ident(r.table_name) || 
               ' FOR UPDATE USING (is_rls_bypassed() OR (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id)))' ||
               ' WITH CHECK (is_rls_bypassed() OR (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id)))';
    EXECUTE sql_cmd;
    
    -- DELETE policy
    sql_cmd := 'CREATE POLICY ' || quote_ident(r.table_name || '_delete') || ' ON ' || quote_ident(r.table_name) || 
               ' FOR DELETE USING (is_rls_bypassed() OR (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id)))';
    EXECUTE sql_cmd;
  END LOOP;
END;
$$;

-- 3. Enable RLS and define policies for tenant_role_permissions (parent-derived)
ALTER TABLE tenant_role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_role_permissions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_role_permissions_select ON tenant_role_permissions;
DROP POLICY IF EXISTS tenant_role_permissions_insert ON tenant_role_permissions;
DROP POLICY IF EXISTS tenant_role_permissions_update ON tenant_role_permissions;
DROP POLICY IF EXISTS tenant_role_permissions_delete ON tenant_role_permissions;

CREATE POLICY tenant_role_permissions_select ON tenant_role_permissions FOR SELECT 
  USING (is_rls_bypassed() OR EXISTS (SELECT 1 FROM tenant_roles tr WHERE tr.id = tenant_role_id AND tr.tenant_id = current_tenant_id() AND is_active_tenant_member(tr.tenant_id)));

CREATE POLICY tenant_role_permissions_insert ON tenant_role_permissions FOR INSERT 
  WITH CHECK (is_rls_bypassed() OR EXISTS (SELECT 1 FROM tenant_roles tr WHERE tr.id = tenant_role_id AND tr.tenant_id = current_tenant_id() AND is_active_tenant_member(tr.tenant_id)));

CREATE POLICY tenant_role_permissions_update ON tenant_role_permissions FOR UPDATE 
  USING (is_rls_bypassed() OR EXISTS (SELECT 1 FROM tenant_roles tr WHERE tr.id = tenant_role_id AND tr.tenant_id = current_tenant_id() AND is_active_tenant_member(tr.tenant_id)))
  WITH CHECK (is_rls_bypassed() OR EXISTS (SELECT 1 FROM tenant_roles tr WHERE tr.id = tenant_role_id AND tr.tenant_id = current_tenant_id() AND is_active_tenant_member(tr.tenant_id)));

CREATE POLICY tenant_role_permissions_delete ON tenant_role_permissions FOR DELETE 
  USING (is_rls_bypassed() OR EXISTS (SELECT 1 FROM tenant_roles tr WHERE tr.id = tenant_role_id AND tr.tenant_id = current_tenant_id() AND is_active_tenant_member(tr.tenant_id)));

-- 4. Enable RLS and define policies for tenants (core)
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenants_select ON tenants;
CREATE POLICY tenants_select ON tenants FOR SELECT USING (is_rls_bypassed() OR is_active_tenant_member(id));

-- 5. Enable RLS and define policies for users
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS users_select ON users;
DROP POLICY IF EXISTS users_update ON users;

CREATE POLICY users_select ON users FOR SELECT 
  USING (is_rls_bypassed() OR id = current_user_id() OR EXISTS (SELECT 1 FROM tenant_memberships tm WHERE tm.user_id = users.id AND tm.tenant_id = current_tenant_id() AND is_active_tenant_member(tm.tenant_id)));

CREATE POLICY users_update ON users FOR UPDATE 
  USING (is_rls_bypassed() OR id = current_user_id());

-- 6. Enable RLS and define policies for roles & permissions (read-only lock)
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS roles_select ON roles;
CREATE POLICY roles_select ON roles FOR SELECT USING (true);

ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS permissions_select ON permissions;
CREATE POLICY permissions_select ON permissions FOR SELECT USING (true);

-- 7. Define app_runtime_role for RLS enforcement testing
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_runtime_role') THEN
    CREATE ROLE app_runtime_role;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO app_runtime_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO app_runtime_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO app_runtime_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO app_runtime_role;
DO $$
DECLARE
  curr_user TEXT;
BEGIN
  SELECT current_user INTO curr_user;
  EXECUTE 'GRANT app_runtime_role TO ' || quote_ident(curr_user);
END
$$;



