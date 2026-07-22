import { Pool, PoolClient, types } from 'pg';
types.setTypeParser(types.builtins.TIMESTAMP, str => new Date(str + 'Z'));
import { DbService } from './db-interface';
import fs from 'fs';
import path from 'path';
import { assertApplicationWritesAllowed } from '../maintenance/core';
import { getActiveContext, contextStorage } from '../context-store';

// Module-level pool reference to share the connection pool across request instances
let globalPool: Pool | null = null;

export async function getClient(): Promise<PoolClient> {
  if (!globalPool) {
    const connectionString = (process.env.DATABASE_URL || '').replace(/\?sslmode=require$/, '');
    globalPool = new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false },
      max: 10,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 2000,
    });
  }
  return await globalPool.connect();
}

export async function executeQuery(sql: string, params: any[] = []): Promise<any> {
  const client = await getClient();
  try {
    return await client.query(sql, params);
  } finally {
    client.release();
  }
}

// Cache for prepared standard SQL query strings to bypass regex replacements
const sqlCache = new Map<string, string>();

const BACKUP_TABLES = [
  'companies',
  'roles',
  'users',
  'permissions',
  'currencies',
  'accounts',
  'products',
  'customers',
  'suppliers',
  'settings',
  'notifications',
  'audit_logs',
  'audit_trail_logs',
  'print_logs',
  'report_favorites',
  'report_saved_filters',
  'report_saved_layouts',
  'report_templates',
  'report_schedules',
  'report_custom_definitions',
  'report_pivot_definitions',
  'report_background_jobs',
  'report_materialized_cache',
  'report_audit_logs',
  'draft_invoices',
  'draft_invoice_items',
  'expense_categories',
  'recurring_expenses',
  'employees',
  'employee_attendance',
  'salary_payments',
  'employee_advances',
  'payroll_runs',
  'payroll_items',
  'fixed_assets',
  'asset_depreciation_schedule',
  'asset_transactions',
  'bom_formulas',
  'bom_items',
  'manufacturing_operations',
  'restaurant_orders',
  'restaurant_order_items',
  'waste_transactions',
  'sales_invoices',
  'sales_invoice_items',
  'purchase_invoices',
  'purchase_invoice_items',
  'inventory_movements',
  'cashbox_transactions',
  'expenses',
  'journal_entries',
  'journal_entry_lines',
  'attachments',
  'user_dashboard_settings',
  'sales_returns',
  'sales_return_items',
  'purchase_returns',
  'purchase_return_items',
  'deleted_records',
  'backups',
] as const;

function prepareSql(sql: string): string {
  const cached = sqlCache.get(sql);
  if (cached) return cached;

  let index = 1;
  const pgSql = sql.replace(/\?/g, () => `$${index++}`);
  sqlCache.set(sql, pgSql);
  return pgSql;
}

export class PostgresDbService implements DbService {
  private clientForTransaction: PoolClient | null = null;
  private transactionDepth = 0;

  async initialize(): Promise<void> {
    if (globalPool) return;

    let connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/erp';

    // Clean SSL query parameters from connection string to prevent pg from overriding our ssl config object
    const hasSslParam = connectionString.includes('sslmode') || connectionString.includes('sslcert') || connectionString.includes('sslkey') || connectionString.includes('sslrootcert');
    if (hasSslParam) {
      connectionString = connectionString.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
    }

    globalPool = new Pool({
      connectionString,
      ssl: process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'development' || hasSslParam
        ? { rejectUnauthorized: false }
        : undefined,
      // Optimized for Serverless (Vercel) and Supabase PgBouncer pooler (port 6543)
      max: 10,
      // 5 seconds connection acquisition timeout to fail-fast
      connectionTimeoutMillis: 5000,
      // 2 seconds idle timeout to aggressively return connections to pooler
      idleTimeoutMillis: 2000,
      // Recycle connection after 7500 queries to prevent leaks
      maxUses: 7500,
      // Enable TCP keep-alive
      keepAlive: true,
      // 10 seconds statement timeout
      statement_timeout: 10000,
    });
  }

  private getPool(): Pool {
    if (!globalPool) {
      throw new Error('Database pool not initialized. Call initialize() first.');
    }
    return globalPool;
  }

  private async applyContext(client: any, context: any): Promise<void> {
    if (!client || typeof client.query !== 'function') return;
    if (client.__contextApplied) return;

    const tenant = context.tenantId || '';
    const company = context.companyId ? String(context.companyId) : '';
    const user = context.userId ? String(context.userId) : '';
    const branch = context.branchId ? String(context.branchId) : '';
    const warehouse = context.warehouseId ? String(context.warehouseId) : '';
    const fiscalYear = context.fiscalYearId ? String(context.fiscalYearId) : '';
    const isSupport = context.isSupportImpersonating ? 'true' : 'false';

    const res = await client.query(`
      SELECT
        set_config('app.current_tenant_id', $1, true),
        set_config('app.current_company_id', $2, true),
        set_config('app.current_user_id', $3, true),
        set_config('app.current_branch_id', $4, true),
        set_config('app.current_warehouse_id', $5, true),
        set_config('app.current_fiscal_year_id', $6, true),
        set_config('app.is_support_impersonating', $7, true),
        current_setting('app.current_tenant_id', true) AS tenant,
        current_setting('app.current_company_id', true) AS company
    `, [tenant, company, user, branch, warehouse, fiscalYear, isSupport]);

    if (res.rows[0].tenant !== tenant || res.rows[0].company !== company) {
      throw new Error('Database context validation failed.');
    }

    client.__contextApplied = true;
  }

  private rewriteQueryIfImpersonating(sql: string, context: any): string {
    if (context && context.isSupportImpersonating) {
      let rewritten = sql;
      rewritten = rewritten.replace(/\bjournal_entry_lines\b/gi, 'masked_journal_entry_lines');
      rewritten = rewritten.replace(/\baccounts\b/gi, 'masked_accounts');
      rewritten = rewritten.replace(/\bsales_invoices\b/gi, 'masked_sales_invoices');
      rewritten = rewritten.replace(/\bpurchase_invoices\b/gi, 'masked_purchase_invoices');
      rewritten = rewritten.replace(/\bsalary_payments\b/gi, 'masked_salary_payments');
      rewritten = rewritten.replace(/\bfixed_assets\b/gi, 'masked_fixed_assets');
      rewritten = rewritten.replace(/\binventory_movements\b/gi, 'masked_inventory_movements');
      rewritten = rewritten.replace(/\bcashbox_transactions\b/gi, 'masked_cashbox_transactions');
      rewritten = rewritten.replace(/\bexpenses\b/gi, 'masked_expenses');
      return rewritten;
    }
    return sql;
  }

  async query<T>(sql: string, params: unknown[] = [], txClient?: any): Promise<T[]> {
    const context = getActiveContext();
    const rewrittenSql = this.rewriteQueryIfImpersonating(sql, context);
    const pgSql = prepareSql(rewrittenSql);
    const rawClient = txClient || this.clientForTransaction || (context && (context as any).txClient);
    const client = (rawClient && typeof rawClient.query === 'function') ? rawClient : null;

    if (client) {
      if (context) {
        await this.applyContext(client, context);
      }
      const result = await client.query(pgSql, params);
      return result.rows as T[];
    }

    const pool = this.getPool();
    const conn = await pool.connect();
    try {
      await conn.query('BEGIN;');
      if (context) {
        await this.applyContext(conn, context);
      }
      const result = await conn.query(pgSql, params);
      await conn.query('COMMIT;');
      return result.rows as T[];
    } catch (err) {
      await conn.query('ROLLBACK;');
      throw err;
    } finally {
      delete (conn as any).__contextApplied;
      conn.release();
    }
  }

  async execute(sql: string, params: unknown[] = [], txClient?: any): Promise<{ lastID?: number | string; rowsAffected: number }> {
    assertApplicationWritesAllowed();
    const context = getActiveContext();
    const rewrittenSql = this.rewriteQueryIfImpersonating(sql, context);
    let pgSql = prepareSql(rewrittenSql);
    const trimmedSql = pgSql.trim();
    const isInsert = /^insert\s+into/i.test(trimmedSql);
    const hasReturning = /returning/i.test(trimmedSql);

    if (isInsert && !hasReturning) {
      const cleanSql = trimmedSql.replace(/;$/, '');
      pgSql = `${cleanSql} RETURNING *;`;
    }

    const rawClient = txClient || this.clientForTransaction || (context && (context as any).txClient);
    const client = (rawClient && typeof rawClient.query === 'function') ? rawClient : null;

    // Helper functions for pre-check and post-sync (invokes canonical Phase 5 SubscriptionService)
    const getCanonicalSubscriptionService = () => {
      try {
        const mod = require('../subscription-service');
        const svc = mod.SubscriptionService || (mod.default && mod.default.SubscriptionService ? mod.default.SubscriptionService : mod.default) || mod;
        if (svc && typeof svc.getTenantSubscription === 'function') {
          return svc;
        }
        return null;
      } catch (e) {
        return null;
      }
    };

    const preExecuteQuotaCheck = async (pgConn: any, queryStr: string, activeCtx: any) => {
      if (!activeCtx || !activeCtx.tenantId) return;
      const trimmed = queryStr.trim().toLowerCase();
      const isByp = trimmed.includes('tenant_usages') ||
                    trimmed.includes('tenant_subscriptions') ||
                    trimmed.includes('metering_logs') ||
                    trimmed.includes('subscription_plans');
      if (isByp) return;

      const subService = getCanonicalSubscriptionService();

      // 1. Canonical Subscription Active Check (Fail-closed for all mutations!)
      let isActive = true;
      if (subService && typeof subService.isSubscriptionActive === 'function') {
        isActive = await subService.isSubscriptionActive(activeCtx.tenantId);
      } else {
        const subRes = await pgConn.query(
          "SELECT status, billing_cycle_end FROM tenant_subscriptions WHERE tenant_id = $1",
          [activeCtx.tenantId]
        );
        if (subRes.rows.length > 0) {
          const s = subRes.rows[0];
          if (['suspended', 'canceled'].includes(s.status)) isActive = false;
        }
      }
      if (!isActive) {
        throw new Error('SUBSCRIPTION_INACTIVE: Tenant subscription is inactive or suspended.');
      }

      // 2. Canonical Entitlement Check for advanced tables
      const isIns = trimmed.startsWith('insert into');
      if (isIns) {
        const advancedTables = [
          'warehouses', 'fixed_assets', 'asset_depreciation_schedule', 'asset_transactions',
          'bom_formulas', 'bom_items', 'manufacturing_operations',
          'employees', 'employee_attendance', 'salary_payments', 'employee_advances', 'payroll_runs', 'payroll_items'
        ];
        const targetsAdvanced = advancedTables.some(t => trimmed.includes(t));
        if (targetsAdvanced && subService && typeof subService.getTenantSubscription === 'function') {
          const sub = await subService.getTenantSubscription(activeCtx.tenantId);
          if (sub && sub.plan && !sub.plan.allowAdvancedFeatures) {
            throw new Error(`ENTITLEMENT_EXCEEDED: Advanced features (such as multi-warehouse, HR/payroll, fixed assets, or manufacturing) are not allowed under the current plan: ${sub.planCode}`);
          }
        }

        // 3. Canonical Quota check with robust fallback
        if (subService && typeof subService.checkQuota === 'function') {
          if (trimmed.includes('tenant_memberships')) {
            await subService.checkQuota(activeCtx.tenantId, 'users', 1);
          } else if (trimmed.includes('legal_companies')) {
            await subService.checkQuota(activeCtx.tenantId, 'companies', 1);
          } else if (trimmed.includes('branches')) {
            await subService.checkQuota(activeCtx.tenantId, 'branches', 1);
          } else if (trimmed.includes('journal_entries')) {
            await subService.checkQuota(activeCtx.tenantId, 'transactions', 1);
          }
        } else {
          const planRes = await pgConn.query(
            `SELECT p.max_users, p.max_companies, p.max_branches, p.max_storage_bytes, p.max_monthly_transactions, u.active_users, u.active_companies, u.active_branches, u.storage_bytes_used, u.monthly_transactions_count
             FROM tenant_subscriptions s
             JOIN subscription_plans p ON s.plan_code = p.code
             JOIN tenant_usages u ON s.tenant_id = u.tenant_id
             WHERE s.tenant_id = $1`,
            [activeCtx.tenantId]
          );
          if (planRes.rows.length > 0) {
            const row = planRes.rows[0];
            if (trimmed.includes('tenant_memberships') && Number(row.active_users) + 1 > Number(row.max_users)) {
              throw new Error(`QUOTA_EXCEEDED: Active user limit exceeded. Allowed: ${row.max_users}, Current: ${row.active_users}`);
            }
            if (trimmed.includes('legal_companies') && Number(row.active_companies) + 1 > Number(row.max_companies)) {
              throw new Error(`QUOTA_EXCEEDED: Company limit exceeded. Allowed: ${row.max_companies}, Current: ${row.active_companies}`);
            }
            if (trimmed.includes('branches') && Number(row.active_branches) + 1 > Number(row.max_branches)) {
              throw new Error(`QUOTA_EXCEEDED: Branch limit exceeded. Allowed: ${row.max_branches}, Current: ${row.active_branches}`);
            }
            if (trimmed.includes('journal_entries') && Number(row.monthly_transactions_count) + 1 > Number(row.max_monthly_transactions)) {
              throw new Error(`QUOTA_EXCEEDED: Monthly transaction limit exceeded. Allowed: ${row.max_monthly_transactions}, Current: ${row.monthly_transactions_count}`);
            }
          }
        }
      }
    };

    const postExecuteUsageSync = async (pgConn: any, queryStr: string, activeCtx: any) => {
      if (!activeCtx || !activeCtx.tenantId) return;
      const trimmed = queryStr.trim().toLowerCase();
      const isByp = trimmed.includes('tenant_usages') ||
                    trimmed.includes('tenant_subscriptions') ||
                    trimmed.includes('metering_logs') ||
                    trimmed.includes('subscription_plans');
      if (isByp) return;

      const subService = getCanonicalSubscriptionService();
      const targetsTransactions = trimmed.includes('journal_entries') && trimmed.startsWith('insert into');
      if (targetsTransactions && subService && typeof subService.logUsageEvent === 'function') {
        try {
          await subService.logUsageEvent(activeCtx.tenantId, 'transaction', 1, 'Automated meter log from DB service execute');
        } catch (err: any) {
          console.error(`[POSTGRES-SERVICE METERING WARN] Failed to log usage event: ${err.message}`);
        }
      }
    };

    if (client) {
      if (context) {
        await this.applyContext(client, context);
      }
      await preExecuteQuotaCheck(client, pgSql, context);
      const result = await client.query(pgSql, params);
      const rowsAffected = result.rowCount ?? 0;
      const row = result.rows && (result.rows[0] as any);
      const lastID = row
        ? (row.id ?? row.account_code ?? row.role ?? row.currency_code ?? row.invoice_no ?? row.journal_id ?? row.voucher_no ?? row.return_no ?? row.name)
        : undefined;
      await postExecuteUsageSync(client, pgSql, context);
      return { lastID, rowsAffected };
    }

    const pool = this.getPool();
    const conn = await pool.connect();
    const activeCtx = getActiveContext() || {};
    const txCtx = Object.assign({}, activeCtx, { txClient: conn });

    return await contextStorage.run(txCtx as any, async () => {
      try {
        await conn.query('BEGIN;');
        await this.applyContext(conn, txCtx);
        await preExecuteQuotaCheck(conn, pgSql, txCtx);
        const result = await conn.query(pgSql, params);
        await conn.query('COMMIT;');
        const rowsAffected = result.rowCount ?? 0;
        const row = result.rows && (result.rows[0] as any);
        const lastID = row
          ? (row.id ?? row.account_code ?? row.role ?? row.currency_code ?? row.invoice_no ?? row.journal_id ?? row.voucher_no ?? row.return_no ?? row.name)
          : undefined;
        await postExecuteUsageSync(conn, pgSql, txCtx);
        return { lastID, rowsAffected };
      } catch (err) {
        await conn.query('ROLLBACK;');
        throw err;
      } finally {
        delete (conn as any).__contextApplied;
        conn.release();
      }
    });
  }

  async beginTransaction(): Promise<void> {
    assertApplicationWritesAllowed();
    this.transactionDepth++;
    if (this.clientForTransaction) return;
    this.clientForTransaction = await this.getPool().connect();
    await this.clientForTransaction.query('BEGIN;');

    const context = getActiveContext();
    if (context) {
      await this.applyContext(this.clientForTransaction, context);
    }
  }

  async commit(): Promise<void> {
    if (this.transactionDepth > 0) {
      this.transactionDepth--;
    }
    if (this.transactionDepth > 0) return;
    if (!this.clientForTransaction) return;
    try {
      await this.clientForTransaction.query('COMMIT;');
    } finally {
      if (this.clientForTransaction) {
        delete (this.clientForTransaction as any).__contextApplied;
        this.clientForTransaction.release();
      }
      this.clientForTransaction = null;
    }
  }

  async rollback(): Promise<void> {
    this.transactionDepth = 0;
    if (!this.clientForTransaction) return;
    try {
      await this.clientForTransaction.query('ROLLBACK;');
    } finally {
      if (this.clientForTransaction) {
        delete (this.clientForTransaction as any).__contextApplied;
        this.clientForTransaction.release();
      }
      this.clientForTransaction = null;
    }
  }

  async cleanupTransaction(): Promise<void> {
    this.transactionDepth = 0;
    if (this.clientForTransaction) {
      try {
        await this.clientForTransaction.query('ROLLBACK;');
      } catch (err) {
        // ignore
      } finally {
        delete (this.clientForTransaction as any).__contextApplied;
        this.clientForTransaction.release();
        this.clientForTransaction = null;
      }
    }
  }

  async runInTransaction<T>(work: (db: DbService) => Promise<T>): Promise<T> {
    assertApplicationWritesAllowed();
    await this.beginTransaction();
    try {
      const result = await work(this);
      await this.commit();
      return result;
    } catch (err) {
      await this.rollback();
      throw err;
    }
  }

  async backup(backupName: string): Promise<string> {
    assertApplicationWritesAllowed();
    const context = getActiveContext();
    if (context && context.tenantId) {
      throw new Error('Platform-wide database backup/restore cannot be executed within a tenant context.');
    }
    const backupDir = path.join(process.cwd(), 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${backupName}_pg_${timestamp}.json`;
    const backupPath = path.join(backupDir, filename);

    const dataDump: Record<string, any[]> = {};
    for (const table of BACKUP_TABLES) {
      try {
        const rows = await this.query(`SELECT * FROM ${table}`);
        dataDump[table] = rows;
      } catch (err) {
        // Skip tables that don't exist yet
        dataDump[table] = [];
      }
    }

    await fs.promises.writeFile(backupPath, JSON.stringify(dataDump, null, 2), 'utf8');
    return backupPath;
  }

  async restore(backupFilePath: string): Promise<void> {
    assertApplicationWritesAllowed();
    const context = getActiveContext();
    if (context && context.tenantId) {
      throw new Error('Platform-wide database backup/restore cannot be executed within a tenant context.');
    }
    if (!fs.existsSync(backupFilePath)) {
      throw new Error(`Backup file not found at ${backupFilePath}`);
    }

    const fileContent = await fs.promises.readFile(backupFilePath, 'utf8');
    const dataDump = JSON.parse(fileContent);

    await this.beginTransaction();
    try {
      // Truncate tables in reverse dependency order to avoid constraint issues
      for (const table of [...BACKUP_TABLES].reverse()) {
        await this.execute(`TRUNCATE TABLE ${table} CASCADE;`);
      }

      // Re-insert data from backup in forward dependency order (parents before children)
      for (const table of BACKUP_TABLES) {
        const rows = dataDump[table];
        if (!rows || rows.length === 0) continue;

        for (const row of rows) {
          const keys = Object.keys(row);
          const values = Object.values(row);
          const placeholders = keys.map(() => '?').join(', ');
          const sql = `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders});`;
          await this.execute(sql, values);
        }
      }

      // Synchronize all PostgreSQL serial sequences to match the maximum ID in each table
      await this.execute(`
        DO $$
        DECLARE
            r RECORD;
        BEGIN
            FOR r IN (
                SELECT table_name, column_name
                FROM information_schema.columns
                WHERE table_schema = 'public' AND column_default LIKE 'nextval%'
            ) LOOP
                IF pg_get_serial_sequence(r.table_name, r.column_name) IS NOT NULL THEN
                    EXECUTE 'SELECT setval(pg_get_serial_sequence(''' || r.table_name || ''', ''' || r.column_name || '''), COALESCE(MAX(' || r.column_name || '), 1)) FROM ' || r.table_name;
                END IF;
            END LOOP;
        END $$;
      `);

      await this.commit();
    } catch (err) {
      await this.rollback();
      throw err;
    }
  }
}

