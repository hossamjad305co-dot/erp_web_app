// src/services/quota-enforcement-service.ts
import { Pool, PoolClient } from 'pg';

export interface QuotaCheckResult {
  allowed: boolean;
  currentUsage: number;
  hardLimit: number;
  projected?: number;
}

export class QuotaEnforcementService {
  private getSpecificErrorCode(quotaCode: string): string {
    switch (quotaCode) {
      case 'active_users': return 'USER_LIMIT_EXCEEDED';
      case 'legal_companies': return 'COMPANY_LIMIT_EXCEEDED';
      case 'accounting_clients': return 'CLIENT_LIMIT_EXCEEDED';
      case 'branches': return 'BRANCH_LIMIT_EXCEEDED';
      case 'warehouses': return 'WAREHOUSE_LIMIT_EXCEEDED';
      case 'storage_bytes': return 'STORAGE_QUOTA_EXCEEDED';
      case 'max_file_size': return 'FILE_SIZE_LIMIT_EXCEEDED';
      case 'api_requests': return 'API_USAGE_LIMIT_EXCEEDED';
      default: return 'QUOTA_EXCEEDED';
    }
  }

  private async getCurrentUsage(client: PoolClient, tenantId: string, quotaCode: string): Promise<number> {
    switch (quotaCode) {
      case 'active_users': {
        const res = await client.query('SELECT COUNT(*)::bigint as count FROM tenant_memberships WHERE tenant_id = $1 AND status = \'Active\'', [tenantId]);
        return parseInt(res.rows[0].count, 10);
      }
      case 'legal_companies': {
        const res = await client.query('SELECT COUNT(*)::bigint as count FROM legal_companies WHERE tenant_id = $1', [tenantId]);
        return parseInt(res.rows[0].count, 10);
      }
      case 'accounting_clients': {
        const res = await client.query('SELECT COUNT(*)::bigint as count FROM customers WHERE tenant_id = $1', [tenantId]);
        return parseInt(res.rows[0].count, 10);
      }
      case 'branches': {
        const res = await client.query('SELECT COUNT(*)::bigint as count FROM branches WHERE tenant_id = $1', [tenantId]);
        return parseInt(res.rows[0].count, 10);
      }
      case 'warehouses': {
        const res = await client.query('SELECT COUNT(*)::bigint as count FROM warehouses WHERE tenant_id = $1', [tenantId]);
        return parseInt(res.rows[0].count, 10);
      }
      case 'storage_bytes': {
        const res = await client.query('SELECT COALESCE(SUM(file_size), 0)::bigint as sum FROM documents WHERE tenant_id = $1 AND status != \'Deleted\'', [tenantId]);
        return parseInt(res.rows[0].sum, 10);
      }
      default: {
        const res = await client.query('SELECT current_usage FROM usage_counters WHERE tenant_id = $1 AND metric_code = $2 ORDER BY period_start DESC LIMIT 1', [tenantId, quotaCode]);
        return res.rows.length > 0 ? parseFloat(res.rows[0].current_usage) : 0;
      }
    }
  }

  public async checkAndReserveQuota(pool: Pool, tenantId: string, quotaCode: string, increment: number = 1): Promise<QuotaCheckResult> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SET LOCAL app.bypass_rls = 'true';");

      await client.query('SELECT pg_advisory_xact_lock(hashtext($1));', [`${tenantId}:${quotaCode}`]);

      const subRes = await client.query('SELECT plan_version_id, status FROM tenant_subscriptions WHERE tenant_id = $1', [tenantId]);
      if (subRes.rows.length === 0) {
        throw new Error('SUBSCRIPTION_REQUIRED: No active subscription found for tenant.');
      }
      if (subRes.rows[0].status === 'Suspended') {
        const err: any = new Error('TENANT_SUSPENDED: Tenant is suspended.');
        err.errorCode = 'TENANT_SUSPENDED';
        throw err;
      }

      const planVersionId = subRes.rows[0].plan_version_id;

      let hardLimit: number | null = null;
      const ovRes = await client.query(`
        SELECT hard_limit_override FROM entitlement_overrides
        WHERE tenant_id = $1 AND feature_or_quota_code = $2 AND status = 'Active'
          AND (expiry_date IS NULL OR expiry_date > NOW())
        ORDER BY created_at DESC LIMIT 1;
      `, [tenantId, quotaCode]);

      if (ovRes.rows.length > 0 && ovRes.rows[0].hard_limit_override !== null) {
        hardLimit = parseInt(ovRes.rows[0].hard_limit_override, 10);
      } else {
        const qdefRes = await client.query(`
          SELECT hard_limit FROM quota_definitions
          WHERE plan_version_id = $1 AND quota_code = $2 AND is_enabled = true;
        `, [planVersionId, quotaCode]);
        if (qdefRes.rows.length > 0) {
          hardLimit = parseInt(qdefRes.rows[0].hard_limit, 10);
        }
      }

      if (hardLimit === null) {
        await client.query('COMMIT;');
        return { allowed: true, currentUsage: 0, hardLimit: Infinity };
      }

      const currentUsage = await this.getCurrentUsage(client, tenantId, quotaCode);
      const projected = currentUsage + increment;

      if (projected > hardLimit) {
        await client.query('ROLLBACK;');
        const code = this.getSpecificErrorCode(quotaCode);
        const err: any = new Error(`${code}: Quota ${quotaCode} limit exceeded. Current: ${currentUsage}, Limit: ${hardLimit}, Requested: ${increment}`);
        err.errorCode = code;
        err.currentUsage = currentUsage;
        err.hardLimit = hardLimit;
        throw err;
      }

      await client.query('COMMIT;');
      return { allowed: true, currentUsage, hardLimit, projected };
    } catch (err) {
      try { await client.query('ROLLBACK;'); } catch (e) {}
      throw err;
    } finally {
      client.release();
    }
  }
}
