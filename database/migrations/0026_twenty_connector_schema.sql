-- database/migrations/0026_twenty_connector_schema.sql
-- Phase 10 Twenty CRM Integration Connector Contract Schema.

-- 1. Workspace Mappings
CREATE TABLE IF NOT EXISTS twenty_workspace_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  twenty_workspace_id VARCHAR(100) NOT NULL,
  api_endpoint VARCHAR(255) NOT NULL,
  status VARCHAR(50) DEFAULT 'Active' CHECK (status IN ('Active', 'Suspended', 'Disconnected')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_twenty_workspace_tenant UNIQUE (tenant_id),
  CONSTRAINT uq_twenty_workspace_id UNIQUE (twenty_workspace_id)
);

ALTER TABLE twenty_workspace_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE twenty_workspace_mappings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS twenty_workspace_mappings_all ON twenty_workspace_mappings;
CREATE POLICY twenty_workspace_mappings_all ON twenty_workspace_mappings FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

-- 2. Entity Mappings (Mapping Al-Baraka entity IDs to Twenty CRM object IDs)
CREATE TABLE IF NOT EXISTS twenty_entity_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  entity_type VARCHAR(50) NOT NULL CHECK (entity_type IN ('Customer', 'Contact', 'Lead', 'Opportunity', 'Product', 'Quote', 'Invoice')),
  albaraka_entity_id VARCHAR(100) NOT NULL,
  twenty_object_id VARCHAR(100) NOT NULL,
  sync_direction VARCHAR(20) DEFAULT 'BIDIRECTIONAL' CHECK (sync_direction IN ('IMPORT', 'EXPORT', 'BIDIRECTIONAL')),
  last_synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  sync_version INTEGER DEFAULT 1 NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_twenty_entity_mapping UNIQUE (tenant_id, entity_type, albaraka_entity_id)
);

ALTER TABLE twenty_entity_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE twenty_entity_mappings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS twenty_entity_mappings_all ON twenty_entity_mappings;
CREATE POLICY twenty_entity_mappings_all ON twenty_entity_mappings FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

-- 3. Webhook Events (Deduplication & Signature Tracking)
CREATE TABLE IF NOT EXISTS twenty_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  event_id VARCHAR(100) NOT NULL,
  event_type VARCHAR(100) NOT NULL,
  payload JSONB NOT NULL,
  signature_hash VARCHAR(64) NOT NULL,
  processed_at TIMESTAMP WITH TIME ZONE,
  status VARCHAR(20) DEFAULT 'Pending' CHECK (status IN ('Pending', 'Processed', 'Failed', 'Duplicate')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_twenty_webhook_event UNIQUE (tenant_id, event_id)
);

ALTER TABLE twenty_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE twenty_webhook_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS twenty_webhook_events_all ON twenty_webhook_events;
CREATE POLICY twenty_webhook_events_all ON twenty_webhook_events FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

-- 4. Connector Outbox & Dead-Letter Queue
CREATE TABLE IF NOT EXISTS twenty_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  event_type VARCHAR(100) NOT NULL,
  payload JSONB NOT NULL,
  correlation_id VARCHAR(100) NOT NULL,
  retry_count INTEGER DEFAULT 0 NOT NULL,
  max_retries INTEGER DEFAULT 5 NOT NULL,
  next_retry_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  status VARCHAR(20) DEFAULT 'Pending' CHECK (status IN ('Pending', 'Processing', 'Sent', 'Failed', 'DeadLetter')),
  last_error TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE twenty_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE twenty_outbox FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS twenty_outbox_all ON twenty_outbox;
CREATE POLICY twenty_outbox_all ON twenty_outbox FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

CREATE TABLE IF NOT EXISTS twenty_dead_letter (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  outbox_id UUID REFERENCES twenty_outbox(id),
  event_type VARCHAR(100) NOT NULL,
  payload JSONB NOT NULL,
  failure_reason TEXT NOT NULL,
  failed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE twenty_dead_letter ENABLE ROW LEVEL SECURITY;
ALTER TABLE twenty_dead_letter FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS twenty_dead_letter_all ON twenty_dead_letter;
CREATE POLICY twenty_dead_letter_all ON twenty_dead_letter FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);
