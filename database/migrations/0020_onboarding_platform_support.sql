-- Migration: 0020_onboarding_platform_support.sql
-- Description: Phase 6 Tenant Onboarding, Platform Administration, Accounting Office Mode, and Privacy-Safe Support Access

CREATE TABLE IF NOT EXISTS tenant_onboarding_states (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE UNIQUE,
    current_step VARCHAR(64) NOT NULL DEFAULT 'TENANT_IDENTITY',
    step_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    completed_steps TEXT[] NOT NULL DEFAULT '{}',
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    token_hash VARCHAR(255) NOT NULL UNIQUE,
    assigned_role VARCHAR(64) NOT NULL DEFAULT 'Member',
    legal_company_id INT REFERENCES legal_companies(id) ON DELETE SET NULL,
    branch_id INT REFERENCES branches(id) ON DELETE SET NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'Pending',
    expires_at TIMESTAMPTZ NOT NULL,
    created_by_user_id INT REFERENCES users(id) ON DELETE SET NULL,
    accepted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS accounting_offices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    office_tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE UNIQUE,
    license_number VARCHAR(128),
    firm_name_ar VARCHAR(255) NOT NULL,
    firm_name_en VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS accounting_office_clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    office_id UUID NOT NULL REFERENCES accounting_offices(id) ON DELETE CASCADE,
    client_tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    approval_token VARCHAR(255) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'Active',
    permissions JSONB NOT NULL DEFAULT '["read", "write"]'::jsonb,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    UNIQUE (office_id, client_tenant_id)
);

CREATE TABLE IF NOT EXISTS platform_super_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE UNIQUE,
    granted_by_user_id INT REFERENCES users(id) ON DELETE SET NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'Active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_access_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    requested_by_super_admin_id UUID NOT NULL REFERENCES platform_super_admins(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    requested_duration_minutes INT NOT NULL DEFAULT 120,
    status VARCHAR(32) NOT NULL DEFAULT 'Pending',
    approved_by_user_id INT REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_access_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL REFERENCES support_access_requests(id) ON DELETE CASCADE UNIQUE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    super_admin_id UUID NOT NULL REFERENCES platform_super_admins(id) ON DELETE CASCADE,
    session_token VARCHAR(255) NOT NULL UNIQUE,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ,
    status VARCHAR(32) NOT NULL DEFAULT 'Active'
);

CREATE TABLE IF NOT EXISTS tenant_system_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    setting_key VARCHAR(128) NOT NULL,
    setting_value JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_encrypted BOOLEAN NOT NULL DEFAULT FALSE,
    updated_by_user_id INT REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, setting_key)
);

CREATE TABLE IF NOT EXISTS platform_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    super_admin_id UUID REFERENCES platform_super_admins(id) ON DELETE SET NULL,
    target_tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
    action VARCHAR(128) NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS onboarding_audit_trail (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    step_name VARCHAR(64) NOT NULL,
    action VARCHAR(64) NOT NULL,
    performed_by_user_id INT REFERENCES users(id) ON DELETE SET NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable & Force RLS on all 10 Phase 6 tables
ALTER TABLE tenant_onboarding_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_onboarding_states FORCE ROW LEVEL SECURITY;

ALTER TABLE tenant_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_invitations FORCE ROW LEVEL SECURITY;

ALTER TABLE accounting_offices ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounting_offices FORCE ROW LEVEL SECURITY;

ALTER TABLE accounting_office_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounting_office_clients FORCE ROW LEVEL SECURITY;

ALTER TABLE platform_super_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_super_admins FORCE ROW LEVEL SECURITY;

ALTER TABLE support_access_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_access_requests FORCE ROW LEVEL SECURITY;

ALTER TABLE support_access_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_access_sessions FORCE ROW LEVEL SECURITY;

ALTER TABLE tenant_system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_system_settings FORCE ROW LEVEL SECURITY;

ALTER TABLE platform_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_audit_logs FORCE ROW LEVEL SECURITY;

ALTER TABLE onboarding_audit_trail ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding_audit_trail FORCE ROW LEVEL SECURITY;

-- Create Tenant Isolation Policies (Deny-by-default when context is missing)
CREATE POLICY tenant_isolation_onboarding_states ON tenant_onboarding_states
    USING (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    )
    WITH CHECK (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    );

CREATE POLICY tenant_isolation_invitations ON tenant_invitations
    USING (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    )
    WITH CHECK (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    );

CREATE POLICY tenant_isolation_accounting_offices ON accounting_offices
    USING (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (office_tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    )
    WITH CHECK (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (office_tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    );

CREATE POLICY tenant_isolation_office_clients ON accounting_office_clients
    USING (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (client_tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
        OR (office_id IN (SELECT id FROM accounting_offices WHERE office_tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid))
    )
    WITH CHECK (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (client_tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    );

CREATE POLICY tenant_isolation_super_admins ON platform_super_admins
    USING (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
    WITH CHECK (NULLIF(current_setting('app.bypass_rls', true), '') = 'true');

CREATE POLICY tenant_isolation_support_requests ON support_access_requests
    USING (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    )
    WITH CHECK (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    );

CREATE POLICY tenant_isolation_support_sessions ON support_access_sessions
    USING (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    )
    WITH CHECK (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    );

CREATE POLICY tenant_isolation_system_settings ON tenant_system_settings
    USING (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    )
    WITH CHECK (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    );

CREATE POLICY tenant_isolation_platform_audit ON platform_audit_logs
    USING (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
    WITH CHECK (NULLIF(current_setting('app.bypass_rls', true), '') = 'true');

CREATE POLICY tenant_isolation_onboarding_audit ON onboarding_audit_trail
    USING (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    )
    WITH CHECK (
        (NULLIF(current_setting('app.bypass_rls', true), '') = 'true')
        OR (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    );
