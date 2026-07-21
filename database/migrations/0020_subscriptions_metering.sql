-- database/migrations/0020_subscriptions_metering.sql
-- Setup subscription plan tables, tenant subscriptions, cache counts, and hash-chained immutable metering log ledger.

-- 1. Create subscription_plans table
CREATE TABLE IF NOT EXISTS subscription_plans (
  code VARCHAR(50) PRIMARY KEY,
  name_en VARCHAR(100) NOT NULL,
  name_ar VARCHAR(100) NOT NULL,
  max_users INTEGER NOT NULL,
  max_companies INTEGER NOT NULL,
  max_branches INTEGER NOT NULL,
  max_storage_bytes BIGINT NOT NULL,
  max_monthly_transactions INTEGER NOT NULL,
  allow_advanced_features BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Create tenant_subscriptions table
CREATE TABLE IF NOT EXISTS tenant_subscriptions (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  plan_code VARCHAR(50) NOT NULL REFERENCES subscription_plans(code),
  status VARCHAR(50) NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing', 'active', 'past_due', 'suspended', 'canceled')),
  billing_cycle_start TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  billing_cycle_end TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Create tenant_usages cache table
CREATE TABLE IF NOT EXISTS tenant_usages (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  active_users INTEGER NOT NULL DEFAULT 0,
  active_companies INTEGER NOT NULL DEFAULT 0,
  active_branches INTEGER NOT NULL DEFAULT 0,
  storage_bytes_used BIGINT NOT NULL DEFAULT 0,
  monthly_transactions_count INTEGER NOT NULL DEFAULT 0,
  last_reset_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Create metering_logs table
CREATE TABLE IF NOT EXISTS metering_logs (
  id BIGSERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  logged_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  notes TEXT,
  previous_event_hash CHAR(64),
  event_hash CHAR(64)
);

-- 5. Enable Row-Level Security
ALTER TABLE tenant_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_subscriptions FORCE ROW LEVEL SECURITY;

ALTER TABLE tenant_usages ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_usages FORCE ROW LEVEL SECURITY;

ALTER TABLE metering_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE metering_logs FORCE ROW LEVEL SECURITY;

-- 6. Define RLS Policies
DROP POLICY IF EXISTS tenant_subscriptions_select ON tenant_subscriptions;
DROP POLICY IF EXISTS tenant_subscriptions_insert ON tenant_subscriptions;
DROP POLICY IF EXISTS tenant_subscriptions_update ON tenant_subscriptions;

CREATE POLICY tenant_subscriptions_select ON tenant_subscriptions FOR SELECT
  USING (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

CREATE POLICY tenant_subscriptions_insert ON tenant_subscriptions FOR INSERT
  WITH CHECK (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

CREATE POLICY tenant_subscriptions_update ON tenant_subscriptions FOR UPDATE
  USING (current_setting('app.bypass_rls', true) = 'true')
  WITH CHECK (current_setting('app.bypass_rls', true) = 'true');

DROP POLICY IF EXISTS tenant_usages_select ON tenant_usages;
DROP POLICY IF EXISTS tenant_usages_insert ON tenant_usages;
DROP POLICY IF EXISTS tenant_usages_update ON tenant_usages;

CREATE POLICY tenant_usages_select ON tenant_usages FOR SELECT
  USING (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

CREATE POLICY tenant_usages_insert ON tenant_usages FOR INSERT
  WITH CHECK (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

CREATE POLICY tenant_usages_update ON tenant_usages FOR UPDATE
  USING (current_setting('app.bypass_rls', true) = 'true')
  WITH CHECK (current_setting('app.bypass_rls', true) = 'true');

DROP POLICY IF EXISTS metering_logs_select ON metering_logs;
DROP POLICY IF EXISTS metering_logs_insert ON metering_logs;

CREATE POLICY metering_logs_select ON metering_logs FOR SELECT
  USING (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

CREATE POLICY metering_logs_insert ON metering_logs FOR INSERT
  WITH CHECK (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));

-- RLS for subscription_plans (publicly readable by any active authenticated member)
ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_plans FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS subscription_plans_select ON subscription_plans;
CREATE POLICY subscription_plans_select ON subscription_plans FOR SELECT
  USING (current_tenant_id() IS NOT NULL AND is_active_tenant_member(current_tenant_id()));

-- 7. Immutability trigger for metering_logs
CREATE OR REPLACE FUNCTION prevent_metering_logs_modification()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Metering logs are immutable! Modification or deletion of metering_logs is prohibited.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_prevent_metering_modification ON metering_logs;
CREATE TRIGGER trigger_prevent_metering_modification
  BEFORE UPDATE OR DELETE ON metering_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_metering_logs_modification();

-- 8. Alter tenants to add latest_metering_hash column
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS latest_metering_hash CHAR(64);

-- 9. Metering logs hash-chaining trigger
CREATE OR REPLACE FUNCTION metering_logs_hash_chain_tg()
RETURNS TRIGGER AS $$
DECLARE
  prev_hash CHAR(64);
  canonical_str TEXT;
BEGIN
  -- Lock the tenants row to serialize inserts per tenant
  SELECT latest_metering_hash INTO prev_hash
  FROM tenants
  WHERE id = NEW.tenant_id
  FOR UPDATE;

  IF prev_hash IS NULL THEN
    prev_hash := '0000000000000000000000000000000000000000000000000000000000000000';
  END IF;

  NEW.previous_event_hash := prev_hash;

  canonical_str := COALESCE(NEW.tenant_id::text, '') || '|' ||
                   COALESCE(NEW.event_type, '') || '|' ||
                   COALESCE(NEW.quantity::text, '') || '|' ||
                   prev_hash;

  NEW.event_hash := encode(sha256(canonical_str::bytea), 'hex');

  UPDATE tenants
  SET latest_metering_hash = NEW.event_hash
  WHERE id = NEW.tenant_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_metering_hash_chain ON metering_logs;
CREATE TRIGGER trigger_metering_hash_chain
  BEFORE INSERT ON metering_logs
  FOR EACH ROW EXECUTE FUNCTION metering_logs_hash_chain_tg();

-- 10. Seed subscription plans
INSERT INTO subscription_plans (code, name_en, name_ar, max_users, max_companies, max_branches, max_storage_bytes, max_monthly_transactions, allow_advanced_features)
VALUES
  ('trial', 'Trial Plan', 'خطة تجريبية', 2, 1, 1, 10485760, 50, FALSE), -- 10 MB
  ('basic', 'Basic Plan', 'الخطة الأساسية', 5, 2, 5, 104857600, 500, FALSE), -- 100 MB
  ('enterprise', 'Enterprise Plan', 'خطة المؤسسة', 100, 10, 50, 10737418240, 100000, TRUE) -- 10 GB
ON CONFLICT (code) DO UPDATE
SET
  name_en = EXCLUDED.name_en,
  name_ar = EXCLUDED.name_ar,
  max_users = EXCLUDED.max_users,
  max_companies = EXCLUDED.max_companies,
  max_branches = EXCLUDED.max_branches,
  max_storage_bytes = EXCLUDED.max_storage_bytes,
  max_monthly_transactions = EXCLUDED.max_monthly_transactions,
  allow_advanced_features = EXCLUDED.allow_advanced_features;

-- 11. Create helper indexes
CREATE INDEX IF NOT EXISTS idx_metering_logs_tenant ON metering_logs(tenant_id, logged_at DESC);
