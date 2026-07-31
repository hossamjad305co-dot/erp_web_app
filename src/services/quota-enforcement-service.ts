// src/services/quota-enforcement-service.ts
import type { Pool, PoolClient } from 'pg';

export interface QuotaCheckResult {
  allowed: boolean;
  currentUsage: number;
  hardLimit: number;
  projected?: number;
}

export class QuotaEnforcementService {
  private getSpecificErrorCode(quotaCode: string): string {
    const code = quotaCode.toLowerCase();
    if (code.includes('user')) return 'USER_LIMIT_EXCEEDED';
    if (code.includes('company') || code.includes('companies')) return 'COMPANY_LIMIT_EXCEEDED';
    if (code.includes('accounting_client') || code.includes('client')) return 'CLIENT_LIMIT_EXCEEDED';
    if (code.includes('sales_customer') || code.includes('customer')) return 'CUSTOMER_LIMIT_EXCEEDED';
    if (code.includes('branch')) return 'BRANCH_LIMIT_EXCEEDED';
    if (code.includes('warehouse')) return 'WAREHOUSE_LIMIT_EXCEEDED';
    if (code.includes('storage')) return 'STORAGE_QUOTA_EXCEEDED';
    if (code.includes('file_size')) return 'FILE_SIZE_LIMIT_EXCEEDED';
    if (code.includes('api')) return 'API_USAGE_LIMIT_EXCEEDED';
    return 'QUOTA_EXCEEDED';
  }

  private async getCurrentUsage(client: PoolClient, tenantId: string, quotaCode: string): Promise<number> {
    const code = quotaCode.toLowerCase();

    if (code === 'active_users' || code === 'max_users') {
      const res = await client.query("SELECT COUNT(*)::bigint as count FROM tenant_memberships WHERE tenant_id = $1 AND status = 'Active'", [tenantId]);
      return parseInt(res.rows[0].count, 10);
    }
    
    if (code === 'legal_companies' || code === 'max_companies') {
      const res = await client.query('SELECT COUNT(*)::bigint as count FROM legal_companies WHERE tenant_id = $1', [tenantId]);
      return parseInt(res.rows[0].count, 10);
    }

    if (code === 'accounting_clients' || code === 'max_accounting_clients' || code === 'max_clients') {
      const colCheck = await client.query("SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'accounting_clients') as exists");
      if (colCheck.rows[0].exists) {
        const res = await client.query("SELECT COUNT(*)::bigint as count FROM accounting_clients WHERE tenant_id = $1 AND status != 'Deleted'", [tenantId]);
        return parseInt(res.rows[0].count, 10);
      }
      const res = await client.query("SELECT COUNT(*)::bigint as count FROM customers WHERE tenant_id = $1 AND status != 'Deleted'", [tenantId]);
      return parseInt(res.rows[0].count, 10);
    }

    if (code === 'sales_customers' || code === 'max_sales_customers') {
      const res = await client.query("SELECT COUNT(*)::bigint as count FROM customers WHERE tenant_id = $1 AND status != 'Deleted'", [tenantId]);
      return parseInt(res.rows[0].count, 10);
    }

    if (code === 'branches' || code === 'max_branches') {
      const res = await client.query('SELECT COUNT(*)::bigint as count FROM branches WHERE tenant_id = $1', [tenantId]);
      return parseInt(res.rows[0].count, 10);
    }

    if (code === 'warehouses' || code === 'max_warehouses') {
      const res = await client.query('SELECT COUNT(*)::bigint as count FROM warehouses WHERE tenant_id = $1', [tenantId]);
      return parseInt(res.rows[0].count, 10);
    }

    if (code === 'storage_bytes' || code === 'max_storage_bytes' || code === 'max_storage_mb') {
      const res = await client.query("SELECT COALESCE(SUM(file_size), 0)::bigint as sum FROM documents WHERE tenant_id = $1 AND status != 'Deleted'", [tenantId]);
      return parseInt(res.rows[0].sum, 10);
    }

    const res = await client.query('SELECT current_usage FROM usage_counters WHERE tenant_id = $1 AND metric_code = $2 ORDER BY period_start DESC LIMIT 1', [tenantId, quotaCode]);
    return res.rows.length > 0 ? parseFloat(res.rows[0].current_usage) : 0;
  }

  public async checkAndReserveQuota(poolOrClient: Pool | PoolClient, tenantId: string, quotaCode: string, increment: number = 1): Promise<QuotaCheckResult> {
    const isPool = Boolean(poolOrClient && typeof (poolOrClient as any).totalCount !== 'undefined');
    let client: PoolClient;
    if (isPool) {
      let attempts = 0;
      while (true) {
        try {
          client = await (poolOrClient as Pool).connect();
          break;
        } catch (e: any) {
          attempts++;
          if (attempts > 5) throw e;
          await new Promise(r => setTimeout(r, 200 * attempts));
        }
      }
    } else {
      client = poolOrClient as PoolClient;
    }
    let released = false;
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
        if (isPool) { client.release(); released = true; }
        return { allowed: true, currentUsage: 0, hardLimit: Infinity };
      }

      let currentUsage = 0;
      if (quotaCode === 'max_file_size' || quotaCode === 'MAX_FILE_SIZE_MB') {
        currentUsage = 0;
      } else {
        currentUsage = await this.getCurrentUsage(client, tenantId, quotaCode);
      }

      const projected = currentUsage + increment;
      if (projected > hardLimit) {
        await client.query('ROLLBACK;');
        const errCode = this.getSpecificErrorCode(quotaCode);
        const err: any = new Error(`${errCode}: Quota limit exceeded for ${quotaCode}. Limit: ${hardLimit}, Current: ${currentUsage}, Requested: ${increment}`);
        err.errorCode = errCode;
        err.quotaCode = quotaCode;
        err.hardLimit = hardLimit;
        err.currentUsage = currentUsage;
        throw err;
      }

      await client.query('COMMIT;');
      if (isPool) { client.release(); released = true; }
      return { allowed: true, currentUsage, hardLimit, projected };
    } catch (error) {
      if (isPool && !released) {
        try { await client.query('ROLLBACK;'); } catch (_) {}
        client.release();
      }
      throw error;
    }
  }
}
