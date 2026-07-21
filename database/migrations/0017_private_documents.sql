-- database/migrations/0017_private_documents.sql
-- Creates documents and document_versions tables for secure file storage with multi-tenant RLS.

-- 1. Create documents table
CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  legal_company_id INTEGER REFERENCES legal_companies(id),
  accounting_client_id INTEGER,
  branch_id INTEGER REFERENCES branches(id),
  warehouse_id INTEGER REFERENCES warehouses(id),
  fiscal_year_id INTEGER REFERENCES fiscal_years(id),
  source_entity_type VARCHAR(100) NOT NULL,
  source_entity_id VARCHAR(100) NOT NULL,
  document_category VARCHAR(100) NOT NULL,
  safe_display_name VARCHAR(255) NOT NULL,
  uploader_user_id INTEGER NOT NULL REFERENCES users(id),
  status VARCHAR(50) DEFAULT 'Active',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  audit_correlation_id UUID
);

-- 2. Create document_versions table
CREATE TABLE IF NOT EXISTS document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL DEFAULT 1,
  original_filename VARCHAR(255) NOT NULL,
  normalized_display_filename VARCHAR(255) NOT NULL,
  storage_provider VARCHAR(50) NOT NULL,
  storage_bucket VARCHAR(100) NOT NULL,
  storage_path VARCHAR(500) NOT NULL UNIQUE,
  declared_mime_type VARCHAR(100) NOT NULL,
  detected_mime_type VARCHAR(100) NOT NULL,
  detected_file_type VARCHAR(100) NOT NULL,
  extension VARCHAR(20) NOT NULL,
  size_bytes BIGINT NOT NULL,
  sha256_hash CHAR(64) NOT NULL,
  upload_state VARCHAR(50) DEFAULT 'Pending', -- 'Pending', 'Active', 'Failed'
  malware_scan_status VARCHAR(50) DEFAULT 'Pending', -- 'Pending', 'Clean', 'Infected'
  encrypted_at_rest BOOLEAN DEFAULT FALSE,
  parent_version_id UUID REFERENCES document_versions(id),
  uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  finalized_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
);

-- 3. Enable RLS and FORCE RLS
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents FORCE ROW LEVEL SECURITY;
ALTER TABLE document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_versions FORCE ROW LEVEL SECURITY;

-- 4. Define RLS Policies for documents
DROP POLICY IF EXISTS documents_select ON documents;
DROP POLICY IF EXISTS documents_insert ON documents;
DROP POLICY IF EXISTS documents_update ON documents;
DROP POLICY IF EXISTS documents_delete ON documents;

CREATE POLICY documents_select ON documents FOR SELECT
  USING (
    tenant_id = current_tenant_id()
    AND is_active_tenant_member(tenant_id)
    AND (legal_company_id IS NULL OR legal_company_id = current_company_id())
    AND (branch_id IS NULL OR branch_id = COALESCE(NULLIF(current_setting('app.current_branch_id', true), ''), '0')::integer)
    AND (accounting_client_id IS NULL OR accounting_client_id = COALESCE(NULLIF(current_setting('app.current_accounting_client_id', true), ''), '0')::integer)
    AND (warehouse_id IS NULL OR warehouse_id = COALESCE(NULLIF(current_setting('app.current_warehouse_id', true), ''), '0')::integer)
    AND (fiscal_year_id IS NULL OR fiscal_year_id = COALESCE(NULLIF(current_setting('app.current_fiscal_year_id', true), ''), '0')::integer)
  );

CREATE POLICY documents_insert ON documents FOR INSERT
  WITH CHECK (
    tenant_id = current_tenant_id()
    AND is_active_tenant_member(tenant_id)
    AND (legal_company_id IS NULL OR legal_company_id = current_company_id())
    AND (branch_id IS NULL OR branch_id = COALESCE(NULLIF(current_setting('app.current_branch_id', true), ''), '0')::integer)
    AND (accounting_client_id IS NULL OR accounting_client_id = COALESCE(NULLIF(current_setting('app.current_accounting_client_id', true), ''), '0')::integer)
    AND (warehouse_id IS NULL OR warehouse_id = COALESCE(NULLIF(current_setting('app.current_warehouse_id', true), ''), '0')::integer)
    AND (fiscal_year_id IS NULL OR fiscal_year_id = COALESCE(NULLIF(current_setting('app.current_fiscal_year_id', true), ''), '0')::integer)
  );

CREATE POLICY documents_update ON documents FOR UPDATE
  USING (
    tenant_id = current_tenant_id()
    AND is_active_tenant_member(tenant_id)
    AND (legal_company_id IS NULL OR legal_company_id = current_company_id())
    AND (branch_id IS NULL OR branch_id = COALESCE(NULLIF(current_setting('app.current_branch_id', true), ''), '0')::integer)
    AND (accounting_client_id IS NULL OR accounting_client_id = COALESCE(NULLIF(current_setting('app.current_accounting_client_id', true), ''), '0')::integer)
    AND (warehouse_id IS NULL OR warehouse_id = COALESCE(NULLIF(current_setting('app.current_warehouse_id', true), ''), '0')::integer)
    AND (fiscal_year_id IS NULL OR fiscal_year_id = COALESCE(NULLIF(current_setting('app.current_fiscal_year_id', true), ''), '0')::integer)
  )
  WITH CHECK (
    tenant_id = current_tenant_id()
    AND is_active_tenant_member(tenant_id)
    AND (legal_company_id IS NULL OR legal_company_id = current_company_id())
    AND (branch_id IS NULL OR branch_id = COALESCE(NULLIF(current_setting('app.current_branch_id', true), ''), '0')::integer)
    AND (accounting_client_id IS NULL OR accounting_client_id = COALESCE(NULLIF(current_setting('app.current_accounting_client_id', true), ''), '0')::integer)
    AND (warehouse_id IS NULL OR warehouse_id = COALESCE(NULLIF(current_setting('app.current_warehouse_id', true), ''), '0')::integer)
    AND (fiscal_year_id IS NULL OR fiscal_year_id = COALESCE(NULLIF(current_setting('app.current_fiscal_year_id', true), ''), '0')::integer)
  );

CREATE POLICY documents_delete ON documents FOR DELETE
  USING (
    tenant_id = current_tenant_id()
    AND is_active_tenant_member(tenant_id)
    AND (legal_company_id IS NULL OR legal_company_id = current_company_id())
    AND (branch_id IS NULL OR branch_id = COALESCE(NULLIF(current_setting('app.current_branch_id', true), ''), '0')::integer)
    AND (accounting_client_id IS NULL OR accounting_client_id = COALESCE(NULLIF(current_setting('app.current_accounting_client_id', true), ''), '0')::integer)
    AND (warehouse_id IS NULL OR warehouse_id = COALESCE(NULLIF(current_setting('app.current_warehouse_id', true), ''), '0')::integer)
    AND (fiscal_year_id IS NULL OR fiscal_year_id = COALESCE(NULLIF(current_setting('app.current_fiscal_year_id', true), ''), '0')::integer)
  );

-- 5. Define RLS Policies for document_versions
DROP POLICY IF EXISTS document_versions_select ON document_versions;
DROP POLICY IF EXISTS document_versions_insert ON document_versions;
DROP POLICY IF EXISTS document_versions_update ON document_versions;
DROP POLICY IF EXISTS document_versions_delete ON document_versions;

CREATE POLICY document_versions_select ON document_versions FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM documents d
    WHERE d.id = document_id
      AND d.tenant_id = current_tenant_id()
      AND is_active_tenant_member(d.tenant_id)
  ));

CREATE POLICY document_versions_insert ON document_versions FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM documents d
    WHERE d.id = document_id
      AND d.tenant_id = current_tenant_id()
      AND is_active_tenant_member(d.tenant_id)
  ));

CREATE POLICY document_versions_update ON document_versions FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM documents d
    WHERE d.id = document_id
      AND d.tenant_id = current_tenant_id()
      AND is_active_tenant_member(d.tenant_id)
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM documents d
    WHERE d.id = document_id
      AND d.tenant_id = current_tenant_id()
      AND is_active_tenant_member(d.tenant_id)
  ));

CREATE POLICY document_versions_delete ON document_versions FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM documents d
    WHERE d.id = document_id
      AND d.tenant_id = current_tenant_id()
      AND is_active_tenant_member(d.tenant_id)
  ));

-- 6. Create Indexes
CREATE INDEX IF NOT EXISTS idx_documents_tenant_entity ON documents(tenant_id, source_entity_type, source_entity_id);
CREATE INDEX IF NOT EXISTS idx_document_versions_doc_id ON document_versions(document_id);
