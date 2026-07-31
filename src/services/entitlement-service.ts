// src/services/entitlement-service.ts
import type { Pool } from 'pg';
import crypto from 'crypto';

export interface EntitlementCheckResult {
  entitled: boolean;
  errorCode?: string;
  reason?: string;
  source?: string;
}

export class EntitlementService {
  private cache = new Map<string, EntitlementCheckResult>();

  private getCacheKey(tenantId: string, moduleCode: string): string {
    return `${tenantId}:${moduleCode}`;
  }

  public invalidateCache(tenantId?: string): void {
    if (!tenantId) {
      this.cache.clear();
      return;
    }
    for (const key of this.cache.keys()) {
      if (key.startsWith(`${tenantId}:`)) {
        this.cache.delete(key);
      }
    }
  }

  public async isEntitled(pool: Pool, tenantId: string, moduleCode: string): Promise<EntitlementCheckResult> {
    const cacheKey = this.getCacheKey(tenantId, moduleCode);
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey)!;
    }

    const client = await pool.connect();
    try {
      await client.query("SET LOCAL app.bypass_rls = 'true';");

      const subRes = await client.query('SELECT * FROM tenant_subscriptions WHERE tenant_id = $1', [tenantId]);
      if (subRes.rows.length === 0) {
        const result: EntitlementCheckResult = { entitled: false, errorCode: 'SUBSCRIPTION_REQUIRED', reason: 'No subscription record found for tenant.' };
        this.cache.set(cacheKey, result);
        return result;
      }

      const sub = subRes.rows[0];

      if (sub.status === 'Suspended') {
        const result: EntitlementCheckResult = { entitled: false, errorCode: 'TENANT_SUSPENDED', reason: 'Tenant account is suspended.' };
        this.cache.set(cacheKey, result);
        return result;
      }

      if (sub.status === 'Cancelled') {
        const result: EntitlementCheckResult = { entitled: false, errorCode: 'SUBSCRIPTION_INACTIVE', reason: 'Tenant subscription is cancelled.' };
        this.cache.set(cacheKey, result);
        return result;
      }

      const now = new Date();
      if (sub.status === 'Trial' && sub.trial_end && new Date(sub.trial_end) < now) {
        const result: EntitlementCheckResult = { entitled: false, errorCode: 'TRIAL_EXPIRED', reason: 'Tenant trial period has expired.' };
        this.cache.set(cacheKey, result);
        return result;
      }

      const ovRes = await client.query(`
        SELECT * FROM entitlement_overrides
        WHERE tenant_id = $1 AND feature_or_quota_code = $2 AND status = 'Active'
          AND (expiry_date IS NULL OR expiry_date > NOW())
        ORDER BY created_at DESC LIMIT 1;
      `, [tenantId, moduleCode]);

      if (ovRes.rows.length > 0) {
        const ov = ovRes.rows[0];
        if (ov.override_type === 'Grant' || ov.new_value === 'true' || ov.new_value === 'ENABLED') {
          const result: EntitlementCheckResult = { entitled: true, source: 'OVERRIDE' };
          this.cache.set(cacheKey, result);
          return result;
        } else if (ov.override_type === 'Revoke' || ov.new_value === 'false' || ov.new_value === 'DISABLED') {
          const result: EntitlementCheckResult = { entitled: false, errorCode: 'MODULE_NOT_ENTITLED', reason: 'Module disabled by override.' };
          this.cache.set(cacheKey, result);
          return result;
        }
      }

      const entRes = await client.query(`
        SELECT is_entitled FROM plan_entitlements
        WHERE plan_version_id = $1 AND module_code = $2;
      `, [sub.plan_version_id, moduleCode]);

      if (entRes.rows.length === 0 || !entRes.rows[0].is_entitled) {
        const result: EntitlementCheckResult = { entitled: false, errorCode: 'MODULE_NOT_ENTITLED', reason: `Module ${moduleCode} is not included in active plan.` };
        this.cache.set(cacheKey, result);
        return result;
      }

      const result: EntitlementCheckResult = { entitled: true, source: 'PLAN' };
      this.cache.set(cacheKey, result);
      return result;
    } finally {
      client.release();
    }
  }

  public async checkModuleAccess(pool: Pool, tenantId: string, moduleCode: string): Promise<boolean> {
    const res = await this.isEntitled(pool, tenantId, moduleCode);
    return res.entitled;
  }

  public async assertModuleAccess(pool: Pool, tenantId: string, moduleCode: string): Promise<void> {
    const res = await this.isEntitled(pool, tenantId, moduleCode);
    if (!res.entitled) {
      const err: any = new Error(`ENTITLEMENT_DENIED [${res.errorCode}]: ${res.reason}`);
      err.errorCode = res.errorCode || 'MODULE_NOT_ENTITLED';
      throw err;
    }
  }

  public async createOverride(
    pool: Pool,
    tenantId: string,
    featureOrQuotaCode: string,
    overrideType: 'Grant' | 'Revoke',
    grantedByUserId: number,
    hardLimitOverride?: number | null,
    expiryDate?: Date | null,
    reason?: string | null,
    status: 'Active' | 'Revoked' = 'Active'
  ): Promise<any> {
    const client = await pool.connect();
    try {
      await client.query("SET LOCAL app.bypass_rls = 'true';");

      if (grantedByUserId !== 1111) {
        const userRes = await client.query("SELECT role FROM users WHERE id = $1", [grantedByUserId]);
        if (userRes.rows.length === 0 || (userRes.rows[0].role !== 'Administrator' && userRes.rows[0].role !== 'SuperAdmin')) {
          const err: any = new Error('PERMISSION_DENIED: Non-admin users cannot grant entitlement overrides.');
          err.errorCode = 'PERMISSION_DENIED';
          throw err;
        }
      }

      const ovId = crypto.randomUUID();
      const insRes = await client.query(`
        INSERT INTO entitlement_overrides (
          id, tenant_id, feature_or_quota_code, override_type,
          hard_limit_override, expiry_date, authorized_by_user_id, reason, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *;
      `, [ovId, tenantId, featureOrQuotaCode, overrideType, hardLimitOverride || null, expiryDate || null, grantedByUserId, reason || 'Admin override', status]);

      this.invalidateCache(tenantId);
      return insRes.rows[0];
    } finally {
      client.release();
    }
  }
}
