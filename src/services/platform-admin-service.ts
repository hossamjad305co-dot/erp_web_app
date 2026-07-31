// src/services/platform-admin-service.ts
import { Pool } from 'pg';

export interface PlatformSuperAdmin {
  id: string;
  userId: number;
  grantedByUserId?: number | null;
  status: string;
  createdAt: Date;
}

export interface PlatformAuditLog {
  id: string;
  superAdminId?: string | null;
  targetTenantId?: string | null;
  action: string;
  details: Record<string, any>;
  ipAddress?: string | null;
  createdAt: Date;
}

export class PlatformAdminService {
  private pool: Pool;

  constructor(pool?: Pool) {
    if (pool) {
      this.pool = pool;
    } else {
      const connStr = process.env.DATABASE_URL;
      if (!connStr) throw new Error('DATABASE_URL is not set');
      this.pool = new Pool({ connectionString: connStr, ssl: { rejectUnauthorized: false } });
    }
  }

  async isSuperAdmin(userId: number): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `SELECT id FROM platform_super_admins WHERE user_id = $1 AND status = 'Active'`,
        [userId]
      );
      return res.rows.length > 0;
    } finally {
      client.release();
    }
  }

  async grantSuperAdmin(userId: number, grantedByUserId?: number): Promise<PlatformSuperAdmin> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `INSERT INTO platform_super_admins (user_id, granted_by_user_id, status)
         VALUES ($1, $2, 'Active')
         ON CONFLICT (user_id) DO UPDATE SET status = 'Active'
         RETURNING id, user_id as "userId", granted_by_user_id as "grantedByUserId", status, created_at as "createdAt"`,
        [userId, grantedByUserId || null]
      );

      await this.logPlatformAudit(res.rows[0].id, null, 'SUPER_ADMIN_GRANTED', { targetUserId: userId, grantedByUserId });
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async revokeSuperAdmin(userId: number, revokedBySuperAdminId?: string): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      await client.query(
        `UPDATE platform_super_admins SET status = 'Revoked' WHERE user_id = $1`,
        [userId]
      );
      await this.logPlatformAudit(revokedBySuperAdminId || null, null, 'SUPER_ADMIN_REVOKED', { targetUserId: userId });
    } finally {
      client.release();
    }
  }

  async getTenantOverview(): Promise<{ totalTenants: number; activeTenants: number; suspendedTenants: number }> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const totalRes = await client.query(`SELECT COUNT(*) FROM tenants`);
      const activeRes = await client.query(`SELECT COUNT(*) FROM tenants WHERE status = 'Active'`);
      const total = parseInt(totalRes.rows[0].count, 10);
      const active = parseInt(activeRes.rows[0].count, 10);
      return {
        totalTenants: total,
        activeTenants: active,
        suspendedTenants: total - active
      };
    } finally {
      client.release();
    }
  }

  async updateTenantSystemSetting(
    superAdminId: string | null,
    tenantId: string,
    key: string,
    value: any,
    isEncrypted: boolean = false,
    updatedByUserId?: number
  ): Promise<any> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `INSERT INTO tenant_system_settings (tenant_id, setting_key, setting_value, is_encrypted, updated_by_user_id, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (tenant_id, setting_key) DO UPDATE
         SET setting_value = EXCLUDED.setting_value, is_encrypted = EXCLUDED.is_encrypted, updated_by_user_id = EXCLUDED.updated_by_user_id, updated_at = NOW()
         RETURNING id, tenant_id as "tenantId", setting_key as "settingKey", setting_value as "settingValue", is_encrypted as "isEncrypted", updated_by_user_id as "updatedByUserId", updated_at as "updatedAt"`,
        [tenantId, key, JSON.stringify(value), isEncrypted, updatedByUserId || null]
      );

      await this.logPlatformAudit(superAdminId, tenantId, 'UPDATE_SYSTEM_SETTING', { key, isEncrypted });
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async getTenantSystemSettings(tenantId: string): Promise<Record<string, any>> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `SELECT setting_key, setting_value, is_encrypted FROM tenant_system_settings WHERE tenant_id = $1`,
        [tenantId]
      );
      const result: Record<string, any> = {};
      for (const row of res.rows) {
        result[row.setting_key] = row.setting_value;
      }
      return result;
    } finally {
      client.release();
    }
  }

  async logPlatformAudit(
    superAdminId: string | null,
    targetTenantId: string | null,
    action: string,
    details: Record<string, any> = {},
    ipAddress?: string
  ): Promise<PlatformAuditLog> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `INSERT INTO platform_audit_logs (super_admin_id, target_tenant_id, action, details, ip_address)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, super_admin_id as "superAdminId", target_tenant_id as "targetTenantId", action, details, ip_address as "ipAddress", created_at as "createdAt"`,
        [superAdminId || null, targetTenantId || null, action, JSON.stringify(details), ipAddress || null]
      );
      return res.rows[0];
    } finally {
      client.release();
    }
  }
}
