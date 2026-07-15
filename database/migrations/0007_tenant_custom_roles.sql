-- database/migrations/0007_tenant_custom_roles.sql
-- Create tenant customizable roles and permissions schemas.

-- 1. Tenant Roles
CREATE TABLE IF NOT EXISTS tenant_roles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  role_name VARCHAR(100) NOT NULL,
  description TEXT,
  is_system BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ux_tenant_roles_name UNIQUE (tenant_id, role_name),
  CONSTRAINT ux_tenant_roles_tenant UNIQUE (tenant_id, id)
);

-- 2. Tenant Role Permissions
CREATE TABLE IF NOT EXISTS tenant_role_permissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_role_id UUID NOT NULL REFERENCES tenant_roles(id) ON DELETE RESTRICT,
  module_name VARCHAR(150) NOT NULL,
  can_view BOOLEAN NOT NULL DEFAULT FALSE,
  can_add BOOLEAN NOT NULL DEFAULT FALSE,
  can_edit BOOLEAN NOT NULL DEFAULT FALSE,
  can_delete BOOLEAN NOT NULL DEFAULT FALSE,
  can_print BOOLEAN NOT NULL DEFAULT FALSE,
  can_export BOOLEAN NOT NULL DEFAULT FALSE,
  can_approve BOOLEAN NOT NULL DEFAULT FALSE,
  can_pay BOOLEAN NOT NULL DEFAULT FALSE,
  can_apply_discount BOOLEAN NOT NULL DEFAULT FALSE,
  can_toggle_tax BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ux_tenant_role_perms UNIQUE (tenant_role_id, module_name)
);
