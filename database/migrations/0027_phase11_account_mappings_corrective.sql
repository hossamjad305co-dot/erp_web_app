-- database/migrations/0027_phase11_account_mappings_corrective.sql
-- Corrective migration to support accounting_client_id and effective_date in account mapping uniqueness

DROP INDEX IF EXISTS uq_tenant_account_mapping_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_account_mapping_key_v2
  ON tenant_account_mappings (
    tenant_id,
    legal_company_id,
    COALESCE(accounting_client_id, 0),
    mapping_key,
    COALESCE(currency_id, ''),
    COALESCE(branch_id, 0),
    effective_date
  );
