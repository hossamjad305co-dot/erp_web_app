import { Pool, PoolClient } from 'pg';
import { DbService } from './db-interface';
import fs from 'fs';
import path from 'path';

// Module-level pool reference to share the connection pool across request instances
let globalPool: Pool | null = null;

export class PostgresDbService implements DbService {
  private clientForTransaction: PoolClient | null = null;

  async initialize(): Promise<void> {
    if (globalPool) return;

    globalPool = new Pool({
      connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/erp',
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined,
      // Optimized for Serverless (Vercel):
      // Limits maximum open connections per serverless container instance.
      max: process.env.NODE_ENV === 'production' ? 2 : 10,
      idleTimeoutMillis: 10000, // close idle connections after 10 seconds to free them up
    });
  }

  private getPool(): Pool {
    if (!globalPool) {
      throw new Error('Database pool not initialized. Call initialize() first.');
    }
    return globalPool;
  }

  // Translates SQLite dialect to standard PostgreSQL dialect and formats placeholders
  private convertSql(sql: string): string {
    let pgSql = sql;

    // 1. DDL Conversion
    pgSql = pgSql.replace(/INTEGER\s+PRIMARY\s+KEY\s+AUTOINCREMENT/gi, 'SERIAL PRIMARY KEY');
    pgSql = pgSql.replace(/DATETIME/gi, 'TIMESTAMP');

    // 2. strftime('%Y-%m', column) -> to_char(column, 'YYYY-MM') (cast parameters if present)
    pgSql = pgSql.replace(/strftime\s*\(\s*['"]%Y-%m['"]\s*,\s*([^)]+)\)/gi, (match, arg) => {
      const formattedArg = arg.trim() === '?' ? 'CAST(? AS TIMESTAMP)' : arg;
      return `to_char(${formattedArg}, 'YYYY-MM')`;
    });

    // 3. DATE(column) -> CAST(column AS DATE)
    pgSql = pgSql.replace(/DATE\s*\(\s*([^)]+)\)/gi, "CAST($1 AS DATE)");

    // 4. LIKE -> ILIKE (case-insensitivity)
    pgSql = pgSql.replace(/\bLIKE\b/gi, 'ILIKE');

    // 5. Converts ? placeholders to $1, $2 style placeholders
    let index = 1;
    pgSql = pgSql.replace(/\?/g, () => `$${index++}`);

    // 6. Auto-append RETURNING * to INSERT statements if not already present
    if (pgSql.trim().toUpperCase().startsWith('INSERT ')) {
      let trimmed = pgSql.trim();
      if (!trimmed.toUpperCase().includes(' RETURNING ')) {
        if (trimmed.endsWith(';')) {
          trimmed = trimmed.slice(0, -1);
        }
        pgSql = trimmed + ' RETURNING *;';
      }
    }

    return pgSql;
  }

  async query<T>(sql: string, params: any[] = []): Promise<T[]> {
    const pgSql = this.convertSql(sql);
    const client = this.clientForTransaction || this.getPool();
    const result = await client.query(pgSql, params);
    
    // In pg, return rows as camelCase or exact columns. We return result.rows directly.
    return result.rows as T[];
  }

  async execute(sql: string, params: any[] = []): Promise<{ lastID?: number | string; rowsAffected: number }> {
    const pgSql = this.convertSql(sql);
    const client = this.clientForTransaction || this.getPool();
    const result = await client.query(pgSql, params);
    
    // Handle row count.
    const rowsAffected = result.rowCount ?? 0;
    
    // If it is an INSERT statement and returns a row, we can return the ID.
    // In PostgreSQL, returning IDs typically requires a RETURNING clause.
    // We try to extract id if returned.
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
    if (this.clientForTransaction) return;
    this.clientForTransaction = await this.getPool().connect();
    await this.clientForTransaction.query('BEGIN;');
  }

  async commit(): Promise<void> {
    if (!this.clientForTransaction) return;
    try {
      await this.clientForTransaction.query('COMMIT;');
    } finally {
      this.clientForTransaction.release();
      this.clientForTransaction = null;
    }
  }

  async rollback(): Promise<void> {
    if (!this.clientForTransaction) return;
    try {
      await this.clientForTransaction.query('ROLLBACK;');
    } finally {
      this.clientForTransaction.release();
      this.clientForTransaction = null;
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

