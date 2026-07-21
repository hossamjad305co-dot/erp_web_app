-- database/migrations/0019_backup_restore_schema.sql
-- Creates tables to track tenant-isolated backup packages and restore jobs with RLS.

-- 1. Create tenant_backup_packages table
CREATE TABLE IF NOT EXISTS tenant_backup_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  legal_company_id INTEGER REFERENCES legal_companies(id),
  package_name VARCHAR(150) NOT NULL,
  export_version VARCHAR(20) NOT NULL,
  schema_version VARCHAR(50) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  file_size BIGINT NOT NULL,
  sha256_hash CHAR(64) NOT NULL,
  created_by VARCHAR(100) NOT NULL,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
);

-- 2. Create restore_jobs table
CREATE TABLE IF NOT EXISTS restore_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  backup_package_id UUID REFERENCES tenant_backup_packages(id),
  status VARCHAR(50) DEFAULT 'Pending', -- 'Pending', 'Validating', 'Restoring', 'Completed', 'Failed'
  started_by VARCHAR(100) NOT NULL,
  started_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  error_message TEXT
);

-- 3. Create restore_validation_results table
CREATE TABLE IF NOT EXISTS restore_validation_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restore_job_id UUID NOT NULL REFERENCES restore_jobs(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  check_type VARCHAR(100) NOT NULL, -- 'SchemaVersion', 'FileHashes', 'LedgerReconciliation', etc.
  status VARCHAR(20) NOT NULL, -- 'Success', 'Warning', 'Failure'
  details TEXT,
  checked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Enable RLS and FORCE RLS
ALTER TABLE tenant_backup_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_backup_packages FORCE ROW LEVEL SECURITY;
ALTER TABLE restore_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE restore_jobs FORCE ROW LEVEL SECURITY;
ALTER TABLE restore_validation_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE restore_validation_results FORCE ROW LEVEL SECURITY;

-- 5. Define RLS Policies for tenant_backup_packages
DROP POLICY IF EXISTS tenant_backup_packages_select ON tenant_backup_packages;
DROP POLICY IF EXISTS tenant_backup_packages_insert ON tenant_backup_packages;
DROP POLICY IF EXISTS tenant_backup_packages_update ON tenant_backup_packages;
DROP POLICY IF EXISTS tenant_backup_packages_delete ON tenant_backup_packages;

CREATE POLICY tenant_backup_packages_select ON tenant_backup_packages FOR SELECT
  USING (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

CREATE POLICY tenant_backup_packages_insert ON tenant_backup_packages FOR INSERT
  WITH CHECK (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

CREATE POLICY tenant_backup_packages_update ON tenant_backup_packages FOR UPDATE
  USING (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id))
  WITH CHECK (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

CREATE POLICY tenant_backup_packages_delete ON tenant_backup_packages FOR DELETE
  USING (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

-- 6. Define RLS Policies for restore_jobs
DROP POLICY IF EXISTS restore_jobs_select ON restore_jobs;
DROP POLICY IF EXISTS restore_jobs_insert ON restore_jobs;
DROP POLICY IF EXISTS restore_jobs_update ON restore_jobs;

CREATE POLICY restore_jobs_select ON restore_jobs FOR SELECT
  USING (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

CREATE POLICY restore_jobs_insert ON restore_jobs FOR INSERT
  WITH CHECK (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

CREATE POLICY restore_jobs_update ON restore_jobs FOR UPDATE
  USING (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id))
  WITH CHECK (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

-- 7. Define RLS Policies for restore_validation_results
DROP POLICY IF EXISTS restore_validation_results_select ON restore_validation_results;
DROP POLICY IF EXISTS restore_validation_results_insert ON restore_validation_results;

CREATE POLICY restore_validation_results_select ON restore_validation_results FOR SELECT
  USING (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

CREATE POLICY restore_validation_results_insert ON restore_validation_results FOR INSERT
  WITH CHECK (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

-- 8. Create Indexes
CREATE INDEX IF NOT EXISTS idx_tenant_backup_packages_tenant ON tenant_backup_packages(tenant_id);
CREATE INDEX IF NOT EXISTS idx_restore_jobs_tenant ON restore_jobs(tenant_id);
