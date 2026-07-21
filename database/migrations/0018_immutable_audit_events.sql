-- database/migrations/0018_immutable_audit_events.sql
-- Creates immutable audit_events table with update/delete protection, RLS, and secure database-level hash chaining.

-- 1. Create audit_events table
CREATE TABLE IF NOT EXISTS audit_events (
  event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  legal_company_id INTEGER REFERENCES legal_companies(id),
  accounting_client_id INTEGER,
  branch_id INTEGER REFERENCES branches(id),
  user_id INTEGER REFERENCES users(id),
  actor_type VARCHAR(50) NOT NULL, -- 'User', 'System', 'Support'
  actor_username VARCHAR(100) NOT NULL,
  action VARCHAR(150) NOT NULL,
  entity_type VARCHAR(100) NOT NULL,
  entity_id VARCHAR(100) NOT NULL,
  result VARCHAR(20) NOT NULL, -- 'Success', 'Failure', 'Denied'
  denial_reason_code VARCHAR(100),
  request_id UUID,
  correlation_id UUID NOT NULL,
  source_ip VARCHAR(45),
  user_agent TEXT,
  safe_metadata JSONB,
  previous_event_hash CHAR(64),
  event_hash CHAR(64),
  occurred_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  retention_category VARCHAR(50) DEFAULT 'General',
  sequence_num BIGSERIAL
);

-- 2. Enable RLS and FORCE RLS
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events FORCE ROW LEVEL SECURITY;

-- 3. Define RLS Policies for audit_events
DROP POLICY IF EXISTS audit_events_select ON audit_events;
DROP POLICY IF EXISTS audit_events_insert ON audit_events;

CREATE POLICY audit_events_select ON audit_events FOR SELECT
  USING (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

CREATE POLICY audit_events_insert ON audit_events FOR INSERT
  WITH CHECK (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

-- 4. Create trigger to prevent UPDATE or DELETE
CREATE OR REPLACE FUNCTION prevent_audit_events_modification()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are immutable! Modification or deletion of audit_events is prohibited. / سجلات التدقيق غير قابلة للتعديل أو الحذف!';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_prevent_audit_modification ON audit_events;
CREATE TRIGGER trigger_prevent_audit_modification
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_events_modification();

-- 5. Alter tenants table to add latest_audit_hash column
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS latest_audit_hash CHAR(64);

CREATE OR REPLACE FUNCTION audit_events_hash_chain_tg()
RETURNS TRIGGER AS $$
DECLARE
  prev_hash CHAR(64);
  canonical_str TEXT;
BEGIN
  -- Lock the tenants row FOR UPDATE to serialize concurrent inserts and fetch the latest committed hash
  SELECT latest_audit_hash INTO prev_hash
  FROM tenants
  WHERE id = NEW.tenant_id
  FOR UPDATE;

  -- Default to seed hash if no prior events
  IF prev_hash IS NULL THEN
    prev_hash := '0000000000000000000000000000000000000000000000000000000000000000';
  END IF;

  NEW.previous_event_hash := prev_hash;

  -- Build canonical format payload
  canonical_str := COALESCE(NEW.tenant_id::text, '') || '|' ||
                   COALESCE(NEW.action, '') || '|' ||
                   COALESCE(NEW.entity_type, '') || '|' ||
                   COALESCE(NEW.entity_id, '') || '|' ||
                   COALESCE(NEW.result, '') || '|' ||
                   COALESCE(NEW.actor_username, '') || '|' ||
                   prev_hash;

  -- Compute SHA-256 hash using pgcrypto extension
  NEW.event_hash := encode(sha256(canonical_str::bytea), 'hex');

  -- Update tenants table with the latest event hash
  UPDATE tenants
  SET latest_audit_hash = NEW.event_hash
  WHERE id = NEW.tenant_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_audit_hash_chain ON audit_events;
CREATE TRIGGER trigger_audit_hash_chain
  BEFORE INSERT ON audit_events
  FOR EACH ROW EXECUTE FUNCTION audit_events_hash_chain_tg();

-- 6. Revoke UPDATE and DELETE privileges from app_runtime_role explicitly (defense-in-depth)
REVOKE UPDATE, DELETE ON audit_events FROM app_runtime_role;

-- 7. Create Indexes
CREATE INDEX IF NOT EXISTS idx_audit_events_tenant_occurred ON audit_events(tenant_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_correlation ON audit_events(correlation_id);
