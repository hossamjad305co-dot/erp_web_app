// src/services/entitlement-service.js
class EntitlementService {
  constructor() {
    this.cache = new Map();
  }

  getCacheKey(tenantId, moduleCode) {
    return `${tenantId}:${moduleCode}`;
  }

  invalidateCache(tenantId) {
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

  async isEntitled(pool, tenantId, moduleCode) {
    const cacheKey = this.getCacheKey(tenantId, moduleCode);
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey);
    }

    const client = await pool.connect();
    try {
      await client.query("SET LOCAL app.bypass_rls = 'true';");

      // 1. Check Tenant Subscription Status
      const subRes = await client.query('SELECT * FROM tenant_subscriptions WHERE tenant_id = $1', [tenantId]);
      if (subRes.rows.length === 0) {
        const result = { entitled: false, errorCode: 'SUBSCRIPTION_REQUIRED', reason: 'No subscription record found for tenant.' };
        this.cache.set(cacheKey, result);
        return result;
      }

      const sub = subRes.rows[0];

      if (sub.status === 'Suspended') {
        const result = { entitled: false, errorCode: 'TENANT_SUSPENDED', reason: 'Tenant account is suspended.' };
        this.cache.set(cacheKey, result);
        return result;
      }

      if (sub.status === 'Cancelled') {
        const result = { entitled: false, errorCode: 'SUBSCRIPTION_INACTIVE', reason: 'Tenant subscription is cancelled.' };
        this.cache.set(cacheKey, result);
        return result;
      }

      const now = new Date();
      if (sub.status === 'Trial' && sub.trial_end && new Date(sub.trial_end) < now) {
        const result = { entitled: false, errorCode: 'TRIAL_EXPIRED', reason: 'Tenant trial period has expired.' };
        this.cache.set(cacheKey, result);
        return result;
      }

      if (sub.status === 'GracePeriod' && sub.grace_period_end && new Date(sub.grace_period_end) < now) {
        const result = { entitled: false, errorCode: 'GRACE_PERIOD_EXPIRED', reason: 'Tenant grace period has expired.' };
        this.cache.set(cacheKey, result);
        return result;
      }

      // 2. Check Entitlement Overrides
      const ovRes = await client.query(`
        SELECT * FROM entitlement_overrides
        WHERE tenant_id = $1 AND feature_or_quota_code = $2 AND status = 'Active'
          AND (expiry_date IS NULL OR expiry_date > NOW())
        ORDER BY created_at DESC LIMIT 1;
      `, [tenantId, moduleCode]);

      if (ovRes.rows.length > 0) {
        const ov = ovRes.rows[0];
        if (ov.new_value === 'true' || ov.new_value === 'ENABLED') {
          const result = { entitled: true, source: 'OVERRIDE' };
          this.cache.set(cacheKey, result);
          return result;
        } else if (ov.new_value === 'false' || ov.new_value === 'DISABLED') {
          const result = { entitled: false, errorCode: 'MODULE_NOT_ENTITLED', reason: 'Module disabled by override.' };
          this.cache.set(cacheKey, result);
          return result;
        }
      }

      // 3. Check Plan Version Entitlements
      const entRes = await client.query(`
        SELECT is_entitled FROM plan_entitlements
        WHERE plan_version_id = $1 AND module_code = $2;
      `, [sub.plan_version_id, moduleCode]);

      if (entRes.rows.length === 0 || !entRes.rows[0].is_entitled) {
        const result = { entitled: false, errorCode: 'MODULE_NOT_ENTITLED', reason: `Module ${moduleCode} is not included in active plan.` };
        this.cache.set(cacheKey, result);
        return result;
      }

      const result = { entitled: true, source: 'PLAN' };
      this.cache.set(cacheKey, result);
      return result;
    } finally {
      client.release();
    }
  }

  async checkEntitlementOrThrow(pool, tenantId, moduleCode) {
    const res = await this.isEntitled(pool, tenantId, moduleCode);
    if (!res.entitled) {
      const err = new Error(`ENTITLEMENT_DENIED [${res.errorCode}]: ${res.reason}`);
      err.errorCode = res.errorCode;
      throw err;
    }
  }
}

module.exports = { EntitlementService };
