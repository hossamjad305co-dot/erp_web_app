-- database/migrations/0024_crm_core_schema.sql
-- Phase 10 CRM Core Schema: Leads, Opportunities, Pipelines, Activities, Tasks, Notes, and Tags.

-- 1. Lead Sources
CREATE TABLE IF NOT EXISTS crm_lead_sources (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL,
  name_ar VARCHAR(150) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  is_active BOOLEAN DEFAULT TRUE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_crm_lead_sources_tenant_code UNIQUE (tenant_id, code)
);

-- Enable RLS on lead sources
ALTER TABLE crm_lead_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_lead_sources FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_lead_sources_select ON crm_lead_sources;
CREATE POLICY crm_lead_sources_select ON crm_lead_sources FOR SELECT USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);
DROP POLICY IF EXISTS crm_lead_sources_all ON crm_lead_sources;
CREATE POLICY crm_lead_sources_all ON crm_lead_sources FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

-- 2. CRM Leads
CREATE TABLE IF NOT EXISTS crm_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  legal_company_id INTEGER REFERENCES legal_companies(id) ON DELETE CASCADE,
  lead_code VARCHAR(50) NOT NULL,
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  company_name VARCHAR(200) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(50),
  mobile VARCHAR(50),
  source_id INTEGER REFERENCES crm_lead_sources(id),
  owner_id INTEGER REFERENCES users(id),
  status VARCHAR(50) DEFAULT 'New' NOT NULL CHECK (status IN ('New', 'Contacted', 'Qualified', 'Unqualified', 'Converted')),
  unqualified_reason TEXT,
  converted_at TIMESTAMP WITH TIME ZONE,
  converted_customer_id INTEGER REFERENCES customers(id),
  converted_opportunity_id UUID,
  notes TEXT,
  custom_fields JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_crm_leads_tenant_code UNIQUE (tenant_id, lead_code)
);

ALTER TABLE crm_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_leads FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_leads_select ON crm_leads;
CREATE POLICY crm_leads_select ON crm_leads FOR SELECT USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);
DROP POLICY IF EXISTS crm_leads_all ON crm_leads;
CREATE POLICY crm_leads_all ON crm_leads FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

-- 3. CRM Pipelines & Stages
CREATE TABLE IF NOT EXISTS crm_pipelines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name_ar VARCHAR(150) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  is_default BOOLEAN DEFAULT FALSE NOT NULL,
  is_active BOOLEAN DEFAULT TRUE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE crm_pipelines ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_pipelines FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_pipelines_select ON crm_pipelines;
CREATE POLICY crm_pipelines_select ON crm_pipelines FOR SELECT USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);
DROP POLICY IF EXISTS crm_pipelines_all ON crm_pipelines;
CREATE POLICY crm_pipelines_all ON crm_pipelines FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

CREATE TABLE IF NOT EXISTS crm_pipeline_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_id UUID NOT NULL REFERENCES crm_pipelines(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  stage_code VARCHAR(50) NOT NULL,
  name_ar VARCHAR(150) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  probability NUMERIC(5,2) DEFAULT 0.00 NOT NULL CHECK (probability >= 0 AND probability <= 100),
  display_order INTEGER DEFAULT 0 NOT NULL,
  is_won BOOLEAN DEFAULT FALSE NOT NULL,
  is_lost BOOLEAN DEFAULT FALSE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_crm_pipeline_stages_code UNIQUE (pipeline_id, stage_code)
);

ALTER TABLE crm_pipeline_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_pipeline_stages FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_pipeline_stages_select ON crm_pipeline_stages;
CREATE POLICY crm_pipeline_stages_select ON crm_pipeline_stages FOR SELECT USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);
DROP POLICY IF EXISTS crm_pipeline_stages_all ON crm_pipeline_stages;
CREATE POLICY crm_pipeline_stages_all ON crm_pipeline_stages FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

-- 4. CRM Opportunities
CREATE TABLE IF NOT EXISTS crm_opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  legal_company_id INTEGER REFERENCES legal_companies(id) ON DELETE CASCADE,
  opportunity_code VARCHAR(50) NOT NULL,
  title VARCHAR(200) NOT NULL,
  customer_id INTEGER REFERENCES customers(id),
  lead_id UUID REFERENCES crm_leads(id),
  pipeline_id UUID NOT NULL REFERENCES crm_pipelines(id),
  stage_id UUID NOT NULL REFERENCES crm_pipeline_stages(id),
  expected_amount NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  currency VARCHAR(3) DEFAULT 'ILS' NOT NULL,
  probability NUMERIC(5,2) DEFAULT 0.00 NOT NULL,
  expected_close_date DATE,
  owner_id INTEGER REFERENCES users(id),
  status VARCHAR(50) DEFAULT 'Open' NOT NULL CHECK (status IN ('Open', 'Won', 'Lost', 'Canceled')),
  won_lost_reason TEXT,
  closed_at TIMESTAMP WITH TIME ZONE,
  custom_fields JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_crm_opps_tenant_code UNIQUE (tenant_id, opportunity_code)
);

ALTER TABLE crm_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_opportunities FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_opportunities_select ON crm_opportunities;
CREATE POLICY crm_opportunities_select ON crm_opportunities FOR SELECT USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);
DROP POLICY IF EXISTS crm_opportunities_all ON crm_opportunities;
CREATE POLICY crm_opportunities_all ON crm_opportunities FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

-- 5. Immutable Stage History
CREATE TABLE IF NOT EXISTS crm_stage_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES crm_opportunities(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  from_stage_id UUID REFERENCES crm_pipeline_stages(id),
  to_stage_id UUID NOT NULL REFERENCES crm_pipeline_stages(id),
  changed_by_user_id INTEGER REFERENCES users(id),
  reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE crm_stage_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_stage_history FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_stage_history_select ON crm_stage_history;
CREATE POLICY crm_stage_history_select ON crm_stage_history FOR SELECT USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);
DROP POLICY IF EXISTS crm_stage_history_all ON crm_stage_history;
CREATE POLICY crm_stage_history_all ON crm_stage_history FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

-- Prevent UPDATE/DELETE on stage history (Immutable Audit)
CREATE OR REPLACE FUNCTION fn_prevent_crm_stage_history_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'crm_stage_history is immutable and cannot be updated or deleted!';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_crm_stage_history_mutation ON crm_stage_history;
CREATE TRIGGER trg_prevent_crm_stage_history_mutation
  BEFORE UPDATE OR DELETE ON crm_stage_history
  FOR EACH ROW EXECUTE FUNCTION fn_prevent_crm_stage_history_mutation();

-- 6. Activities, Tasks, Notes, Tags
CREATE TABLE IF NOT EXISTS crm_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  activity_type VARCHAR(50) NOT NULL CHECK (activity_type IN ('Call', 'Meeting', 'Email', 'Note', 'Task', 'Other')),
  subject VARCHAR(250) NOT NULL,
  description TEXT,
  lead_id UUID REFERENCES crm_leads(id) ON DELETE CASCADE,
  opportunity_id UUID REFERENCES crm_opportunities(id) ON DELETE CASCADE,
  customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  activity_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE crm_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_activities FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_activities_select ON crm_activities;
CREATE POLICY crm_activities_select ON crm_activities FOR SELECT USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);
DROP POLICY IF EXISTS crm_activities_all ON crm_activities;
CREATE POLICY crm_activities_all ON crm_activities FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

CREATE TABLE IF NOT EXISTS crm_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title VARCHAR(250) NOT NULL,
  description TEXT,
  due_date TIMESTAMP WITH TIME ZONE,
  priority VARCHAR(20) DEFAULT 'Normal' CHECK (priority IN ('Low', 'Normal', 'High', 'Urgent')),
  status VARCHAR(20) DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Completed', 'Canceled')),
  assigned_to_user_id INTEGER NOT NULL REFERENCES users(id),
  lead_id UUID REFERENCES crm_leads(id) ON DELETE CASCADE,
  opportunity_id UUID REFERENCES crm_opportunities(id) ON DELETE CASCADE,
  customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE,
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE crm_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_tasks FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_tasks_select ON crm_tasks;
CREATE POLICY crm_tasks_select ON crm_tasks FOR SELECT USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);
DROP POLICY IF EXISTS crm_tasks_all ON crm_tasks;
CREATE POLICY crm_tasks_all ON crm_tasks FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

CREATE TABLE IF NOT EXISTS crm_tags (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  color VARCHAR(20) DEFAULT '#6B7280',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_crm_tags_tenant_name UNIQUE (tenant_id, name)
);

ALTER TABLE crm_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_tags FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_tags_all ON crm_tags;
CREATE POLICY crm_tags_all ON crm_tags FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

CREATE TABLE IF NOT EXISTS crm_entity_tags (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES crm_tags(id) ON DELETE CASCADE,
  entity_type VARCHAR(50) NOT NULL CHECK (entity_type IN ('Lead', 'Opportunity', 'Customer', 'Quote', 'Invoice')),
  entity_id VARCHAR(100) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_crm_entity_tags UNIQUE (tenant_id, tag_id, entity_type, entity_id)
);

ALTER TABLE crm_entity_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_entity_tags FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_entity_tags_all ON crm_entity_tags;
CREATE POLICY crm_entity_tags_all ON crm_entity_tags FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);
