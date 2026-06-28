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
    // Postgres backup typically uses pg_dump. In Next.js App router context, we can stub this 
    // or log database tables content as JSON file export. We will dump to a JSON file backup.
    const backupDir = path.join(process.cwd(), 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${backupName}_pg_${timestamp}.json`;
    const backupPath = path.join(backupDir, filename);

    // List of tables to dump
    const tables = [
      'companies', 'users', 'roles', 'permissions', 'accounts', 'products',
      'customers', 'suppliers', 'sales_invoices', 'sales_invoice_items',
      'purchase_invoices', 'purchase_invoice_items', 'inventory_movements',
      'cashbox_transactions', 'expenses', 'journal_entries', 'journal_entry_lines',
      'currencies', 'settings', 'attachments', 'user_dashboard_settings'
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

    await this.beginTransaction();
    try {
      // Disable triggers/constraints if possible, or truncate in reverse dependency order
      const tables = [
        'user_dashboard_settings', 'attachments', 'journal_entry_lines', 'journal_entries',
        'expenses', 'cashbox_transactions', 'inventory_movements', 'purchase_invoice_items',
        'purchase_invoices', 'sales_invoice_items', 'sales_invoices', 'suppliers',
        'customers', 'products', 'accounts', 'permissions', 'users', 'roles',
        'settings', 'currencies', 'companies'
      ];

      for (const table of tables) {
        await this.execute(`TRUNCATE TABLE ${table} CASCADE;`);
      }

      // Re-insert data from backup
      for (const table of tables.reverse()) {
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
      await this.commit();
    } catch (err) {
      await this.rollback();
      throw err;
    }
  }
}
