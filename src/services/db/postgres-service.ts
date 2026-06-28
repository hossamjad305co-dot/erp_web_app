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

    const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/erp';
    
    globalPool = new Pool({
      connectionString,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined,
      max: 20, // connection pooling limit
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });

    // Capture unexpected errors on idle pool clients
    globalPool.on('error', (err) => {
      console.error('Unexpected error on idle database client:', err);
    });

    // Verify connection immediately during startup (fail-fast)
    try {
      const client = await globalPool.connect();
      client.release();
    } catch (err: unknown) {
      globalPool = null;
      const errMsg = err instanceof Error ? err.message : String(err);
      throw new Error(`Failed to connect to PostgreSQL database: ${errMsg}. Please verify your DATABASE_URL config.`);
    }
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

    // 2. strftime('%Y-%m', column) -> to_char(CAST(column AS TIMESTAMP), 'YYYY-MM')
    // We cast to TIMESTAMP to ensure to_char works on placeholders and date strings
    pgSql = pgSql.replace(/strftime\s*\(\s*['"]%Y-%m['"]\s*,\s*([^)]+)\)/gi, "to_char(CAST($1 AS TIMESTAMP), 'YYYY-MM')");

    // 3. DATE(column) -> CAST(column AS DATE)
    pgSql = pgSql.replace(/DATE\s*\(\s*([^)]+)\)/gi, "CAST($1 AS DATE)");

    // 4. LIKE -> ILIKE (case-insensitivity)
    pgSql = pgSql.replace(/\bLIKE\b/gi, 'ILIKE');

    // 5. Converts ? placeholders to $1, $2 style placeholders
    let index = 1;
    pgSql = pgSql.replace(/\?/g, () => `$${index++}`);

    // 6. Ensure INSERT statements return inserted rows to populate lastID
    if (/^\s*INSERT\s+INTO/gi.test(pgSql) && !/RETURNING/gi.test(pgSql)) {
      pgSql += ' RETURNING *';
    }

    return pgSql;
  }

  async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const pgSql = this.convertSql(sql);
    const client = this.clientForTransaction || this.getPool();
    const result = await client.query(pgSql, params);
    return result.rows as T[];
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ lastID?: number | string; rowsAffected: number }> {
    const pgSql = this.convertSql(sql);
    const client = this.clientForTransaction || this.getPool();
    const result = await client.query(pgSql, params);
    
    const rowsAffected = result.rowCount ?? 0;
    
    // Extract generated ID or key from RETURNING clause result
    let lastID: number | string | undefined = undefined;
    if (result.rows && result.rows[0]) {
      const row = result.rows[0];
      if (row.id !== undefined) {
        lastID = row.id;
      } else {
        lastID = row.account_code || row.name || row.invoice_no || row.journal_id || row.return_no || row.voucher_no || row.role || row.currency_code || row.card_id;
      }
    }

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

    // List of tables to dump
    const tables = [
      'companies', 'users', 'roles', 'permissions', 'accounts', 'products',
      'customers', 'suppliers', 'sales_invoices', 'sales_invoice_items',
      'purchase_invoices', 'purchase_invoice_items', 'inventory_movements',
      'cashbox_transactions', 'expenses', 'journal_entries', 'journal_entry_lines',
      'currencies', 'settings', 'attachments', 'user_dashboard_settings'
    ];

    const dataDump: Record<string, unknown[]> = {};
    for (const table of tables) {
      try {
        const rows = await this.query<unknown>(`SELECT * FROM ${table}`);
        dataDump[table] = rows;
      } catch {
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
        const rows = dataDump[table] as Record<string, unknown>[];
        if (!rows || rows.length === 0) continue;

        for (const row of rows) {
          const keys = Object.keys(row);
          const values = Object.values(row);
          const placeholders = keys.map(() => '?').join(', ');
          const sql = `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders});`;
          await this.execute(sql, values);
        }
      }

      // Reset all serial sequences to avoid duplicate keys after restore
      const seqRows = await this.query<{ table_name: string; column_name: string }>(`
        SELECT t.table_name, c.column_name 
        FROM information_schema.tables t
        JOIN information_schema.columns c ON t.table_name = c.table_name
        WHERE t.table_schema = 'public' 
          AND c.column_default LIKE 'nextval%'
      `);
      for (const seqRow of seqRows) {
        try {
          await this.query(`
            SELECT setval(
              pg_get_serial_sequence('${seqRow.table_name}', '${seqRow.column_name}'), 
              COALESCE((SELECT MAX(${seqRow.column_name}) FROM ${seqRow.table_name}), 1)
            )
          `);
        } catch (seqErr) {
          console.error(`Failed to reset sequence for ${seqRow.table_name}.${seqRow.column_name}:`, seqErr);
        }
      }

      await this.commit();
    } catch (err) {
      await this.rollback();
      throw err;
    }
  }
}
