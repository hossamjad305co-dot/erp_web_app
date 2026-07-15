-- database/migrations/0006_tenant_core_schema.sql
-- Create core multi-tenant hierarchy tables: tenants, companies, branches, fiscal years, departments.

-- 1. Tenants
CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code VARCHAR(100) UNIQUE NOT NULL,
  name_ar VARCHAR(255) NOT NULL,
  name_en VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  status VARCHAR(50) DEFAULT 'Active',
  locale VARCHAR(10) DEFAULT 'ar',
  timezone VARCHAR(100) DEFAULT 'Asia/Jerusalem',
  default_currency VARCHAR(10) DEFAULT 'ILS',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 2. Legal Companies
CREATE TABLE IF NOT EXISTS legal_companies (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  legacy_company_id INTEGER, -- Stores old companies.id for mapping
  name_ar VARCHAR(255) NOT NULL,
  name_en VARCHAR(255) NOT NULL,
  trade_name VARCHAR(255),
  registration_no VARCHAR(100),
  tax_registration_no VARCHAR(100),
  base_currency VARCHAR(10) NOT NULL DEFAULT 'ILS',
  locale VARCHAR(10) DEFAULT 'ar',
  timezone VARCHAR(100) DEFAULT 'Asia/Jerusalem',
  address TEXT,
  phone VARCHAR(50),
  email VARCHAR(150),
  status VARCHAR(50) DEFAULT 'Active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_by VARCHAR(100),
  updated_by VARCHAR(100),
  CONSTRAINT ux_legal_companies_tenant_id UNIQUE (tenant_id, id),
  CONSTRAINT ux_lc_tenant_legacy UNIQUE (tenant_id, legacy_company_id)
);

-- 3. Accounting Clients
CREATE TABLE IF NOT EXISTS accounting_clients (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  legal_company_id INTEGER REFERENCES legal_companies(id) ON DELETE RESTRICT,
  client_code VARCHAR(100) NOT NULL,
  name_ar VARCHAR(255) NOT NULL,
  name_en VARCHAR(255) NOT NULL,
  status VARCHAR(50) DEFAULT 'Active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_accounting_client_company FOREIGN KEY (tenant_id, legal_company_id) 
    REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT ux_clients_tenant_code UNIQUE (tenant_id, client_code),
  CONSTRAINT ux_accounting_clients_tenant_company UNIQUE (tenant_id, legal_company_id, id)
);

-- 4. Branches
CREATE TABLE IF NOT EXISTS branches (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id) ON DELETE RESTRICT,
  accounting_client_id INTEGER REFERENCES accounting_clients(id) ON DELETE RESTRICT,
  branch_code VARCHAR(100) NOT NULL,
  name_ar VARCHAR(255) NOT NULL,
  name_en VARCHAR(255) NOT NULL,
  address TEXT,
  phone VARCHAR(50),
  status VARCHAR(50) DEFAULT 'Active',
  is_default BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_branches_company FOREIGN KEY (tenant_id, legal_company_id) 
    REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_branches_client FOREIGN KEY (tenant_id, legal_company_id, accounting_client_id) 
    REFERENCES accounting_clients(tenant_id, legal_company_id, id) ON DELETE RESTRICT,
  CONSTRAINT ux_branches_company_code UNIQUE (legal_company_id, branch_code),
  CONSTRAINT ux_branches_tenant_company UNIQUE (tenant_id, legal_company_id, id)
);

-- Index enforcing at most one default branch per company
CREATE UNIQUE INDEX IF NOT EXISTS ux_one_default_branch_per_company 
ON branches (legal_company_id) 
WHERE is_default = TRUE AND status = 'Active';

-- 5. Departments
CREATE TABLE IF NOT EXISTS departments (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id) ON DELETE RESTRICT,
  branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  code VARCHAR(100) NOT NULL,
  name_ar VARCHAR(255) NOT NULL,
  name_en VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_departments_branch FOREIGN KEY (tenant_id, legal_company_id, branch_id) 
    REFERENCES branches(tenant_id, legal_company_id, id) ON DELETE RESTRICT
);

-- 6. Fiscal Years
CREATE TABLE IF NOT EXISTS fiscal_years (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id) ON DELETE RESTRICT,
  fiscal_code VARCHAR(100) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status VARCHAR(50) DEFAULT 'Open',
  is_default BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_fiscal_years_company FOREIGN KEY (tenant_id, legal_company_id) 
    REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT ux_fiscal_company_code UNIQUE (legal_company_id, fiscal_code),
  CONSTRAINT ux_fiscal_tenant_company UNIQUE (tenant_id, legal_company_id, id)
);

-- Index enforcing at most one active default fiscal year per company
CREATE UNIQUE INDEX IF NOT EXISTS ux_one_default_fy_per_company 
ON fiscal_years (legal_company_id) 
WHERE is_default = TRUE AND status = 'Open';
