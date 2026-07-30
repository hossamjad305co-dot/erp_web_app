-- database/migrations/0019_subscriptions_entitlements_quotas.sql
-- Phase 5 Migration: Subscriptions, Entitlements, Quotas, Usage Metering & Billing Boundary

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. PLATFORM SUBSCRIPTION PLANS & VERSIONS (Platform Scoped)
-- ============================================================================

CREATE TABLE IF NOT EXISTS subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) UNIQUE NOT NULL,
  name_ar VARCHAR(100) NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  description TEXT,
  is_editable BOOLEAN NOT NULL DEFAULT true,
  status VARCHAR(20) NOT NULL DEFAULT 'Active',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS subscription_plan_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES subscription_plans(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  billing_interval VARCHAR(20) NOT NULL DEFAULT 'Monthly',
  trial_period_days INTEGER NOT NULL DEFAULT 14,
  grace_period_days INTEGER NOT NULL DEFAULT 7,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  created_by INTEGER REFERENCES users(id),
  CONSTRAINT unq_plan_version UNIQUE(plan_id, version_number)
);

CREATE TABLE IF NOT EXISTS plan_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_version_id UUID NOT NULL REFERENCES subscription_plan_versions(id) ON DELETE CASCADE,
  module_code VARCHAR(100) NOT NULL,
  is_entitled BOOLEAN NOT NULL DEFAULT true,
  config_json JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT unq_version_module UNIQUE(plan_version_id, module_code)
);

CREATE TABLE IF NOT EXISTS quota_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_version_id UUID NOT NULL REFERENCES subscription_plan_versions(id) ON DELETE CASCADE,
  quota_code VARCHAR(100) NOT NULL,
  unit VARCHAR(50) NOT NULL DEFAULT 'COUNT',
  hard_limit BIGINT NOT NULL,
  warning_threshold BIGINT,
  soft_limit BIGINT,
  reset_period VARCHAR(20) NOT NULL DEFAULT 'Monthly', -- 'Never', 'Daily', 'Monthly'
  aggregation_method VARCHAR(50) NOT NULL DEFAULT 'COUNT', -- 'COUNT', 'SUM_BYTES', 'SUM_QUANTITY'
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT unq_version_quota UNIQUE(plan_version_id, quota_code)
);

-- ============================================================================
-- 2. TENANT SUBSCRIPTIONS & LIFECYCLE (Tenant Scoped)
-- ============================================================================

CREATE TABLE IF NOT EXISTS tenant_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES subscription_plans(id),
  plan_version_id UUID NOT NULL REFERENCES subscription_plan_versions(id),
  status VARCHAR(30) NOT NULL DEFAULT 'Trial', -- 'Pending', 'Trial', 'Active', 'GracePeriod', 'Suspended', 'Cancelled', 'Expired'
  current_period_start TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  current_period_end TIMESTAMP WITH TIME ZONE NOT NULL,
  trial_start TIMESTAMP WITH TIME ZONE,
  trial_end TIMESTAMP WITH TIME ZONE,
  grace_period_start TIMESTAMP WITH TIME ZONE,
  grace_period_end TIMESTAMP WITH TIME ZONE,
  cancellation_requested_at TIMESTAMP WITH TIME ZONE,
  cancelled_at TIMESTAMP WITH TIME ZONE,
  suspended_at TIMESTAMP WITH TIME ZONE,
  suspension_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS subscription_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  subscription_id UUID NOT NULL REFERENCES tenant_subscriptions(id) ON DELETE CASCADE,
  from_status VARCHAR(30),
  to_status VARCHAR(30) NOT NULL,
  reason TEXT,
  performed_by INTEGER REFERENCES users(id),
  occurred_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 3. ENTITLEMENT & QUOTA OVERRIDES (Tenant Scoped)
-- ============================================================================

CREATE TABLE IF NOT EXISTS entitlement_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  feature_or_quota_code VARCHAR(100) NOT NULL,
  override_type VARCHAR(30) NOT NULL DEFAULT 'Quota', -- 'Entitlement', 'Quota'
  old_value TEXT,
  new_value TEXT,
  hard_limit_override BIGINT,
  reason TEXT NOT NULL,
  authorized_by_user_id INTEGER NOT NULL REFERENCES users(id),
  start_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expiry_date TIMESTAMP WITH TIME ZONE,
  status VARCHAR(20) NOT NULL DEFAULT 'Active', -- 'Active', 'Expired', 'Revoked'
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 4. USAGE METERING LEDGER, COUNTERS & RECONCILIATION (Tenant Scoped)
-- ============================================================================

CREATE TABLE IF NOT EXISTS usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  legal_company_id INTEGER REFERENCES legal_companies(id),
  accounting_client_id INTEGER,
  metric_code VARCHAR(100) NOT NULL,
  quantity NUMERIC(15,4) NOT NULL DEFAULT 1.0000,
  unit VARCHAR(50) NOT NULL DEFAULT 'COUNT',
  idempotency_key VARCHAR(128) UNIQUE,
  event_source VARCHAR(100) NOT NULL DEFAULT 'API',
  source_record_id VARCHAR(100),
  correlation_id UUID,
  occurred_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  recorded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  status VARCHAR(20) NOT NULL DEFAULT 'Recorded', -- 'Recorded', 'Reversed', 'Adjusted'
  reversal_event_id UUID REFERENCES usage_events(id)
);

CREATE TABLE IF NOT EXISTS usage_counters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  metric_code VARCHAR(100) NOT NULL,
  period_start TIMESTAMP WITH TIME ZONE NOT NULL,
  period_end TIMESTAMP WITH TIME ZONE NOT NULL,
  current_usage NUMERIC(15,4) NOT NULL DEFAULT 0.0000,
  last_reconciled_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT unq_tenant_metric_period UNIQUE(tenant_id, metric_code, period_start)
);

CREATE TABLE IF NOT EXISTS usage_reconciliation_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  metric_code VARCHAR(100) NOT NULL,
  expected_counter_val NUMERIC(15,4) NOT NULL,
  actual_source_val NUMERIC(15,4) NOT NULL,
  discrepancy NUMERIC(15,4) NOT NULL,
  correction_applied BOOLEAN NOT NULL DEFAULT false,
  run_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 5. BILLING BOUNDARY EVENTS (Tenant Scoped)
-- ============================================================================

CREATE TABLE IF NOT EXISTS billing_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  event_type VARCHAR(100) NOT NULL,
  external_event_id VARCHAR(128) UNIQUE,
  payload_safe JSONB,
  processed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  status VARCHAR(20) NOT NULL DEFAULT 'Processed'
);

-- ============================================================================
-- 6. ENABLE ROW LEVEL SECURITY & FORCE ROW LEVEL SECURITY
-- ============================================================================

ALTER TABLE tenant_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_subscriptions FORCE ROW LEVEL SECURITY;

ALTER TABLE subscription_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_history FORCE ROW LEVEL SECURITY;

ALTER TABLE entitlement_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE entitlement_overrides FORCE ROW LEVEL SECURITY;

ALTER TABLE usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_events FORCE ROW LEVEL SECURITY;

ALTER TABLE usage_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_counters FORCE ROW LEVEL SECURITY;

ALTER TABLE usage_reconciliation_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_reconciliation_runs FORCE ROW LEVEL SECURITY;

ALTER TABLE billing_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_events FORCE ROW LEVEL SECURITY;

-- Platform read-only tables RLS
ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_plan_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE quota_definitions ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 7. RLS POLICIES FOR PHASE 5 TABLES
-- ============================================================================

-- Platform tables select policy
DROP POLICY IF EXISTS subscription_plans_select ON subscription_plans;
CREATE POLICY subscription_plans_select ON subscription_plans FOR SELECT TO public USING (true);

DROP POLICY IF EXISTS subscription_plan_versions_select ON subscription_plan_versions;
CREATE POLICY subscription_plan_versions_select ON subscription_plan_versions FOR SELECT TO public USING (true);

DROP POLICY IF EXISTS plan_entitlements_select ON plan_entitlements;
CREATE POLICY plan_entitlements_select ON plan_entitlements FOR SELECT TO public USING (true);

DROP POLICY IF EXISTS quota_definitions_select ON quota_definitions;
CREATE POLICY quota_definitions_select ON quota_definitions FOR SELECT TO public USING (true);

-- Tenant Subscriptions Policy
DROP POLICY IF EXISTS tenant_subscriptions_policy ON tenant_subscriptions;
CREATE POLICY tenant_subscriptions_policy ON tenant_subscriptions FOR ALL TO public USING (
  (current_setting('app.bypass_rls', true) = 'true') OR (
    public.is_active_tenant_member(tenant_id) AND tenant_id = public.current_tenant_id()
  )
);

-- Subscription History Policy
DROP POLICY IF EXISTS subscription_history_policy ON subscription_history;
CREATE POLICY subscription_history_policy ON subscription_history FOR ALL TO public USING (
  (current_setting('app.bypass_rls', true) = 'true') OR (
    public.is_active_tenant_member(tenant_id) AND tenant_id = public.current_tenant_id()
  )
);

-- Entitlement Overrides Policy
DROP POLICY IF EXISTS entitlement_overrides_policy ON entitlement_overrides;
CREATE POLICY entitlement_overrides_policy ON entitlement_overrides FOR ALL TO public USING (
  (current_setting('app.bypass_rls', true) = 'true') OR (
    public.is_active_tenant_member(tenant_id) AND tenant_id = public.current_tenant_id()
  )
);

-- Usage Events Policy
DROP POLICY IF EXISTS usage_events_policy ON usage_events;
CREATE POLICY usage_events_policy ON usage_events FOR ALL TO public USING (
  (current_setting('app.bypass_rls', true) = 'true') OR (
    public.is_active_tenant_member(tenant_id) AND tenant_id = public.current_tenant_id()
  )
);

-- Usage Counters Policy
DROP POLICY IF EXISTS usage_counters_policy ON usage_counters;
CREATE POLICY usage_counters_policy ON usage_counters FOR ALL TO public USING (
  (current_setting('app.bypass_rls', true) = 'true') OR (
    public.is_active_tenant_member(tenant_id) AND tenant_id = public.current_tenant_id()
  )
);

-- Usage Reconciliation Runs Policy
DROP POLICY IF EXISTS usage_reconciliation_runs_policy ON usage_reconciliation_runs;
CREATE POLICY usage_reconciliation_runs_policy ON usage_reconciliation_runs FOR ALL TO public USING (
  (current_setting('app.bypass_rls', true) = 'true') OR (
    public.is_active_tenant_member(tenant_id) AND tenant_id = public.current_tenant_id()
  )
);

-- Billing Events Policy
DROP POLICY IF EXISTS billing_events_policy ON billing_events;
CREATE POLICY billing_events_policy ON billing_events FOR ALL TO public USING (
  (current_setting('app.bypass_rls', true) = 'true') OR (
    public.is_active_tenant_member(tenant_id) AND tenant_id = public.current_tenant_id()
  )
);

-- ============================================================================
-- 8. INDEXES FOR HIGH PERFORMANCE
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_tenant_subscriptions_tenant ON tenant_subscriptions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_entitlement_overrides_tenant_code ON entitlement_overrides(tenant_id, feature_or_quota_code);
CREATE INDEX IF NOT EXISTS idx_usage_events_tenant_metric ON usage_events(tenant_id, metric_code, occurred_at);
CREATE INDEX IF NOT EXISTS idx_usage_counters_tenant_metric ON usage_counters(tenant_id, metric_code);
