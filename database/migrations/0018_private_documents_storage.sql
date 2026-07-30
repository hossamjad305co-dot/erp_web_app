-- database/migrations/0018_private_documents_storage.sql
-- Phase 4: Private Tenant-Scoped Storage, Document Metadata, RLS, and Tenant Backup Management

BEGIN;

-- 1. Create Documents Metadata Table
CREATE TABLE IF NOT EXISTS public.documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    legal_company_id BIGINT NOT NULL REFERENCES public.legal_companies(id) ON DELETE RESTRICT,
    client_id BIGINT REFERENCES public.accounting_clients(id) ON DELETE SET NULL,
    branch_id BIGINT REFERENCES public.branches(id) ON DELETE SET NULL,
    source_entity_type VARCHAR(100) NOT NULL,
    source_entity_id VARCHAR(100) NOT NULL,
    document_category VARCHAR(50) NOT NULL,
    original_filename TEXT NOT NULL,
    safe_display_name TEXT NOT NULL,
    storage_path TEXT NOT NULL UNIQUE,
    mime_type VARCHAR(100) NOT NULL,
    file_signature VARCHAR(64) NOT NULL,
    file_extension VARCHAR(20) NOT NULL,
    file_size BIGINT NOT NULL CHECK (file_size > 0),
    sha256_hash VARCHAR(64) NOT NULL,
    uploader_user_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    upload_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version INT NOT NULL DEFAULT 1,
    retention_policy VARCHAR(50) NOT NULL DEFAULT 'STANDARD',
    status VARCHAR(30) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Archived', 'Deleted', 'Requires_Review')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Create Document Versions Table
CREATE TABLE IF NOT EXISTS public.document_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
    version INT NOT NULL,
    storage_path TEXT NOT NULL,
    file_size BIGINT NOT NULL CHECK (file_size > 0),
    sha256_hash VARCHAR(64) NOT NULL,
    created_by BIGINT NOT NULL REFERENCES public.users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ux_doc_version_num UNIQUE (document_id, version)
);

-- 3. Create Tenant Backup Packages Table
CREATE TABLE IF NOT EXISTS public.tenant_backup_packages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    package_name TEXT NOT NULL,
    storage_path TEXT NOT NULL UNIQUE,
    schema_version VARCHAR(50) NOT NULL,
    row_counts_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    file_size BIGINT NOT NULL CHECK (file_size > 0),
    sha256_hash VARCHAR(64) NOT NULL,
    created_by BIGINT NOT NULL REFERENCES public.users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(30) NOT NULL DEFAULT 'Ready' CHECK (status IN ('Creating', 'Ready', 'Restored', 'Corrupted', 'Archived'))
);

-- 4. Enable Row Level Security
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents FORCE ROW LEVEL SECURITY;

ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.tenant_backup_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_backup_packages FORCE ROW LEVEL SECURITY;

-- 5. Create RLS Policies for Documents
DROP POLICY IF EXISTS documents_tenant_company_policy ON public.documents;
CREATE POLICY documents_tenant_company_policy ON public.documents
    FOR ALL
    TO public
    USING (
        (current_setting('app.bypass_rls', true) = 'true') OR
        (
            public.is_active_tenant_member(tenant_id)
            AND tenant_id = public.current_tenant_id()
            AND (
                public.current_company_id() IS NULL 
                OR legal_company_id = public.current_company_id()
            )
        )
    )
    WITH CHECK (
        (current_setting('app.bypass_rls', true) = 'true') OR
        (
            public.is_active_tenant_member(tenant_id)
            AND tenant_id = public.current_tenant_id()
            AND (
                public.current_company_id() IS NULL 
                OR legal_company_id = public.current_company_id()
            )
        )
    );

-- 6. Create RLS Policies for Document Versions
DROP POLICY IF EXISTS document_versions_policy ON public.document_versions;
CREATE POLICY document_versions_policy ON public.document_versions
    FOR ALL
    TO public
    USING (
        (current_setting('app.bypass_rls', true) = 'true') OR
        EXISTS (
            SELECT 1 FROM public.documents d
            WHERE d.id = document_versions.document_id
              AND d.tenant_id = public.current_tenant_id()
              AND public.is_active_tenant_member(d.tenant_id)
        )
    );

-- 7. Create RLS Policies for Tenant Backup Packages
DROP POLICY IF EXISTS tenant_backups_policy ON public.tenant_backup_packages;
CREATE POLICY tenant_backups_policy ON public.tenant_backup_packages
    FOR ALL
    TO public
    USING (
        (current_setting('app.bypass_rls', true) = 'true') OR
        (
            public.is_active_tenant_member(tenant_id)
            AND tenant_id = public.current_tenant_id()
        )
    )
    WITH CHECK (
        (current_setting('app.bypass_rls', true) = 'true') OR
        (
            public.is_active_tenant_member(tenant_id)
            AND tenant_id = public.current_tenant_id()
        )
    );

-- 8. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_documents_tenant_company ON public.documents(tenant_id, legal_company_id);
CREATE INDEX IF NOT EXISTS idx_documents_entity ON public.documents(source_entity_type, source_entity_id);
CREATE INDEX IF NOT EXISTS idx_documents_uploader ON public.documents(uploader_user_id);
CREATE INDEX IF NOT EXISTS idx_tenant_backups_tenant ON public.tenant_backup_packages(tenant_id);

COMMIT;
