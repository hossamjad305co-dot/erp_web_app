-- database/migrations/0010_user_access_assignments.sql
-- Create tenant memberships and user access assignments tables.

-- 1. Tenant Memberships
CREATE TABLE IF NOT EXISTS tenant_memberships (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  role VARCHAR(50) NOT NULL DEFAULT 'Member', -- 'Owner', 'Admin', 'Member'
  status VARCHAR(50) DEFAULT 'Active',
  version INTEGER DEFAULT 1 NOT NULL,
  start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  expiration_date TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ux_tenant_memberships_user UNIQUE (user_id, tenant_id)
);

-- 2. User Access Assignments
CREATE TABLE IF NOT EXISTS user_access_assignments (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id) ON DELETE RESTRICT,
  branch_id INTEGER REFERENCES branches(id) ON DELETE RESTRICT,
  accounting_client_id INTEGER REFERENCES accounting_clients(id) ON DELETE RESTRICT,
  department_id INTEGER REFERENCES departments(id) ON DELETE RESTRICT,
  warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE RESTRICT,
  fiscal_year_id INTEGER REFERENCES fiscal_years(id) ON DELETE RESTRICT,
  tenant_role_id UUID REFERENCES tenant_roles(id) ON DELETE RESTRICT,
  status VARCHAR(50) DEFAULT 'Active',
  effective_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  expiration_date TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  -- Add foreign key constraint to ensure company consistency
  CONSTRAINT fk_uaa_company FOREIGN KEY (tenant_id, legal_company_id) 
    REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT,
  -- Ensure branch belongs to correct company
  CONSTRAINT fk_uaa_branch FOREIGN KEY (tenant_id, legal_company_id, branch_id) 
    REFERENCES branches(tenant_id, legal_company_id, id) ON DELETE RESTRICT,
  -- Ensure accounting client belongs to company
  CONSTRAINT fk_uaa_client FOREIGN KEY (tenant_id, legal_company_id, accounting_client_id) 
    REFERENCES accounting_clients(tenant_id, legal_company_id, id) ON DELETE RESTRICT,
  -- Ensure warehouse belongs to correct company and branch
  CONSTRAINT fk_uaa_warehouse FOREIGN KEY (tenant_id, legal_company_id, branch_id, warehouse_id) 
    REFERENCES warehouses(tenant_id, legal_company_id, branch_id, id) ON DELETE RESTRICT,
  -- Ensure role belongs to correct tenant
  CONSTRAINT fk_uaa_role FOREIGN KEY (tenant_id, tenant_role_id) 
    REFERENCES tenant_roles(tenant_id, id) ON DELETE RESTRICT
);
