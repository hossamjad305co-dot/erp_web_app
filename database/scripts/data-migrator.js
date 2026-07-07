// database/scripts/data-migrator.js
const { open } = require('sqlite');
const sqlite3 = require('sqlite3');
const { Client } = require('pg');
const path = require('path');
const fs = require('fs');

// Path to SQLite databases in root
const sqliteDbPath = path.join(process.cwd(), 'erp_new.db');
const altSqliteDbPath = path.join(process.cwd(), 'erp.db');
const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/erp';

// Tables in topological dependency order
const tablesOrder = [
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
  'backups'
];

async function migrate() {
  console.log('Initiating SQLite to PostgreSQL data migration...');

  // 1. Identify which SQLite database file to use
  let activeSqlitePath = sqliteDbPath;
  if (!fs.existsSync(activeSqlitePath)) {
    if (fs.existsSync(altSqliteDbPath)) {
      activeSqlitePath = altSqliteDbPath;
    } else {
      console.warn('No active SQLite database file (erp_new.db or erp.db) was found. Migration will exit.');
      return;
    }
  }
  console.log(`Reading source SQLite database from: ${activeSqlitePath}`);

  // 2. Initialize database connections
  const sqliteDb = await open({
    filename: activeSqlitePath,
    driver: sqlite3.Database
  });

  const pgClient = new Client({ connectionString });
  await pgClient.connect();
  console.log('Connected to target PostgreSQL database.');

  try {
    // 3. Clear existing target tables in reverse order
    console.log('Clearing target PostgreSQL database tables...');
    for (let i = tablesOrder.length - 1; i >= 0; i--) {
      const table = tablesOrder[i];
      await pgClient.query(`TRUNCATE TABLE ${table} CASCADE;`);
    }

    // 4. Migrate data table by table
    for (const table of tablesOrder) {
      console.log(`Migrating table: ${table}...`);
      
      // Check if table exists in source SQLite db
      const tableCheck = await sqliteDb.get(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`, [table]);
      if (!tableCheck) {
        console.log(`Table ${table} does not exist in SQLite source. Skipping.`);
        continue;
      }

      // Get target PostgreSQL columns
      const pgColsRes = await pgClient.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = $1
      `, [table]);
      const pgCols = pgColsRes.rows.map(r => r.column_name);

      // Fetch all rows
      const rows = await sqliteDb.all(`SELECT * FROM ${table}`);
      if (rows.length === 0) {
        console.log(`Table ${table} is empty in SQLite. Skipping.`);
        continue;
      }

      // Filter columns to only keep those that exist in Postgres
      const columns = Object.keys(rows[0]).filter(col => pgCols.includes(col));
      const columnNames = columns.join(', ');
      
      // Setup placeholders: $1, $2, etc.
      const placeholders = columns.map((_, idx) => `$${idx + 1}`).join(', ');
      const query = `INSERT INTO ${table} (${columnNames}) VALUES (${placeholders});`;

      await pgClient.query('BEGIN;');
      try {
        for (const row of rows) {
          const values = columns.map(col => row[col]);
          await pgClient.query(query, values);
        }
        await pgClient.query('COMMIT;');
        console.log(`Successfully migrated ${rows.length} rows for table: ${table}`);
      } catch (insertErr) {
        await pgClient.query('ROLLBACK;');
        console.error(`Error migrating table ${table}:`, insertErr);
        throw insertErr;
      }

      // 5. Reset primary key sequence for SERIAL columns
      try {
        const hasIdSeq = await pgClient.query(`
          SELECT pg_get_serial_sequence($1, 'id') as seq;
        `, [table]);
        if (hasIdSeq.rows.length > 0 && hasIdSeq.rows[0].seq) {
          await pgClient.query(`
            SELECT setval(pg_get_serial_sequence($1, 'id'), coalesce(max(id), 1)) FROM ${table};
          `, [table]);
        }
      } catch (seqErr) {
        // Skip tables without id column or sequence
      }
    }

    // 6. Validate Row Counts
    console.log('\n--- Row Count Validation Report ---');
    let hasValidationError = false;
    for (const table of tablesOrder) {
      const sqliteCheck = await sqliteDb.get(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`, [table]);
      if (!sqliteCheck) continue;

      const sqliteCountRow = await sqliteDb.get(`SELECT COUNT(*) as cnt FROM ${table}`);
      const pgCountRow = await pgClient.query(`SELECT COUNT(*) as cnt FROM ${table}`);
      const sqliteCount = sqliteCountRow.cnt;
      const pgCount = parseInt(pgCountRow.rows[0].cnt, 10);

      const statusStr = sqliteCount === pgCount ? 'MATCHED ✓' : 'MISMATCHED ✗';
      console.log(`Table ${table.padEnd(30)} | SQLite: ${sqliteCount.toString().padStart(6)} | Postgres: ${pgCount.toString().padStart(6)} | ${statusStr}`);
      if (sqliteCount !== pgCount) {
        hasValidationError = true;
      }
    }

    if (hasValidationError) {
      console.error('\nWarning: Some table row counts do not match!');
    } else {
      console.log('\nAll tables row count validation passed successfully.');
    }

  } catch (err) {
    console.error('Data migration aborted due to error:', err);
    process.exit(1);
  } finally {
    await pgClient.end();
    await sqliteDb.close();
    console.log('Migration processes finalized.');
  }
}

migrate();
