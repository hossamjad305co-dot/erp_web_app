import { Pool, PoolClient } from 'pg';
import { DbService } from './db-interface';
import fs from 'fs';
import path from 'path';

// Module-level pool reference to share the connection pool across request instances
let globalPool: Pool | null = null;

// Cache for prepared standard SQL query strings to bypass regex replacements
const sqlCache = new Map<string, string>();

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
      // Optimized for Serverless (Vercel) to prevent connection count crashes on Supabase free tier (max 15 connections total)
      max: process.env.NODE_ENV === 'production' ? 2 : 10,
      // 5 seconds connection acquisition timeout to fail-fast instead of hanging Vercel
      connectionTimeoutMillis: 5000,
      // 1 second idle timeout to release connections back to Supabase pooler quickly
      idleTimeoutMillis: 1000,
      // 10 seconds query timeout to prevent hanging queries
      statement_timeout: 10000,
    });
  }

  private getPool(): Pool {
    if (!globalPool) {
      throw new Error('Database pool not initialized. Call initialize() first.');
    }
    return globalPool;
  }

  async query<T>(sql: string, params: unknown[] = [], txClient?: any): Promise<T[]> {
    const pgSql = prepareSql(sql);
    const client = txClient || this.clientForTransaction || this.getPool();
    const result = await client.query(pgSql, params);
    
    // In pg, return rows as camelCase or exact columns. We return result.rows directly.
    return result.rows as T[];
  }

  async execute(sql: string, params: unknown[] = [], txClient?: any): Promise<{ lastID?: number | string; rowsAffected: number }> {
    let pgSql = prepareSql(sql);
    
    // Automatically append RETURNING * for INSERT statements to capture the created ID/primary key in PostgreSQL
    const trimmedSql = pgSql.trim();
    const isInsert = /^insert\s+into/i.test(trimmedSql);
    const hasReturning = /returning/i.test(trimmedSql);
    
    if (isInsert && !hasReturning) {
      const cleanSql = trimmedSql.replace(/;$/, '');
      pgSql = `${cleanSql} RETURNING *;`;
    }

    const client = txClient || this.clientForTransaction || this.getPool();
    const result = await client.query(pgSql, params);
    
    // Handle row count.
    const rowsAffected = result.rowCount ?? 0;
    
    // If it is an INSERT statement and returns a row, we can return the ID.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const row = result.rows && (result.rows[0] as any);
    const lastID = row 
      ? (row.id ?? row.account_code ?? row.role ?? row.currency_code ?? row.invoice_no ?? row.journal_id ?? row.voucher_no ?? row.return_no ?? row.name) 
      : undefined;

    return {
      lastID,
      rowsAffected,
    };
  }

  async beginTransaction(): Promise<void> {
    this.transactionDepth++;
    if (this.clientForTransaction) return;
    this.clientForTransaction = await this.getPool().connect();
    await this.clientForTransaction.query('BEGIN;');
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
      this.clientForTransaction.release();
      this.clientForTransaction = null;
    }
  }

  async rollback(): Promise<void> {
    this.transactionDepth = 0;
    if (!this.clientForTransaction) return;
    try {
      await this.clientForTransaction.query('ROLLBACK;');
    } finally {
      this.clientForTransaction.release();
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
        this.clientForTransaction.release();
        this.clientForTransaction = null;
      }
    }
  }

  async runInTransaction<T>(work: (db: DbService) => Promise<T>): Promise<T> {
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
    const backupDir = path.join(process.cwd(), 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${backupName}_pg_${timestamp}.json`;
    const backupPath = path.join(backupDir, filename);

    // List of tables to dump in dependency order
    const tables = [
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
      'print_logs',
      'draft_invoices',
      'draft_invoice_items',
      'expense_categories',
      'recurring_expenses',
      'employees',
      'employee_advances',
      'payroll_runs',
      'payroll_items',
      'fixed_assets',
      'asset_depreciation_schedule',
      'asset_transactions',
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
      'backups'
    ];

    const dataDump: Record<string, any[]> = {};
    for (const table of tables) {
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
    if (!fs.existsSync(backupFilePath)) {
      throw new Error(`Backup file not found at ${backupFilePath}`);
    }

    const fileContent = await fs.promises.readFile(backupFilePath, 'utf8');
    const dataDump = JSON.parse(fileContent);

    // List of tables to restore in dependency order
    const tables = [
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
      'print_logs',
      'draft_invoices',
      'draft_invoice_items',
      'expense_categories',
      'recurring_expenses',
      'employees',
      'employee_advances',
      'payroll_runs',
      'payroll_items',
      'fixed_assets',
      'asset_depreciation_schedule',
      'asset_transactions',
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
      'backups'
    ];

    await this.beginTransaction();
    try {
      // Truncate tables in reverse dependency order to avoid constraint issues
      for (const table of [...tables].reverse()) {
        await this.execute(`TRUNCATE TABLE ${table} CASCADE;`);
      }

      // Re-insert data from backup in forward dependency order (parents before children)
      for (const table of tables) {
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

