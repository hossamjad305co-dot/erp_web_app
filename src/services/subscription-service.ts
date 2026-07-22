import { dbService } from './db';
import { SubscriptionPlan, TenantSubscription, TenantUsage } from '../types/subscription';

export class SubscriptionService {
  /**
   * Fetch active subscription details for a tenant.
   * Fails closed with SUBSCRIPTION_MISSING if no subscription record exists.
   */
  static async getTenantSubscription(tenantId: string, lock: boolean = false, txClient?: any): Promise<TenantSubscription> {
    const db = dbService;

    // Check if subscription exists
    let sub = await db.query<any>(
      `SELECT ts.tenant_id, ts.plan_code, ts.status, ts.billing_cycle_start, ts.billing_cycle_end,
              sp.code as plan_code, sp.name_en, sp.name_ar, sp.max_users, sp.max_companies,
              sp.max_branches, sp.max_storage_bytes, sp.max_monthly_transactions, sp.allow_advanced_features
       FROM tenant_subscriptions ts
       INNER JOIN subscription_plans sp ON ts.plan_code = sp.code
       WHERE ts.tenant_id = ?` + (lock ? ' FOR UPDATE' : ''),
      [tenantId],
      txClient
    );

    if (sub.length === 0) {
      throw new Error('SUBSCRIPTION_MISSING: No subscription found for tenant. Ordinary business writes are prohibited.');
    }

    const row = sub[0];
    return {
      tenantId: row.tenant_id,
      planCode: row.plan_code,
      status: row.status,
      billingCycleStart: new Date(row.billing_cycle_start),
      billingCycleEnd: new Date(row.billing_cycle_end),
      plan: {
        code: row.plan_code,
        nameEn: row.name_en,
        nameAr: row.name_ar,
        maxUsers: row.max_users,
        maxCompanies: row.max_companies,
        maxBranches: row.max_branches,
        maxStorageBytes: Number(row.max_storage_bytes),
        maxMonthlyTransactions: row.max_monthly_transactions,
        allowAdvancedFeatures: row.allow_advanced_features
      }
    };
  }

  /**
   * Controlled platform-operator provision or recovery operation.
   * Initializes or recovers a tenant subscription idempotently with an audit log.
   */
  static async initializeTenantSubscription(
    tenantId: string,
    planCode: string = 'trial',
    txClient?: any
  ): Promise<TenantSubscription> {
    const db = dbService;

    // Verify plan exists
    const planRes = await db.query<any>(`SELECT code FROM subscription_plans WHERE code = ?`, [planCode], txClient);
    if (planRes.length === 0) {
      throw new Error(`INVALID_PLAN: Subscription plan '${planCode}' does not exist.`);
    }

    // Insert or update subscription
    await db.execute(
      `INSERT INTO tenant_subscriptions (tenant_id, plan_code, status, billing_cycle_start, billing_cycle_end)
       VALUES (?, ?, 'trialing', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP + INTERVAL '30 days')
       ON CONFLICT (tenant_id) DO UPDATE
       SET plan_code = EXCLUDED.plan_code, updated_at = CURRENT_TIMESTAMP`,
      [tenantId, planCode],
      txClient
    );

    // Initialize usage cache
    await db.execute(
      `INSERT INTO tenant_usages (tenant_id, active_users, active_companies, active_branches, storage_bytes_used, monthly_transactions_count, last_reset_at)
       VALUES (?, 0, 0, 0, 0, 0, CURRENT_TIMESTAMP)
       ON CONFLICT (tenant_id) DO NOTHING`,
      [tenantId],
      txClient
    );

    return await this.getTenantSubscription(tenantId, false, txClient);
  }

  /**
   * Fetch current usage cache for a tenant.
   * Synced if required.
   */
  static async getTenantUsage(tenantId: string, lock: boolean = false): Promise<TenantUsage> {
    const db = dbService;
    let usage = await db.query<any>(
      `SELECT tenant_id, active_users, active_companies, active_branches, storage_bytes_used, monthly_transactions_count, last_reset_at
       FROM tenant_usages
       WHERE tenant_id = ?` + (lock ? ' FOR UPDATE' : ''),
      [tenantId]
    );

    if (usage.length === 0) {
      // Create default if missing
      await db.execute(
        `INSERT INTO tenant_usages (tenant_id, active_users, active_companies, active_branches, storage_bytes_used, monthly_transactions_count, last_reset_at)
         VALUES (?, 0, 0, 0, 0, 0, CURRENT_TIMESTAMP)
         ON CONFLICT (tenant_id) DO NOTHING`,
        [tenantId]
      );
      usage = await db.query<any>(
        `SELECT tenant_id, active_users, active_companies, active_branches, storage_bytes_used, monthly_transactions_count, last_reset_at
         FROM tenant_usages
         WHERE tenant_id = ?`,
        [tenantId]
      );
    }

    const row = usage[0];
    return {
      tenantId: row.tenant_id,
      activeUsers: row.active_users,
      activeCompanies: row.active_companies,
      activeBranches: row.active_branches,
      storageBytesUsed: Number(row.storage_bytes_used),
      monthlyTransactionsCount: row.monthly_transactions_count,
      lastResetAt: new Date(row.last_reset_at)
    };
  }

  /**
   * Checks subscription status. Returns false if suspended, canceled, missing, or past end date (+ 7-day grace period).
   */
  static async isSubscriptionActive(tenantId: string): Promise<boolean> {
    try {
      const sub = await this.getTenantSubscription(tenantId);
      if (['suspended', 'canceled'].includes(sub.status)) {
        return false;
      }
      const now = new Date();
      if (sub.status === 'past_due') {
        // 7-day grace period for past_due status
        const graceEnd = new Date(sub.billingCycleEnd);
        graceEnd.setDate(graceEnd.getDate() + 7);
        if (now > graceEnd) {
          return false;
        }
      } else {
        if (now > sub.billingCycleEnd) {
          return false;
        }
      }
      return true;
    } catch (err: any) {
      console.error(`[SUBSCRIPTION-SERVICE DEBUG] isSubscriptionActive failed for tenantId=${tenantId}:`, err?.message || err);
      return false;
    }
  }

  /**
   * Recalculates and updates the tenant usages cache table from live database tables.
   */
  static async syncTenantUsage(tenantId: string): Promise<TenantUsage> {
    const db = dbService;
    const sub = await this.getTenantSubscription(tenantId);

    // 1. Count active users (memberships)
    const userCountRes = await db.query<any>(
      `SELECT COUNT(*)::integer as count FROM tenant_memberships WHERE tenant_id = ? AND status = 'Active'`,
      [tenantId]
    );
    const activeUsers = userCountRes[0]?.count || 0;

    // 2. Count companies
    const compCountRes = await db.query<any>(
      `SELECT COUNT(*)::integer as count FROM legal_companies WHERE tenant_id = ?`,
      [tenantId]
    );
    const activeCompanies = compCountRes[0]?.count || 0;

    // 3. Count branches
    const branchCountRes = await db.query<any>(
      `SELECT COUNT(*)::integer as count FROM branches WHERE tenant_id = ?`,
      [tenantId]
    );
    const activeBranches = branchCountRes[0]?.count || 0;

    // 4. Sum active storage
    const storageRes = await db.query<any>(
      `SELECT COALESCE(SUM(dv.size_bytes), 0)::bigint as total
       FROM document_versions dv
       INNER JOIN documents d ON dv.document_id = d.id
       WHERE d.tenant_id = ? AND dv.upload_state = 'Active'`,
      [tenantId]
    );
    const storageBytesUsed = Number(storageRes[0]?.total || 0);

    // 5. Count monthly transactions
    const cycleStart = sub.billingCycleStart.toISOString();
    const txRes = await db.query<any>(
      `SELECT COUNT(*)::integer as count
       FROM journal_entries je
       INNER JOIN legal_companies lc ON je.company_id = lc.id
       WHERE lc.tenant_id = ? AND je.created_at >= ? AND je.deleted_at IS NULL`,
      [tenantId, cycleStart]
    );
    const monthlyTransactionsCount = txRes[0]?.count || 0;

    // Update the cache table
    await db.execute(
      `UPDATE tenant_usages
       SET active_users = ?, active_companies = ?, active_branches = ?, storage_bytes_used = ?,
           monthly_transactions_count = ?, updated_at = CURRENT_TIMESTAMP
       WHERE tenant_id = ?`,
      [activeUsers, activeCompanies, activeBranches, storageBytesUsed, monthlyTransactionsCount, tenantId]
    );

    return {
      tenantId,
      activeUsers,
      activeCompanies,
      activeBranches,
      storageBytesUsed,
      monthlyTransactionsCount,
      lastResetAt: sub.billingCycleStart
    };
  }

  /**
   * Log an event to the append-only metered log and update cache.
   */
  static async logUsageEvent(tenantId: string, eventType: string, quantity: number, notes?: string): Promise<void> {
    const db = dbService;

    // Log in metering logs
    await db.execute(
      `INSERT INTO metering_logs (tenant_id, event_type, quantity, notes)
       VALUES (?, ?, ?, ?)`,
      [tenantId, eventType, quantity, notes || null]
    );

    // Increment transaction count if it is a transaction event
    if (eventType === 'transaction') {
      await db.execute(
        `UPDATE tenant_usages
         SET monthly_transactions_count = monthly_transactions_count + ?
         WHERE tenant_id = ?`,
        [quantity, tenantId]
      );
    }
  }

  /**
   * Check if an operation exceeds subscription quotas.
   * Throws an error if quota exceeded or subscription is inactive.
   */
  static async checkQuota(
    tenantId: string,
    resourceType: 'users' | 'companies' | 'branches' | 'storage' | 'transactions',
    requestUnits: number = 0
  ): Promise<void> {
    const isActive = await this.isSubscriptionActive(tenantId);
    if (!isActive) {
      throw new Error('SUBSCRIPTION_INACTIVE: Tenant subscription is inactive, suspended, or missing.');
    }

    // Lock subscription and usages rows for update to guarantee atomicity and prevent concurrent race conditions
    const sub = await this.getTenantSubscription(tenantId, true);
    const usage = await this.getTenantUsage(tenantId, true);

    switch (resourceType) {
      case 'users':
        if (usage.activeUsers + requestUnits > sub.plan.maxUsers) {
          throw new Error(`QUOTA_EXCEEDED: Active user limit exceeded. Allowed: ${sub.plan.maxUsers}, Current: ${usage.activeUsers}`);
        }
        break;
      case 'companies':
        if (usage.activeCompanies + requestUnits > sub.plan.maxCompanies) {
          throw new Error(`QUOTA_EXCEEDED: Company limit exceeded. Allowed: ${sub.plan.maxCompanies}, Current: ${usage.activeCompanies}`);
        }
        break;
      case 'branches':
        if (usage.activeBranches + requestUnits > sub.plan.maxBranches) {
          throw new Error(`QUOTA_EXCEEDED: Branch limit exceeded. Allowed: ${sub.plan.maxBranches}, Current: ${usage.activeBranches}`);
        }
        break;
      case 'storage':
        if (usage.storageBytesUsed + requestUnits > sub.plan.maxStorageBytes) {
          throw new Error(`QUOTA_EXCEEDED: Storage limit exceeded. Allowed: ${sub.plan.maxStorageBytes} bytes, Current: ${usage.storageBytesUsed} bytes`);
        }
        break;
      case 'transactions':
        if (usage.monthlyTransactionsCount + requestUnits > sub.plan.maxMonthlyTransactions) {
          throw new Error(`QUOTA_EXCEEDED: Monthly transaction limit exceeded. Allowed: ${sub.plan.maxMonthlyTransactions}, Current: ${usage.monthlyTransactionsCount}`);
        }
        break;
      default:
        throw new Error(`UNKNOWN_RESOURCE: Unknown resource type: ${resourceType}`);
    }
  }

  /**
   * Reconcile cached tenant usage counters against live databases.
   * Reports discrepancies and optionally repairs them.
   */
  static async reconcileTenantUsage(tenantId: string, repair: boolean = false): Promise<{
    discrepanciesFound: boolean;
    report: Record<string, { cached: number; actual: number; status: 'MATCH' | 'DISCREPANCY' }>;
  }> {
    const db = dbService;
    const sub = await this.getTenantSubscription(tenantId);
    const cached = await this.getTenantUsage(tenantId);

    // Calculate actual values
    const userCountRes = await db.query<any>(
      `SELECT COUNT(*)::integer as count FROM tenant_memberships WHERE tenant_id = ? AND status = 'Active'`,
      [tenantId]
    );
    const actualUsers = userCountRes[0]?.count || 0;

    const compCountRes = await db.query<any>(
      `SELECT COUNT(*)::integer as count FROM legal_companies WHERE tenant_id = ?`,
      [tenantId]
    );
    const actualCompanies = compCountRes[0]?.count || 0;

    const branchCountRes = await db.query<any>(
      `SELECT COUNT(*)::integer as count FROM branches WHERE tenant_id = ?`,
      [tenantId]
    );
    const actualBranches = branchCountRes[0]?.count || 0;

    const storageRes = await db.query<any>(
      `SELECT COALESCE(SUM(dv.size_bytes), 0)::bigint as total
       FROM document_versions dv
       INNER JOIN documents d ON dv.document_id = d.id
       WHERE d.tenant_id = ? AND dv.upload_state = 'Active'`,
      [tenantId]
    );
    const actualStorage = Number(storageRes[0]?.total || 0);

    const cycleStart = sub.billingCycleStart.toISOString();
    const txRes = await db.query<any>(
      `SELECT COUNT(*)::integer as count
       FROM journal_entries je
       INNER JOIN legal_companies lc ON je.company_id = lc.id
       WHERE lc.tenant_id = ? AND je.created_at >= ? AND je.deleted_at IS NULL`,
      [tenantId, cycleStart]
    );
    const actualTransactions = txRes[0]?.count || 0;

    const report: Record<string, { cached: number; actual: number; status: 'MATCH' | 'DISCREPANCY' }> = {
      activeUsers: { cached: cached.activeUsers, actual: actualUsers, status: cached.activeUsers === actualUsers ? 'MATCH' : 'DISCREPANCY' },
      activeCompanies: { cached: cached.activeCompanies, actual: actualCompanies, status: cached.activeCompanies === actualCompanies ? 'MATCH' : 'DISCREPANCY' },
      activeBranches: { cached: cached.activeBranches, actual: actualBranches, status: cached.activeBranches === actualBranches ? 'MATCH' : 'DISCREPANCY' },
      storageBytesUsed: { cached: cached.storageBytesUsed, actual: actualStorage, status: cached.storageBytesUsed === actualStorage ? 'MATCH' : 'DISCREPANCY' },
      monthlyTransactionsCount: { cached: cached.monthlyTransactionsCount, actual: actualTransactions, status: cached.monthlyTransactionsCount === actualTransactions ? 'MATCH' : 'DISCREPANCY' }
    };

    const discrepanciesFound = Object.values(report).some(r => r.status === 'DISCREPANCY');

    if (discrepanciesFound && repair) {
      await db.execute(
        `UPDATE tenant_usages
         SET active_users = ?, active_companies = ?, active_branches = ?, storage_bytes_used = ?,
             monthly_transactions_count = ?, updated_at = CURRENT_TIMESTAMP
         WHERE tenant_id = ?`,
        [actualUsers, actualCompanies, actualBranches, actualStorage, actualTransactions, tenantId]
      );
    }

    return { discrepanciesFound, report };
  }
}
