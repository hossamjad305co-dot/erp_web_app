-- database/migrations/0026_phase11_account_mappings.sql
-- Authoritative Tenant & Company Account Mapping Infrastructure for Phase 11 AR & Core ERP

CREATE TABLE IF NOT EXISTS tenant_account_mappings (
  mapping_id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id),
  accounting_client_id INTEGER,
  mapping_key VARCHAR(100) NOT NULL,
  currency_id VARCHAR(3),
  branch_id INTEGER REFERENCES branches(id),
  account_id INTEGER NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  created_by VARCHAR(100) DEFAULT 'system'
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_account_mapping_key
  ON tenant_account_mappings (
    tenant_id,
    legal_company_id,
    mapping_key,
    COALESCE(currency_id, ''),
    COALESCE(branch_id, 0)
  );

-- Enable RLS
ALTER TABLE tenant_account_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_account_mappings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_account_mappings_select ON tenant_account_mappings;
CREATE POLICY tenant_account_mappings_select ON tenant_account_mappings FOR SELECT
  USING (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id));

DROP POLICY IF EXISTS tenant_account_mappings_insert ON tenant_account_mappings;
CREATE POLICY tenant_account_mappings_insert ON tenant_account_mappings FOR INSERT
  WITH CHECK (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id));

DROP POLICY IF EXISTS tenant_account_mappings_update ON tenant_account_mappings;
CREATE POLICY tenant_account_mappings_update ON tenant_account_mappings FOR UPDATE
  USING (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id));

DROP POLICY IF EXISTS tenant_account_mappings_delete ON tenant_account_mappings;
CREATE POLICY tenant_account_mappings_delete ON tenant_account_mappings FOR DELETE
  USING (tenant_id = current_tenant_id() AND legal_company_id = current_company_id() AND is_active_tenant_member(tenant_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_account_mappings TO authenticated, app_runtime_role;
