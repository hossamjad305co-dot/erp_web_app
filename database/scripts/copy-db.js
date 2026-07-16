// database/scripts/copy-db.js
require('dotenv').config();
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const connectionString = process.env.DATABASE_URL;

async function run() {
  console.log('--- INITIALIZING POSTGRES_PHASE2 DATABASE ---');

  if (!connectionString) {
    console.error('FATAL: DATABASE_URL is not set in environment or .env file.');
    process.exit(1);
  }

  // Parse connection string
  let connStr = connectionString;
  const hasSslParam = connStr.includes('sslmode') || connStr.includes('sslcert') || connStr.includes('sslkey') || connStr.includes('sslrootcert');
  if (hasSslParam) {
    connStr = connStr.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
  }

  const { URL } = require('url');
  const urlObj = new URL(connStr);
  
  const host = urlObj.hostname;
  const port = urlObj.port;
  const user = urlObj.username;
  const password = urlObj.password;
  const dbName = urlObj.pathname.replace(/^\//, '');

  // Target safety check
  if (!dbName) {
    console.error('Safety guard: Database name is missing');
    process.exit(1);
  }
  if (dbName !== 'postgres_phase2') {
    console.error(`Safety guard: Target database name is '${dbName}', expected strictly 'postgres_phase2'`);
    process.exit(1);
  }
  if (dbName === 'postgres' || dbName === 'postgres_test') {
    console.error('Safety guard: Database cannot be postgres or postgres_test');
    process.exit(1);
  }
  if (host !== 'aws-0-eu-west-1.pooler.supabase.com') {
    console.error(`Safety guard: Unexpected host name '${host}'`);
    process.exit(1);
  }
  if (!user.startsWith('postgres.virecinrnuhpbadrswjj')) {
    console.error(`Safety guard: Unexpected database user '${user}'`);
    process.exit(1);
  }

  const resetFlag = process.argv.includes('--reset-isolated-db=ALLOW_RESET_POSTGRES_PHASE2');

  // Connect to postgres_test to run CREATE/DROP DATABASE on postgres_phase2
  const adminClient = new Client({
    host,
    port,
    user,
    password,
    database: 'postgres_test',
    ssl: { rejectUnauthorized: false }
  });

  try {
    await adminClient.connect();
    console.log('Connected to admin client.');

    // Check if postgres_phase2 exists
    const checkDbRes = await adminClient.query("SELECT 1 FROM pg_database WHERE datname = 'postgres_phase2'");
    const dbExists = checkDbRes.rows.length > 0;

    if (dbExists && !resetFlag) {
      console.error("FATAL: Database postgres_phase2 already exists. Resetting is blocked unless the explicit flag --reset-isolated-db=ALLOW_RESET_POSTGRES_PHASE2 is supplied.");
      process.exit(1);
    }

    // Drop database first to ensure schema is clean
    try {
      await adminClient.query(`
        SELECT pg_terminate_backend(pg_stat_activity.pid)
        FROM pg_stat_activity
        WHERE pg_stat_activity.datname = 'postgres_phase2' AND pid <> pg_backend_pid();
      `);
      await adminClient.query('DROP DATABASE IF EXISTS postgres_phase2;');
      console.log('Dropped pre-existing database postgres_phase2.');
    } catch (dropErr) {
      console.log('Note: Drop database postgres_phase2 failed or did not exist:', dropErr.message);
      // Fallback: If drop database fails because it is in use, we can drop all tables in its public schema if resetFlag is passed
      if (resetFlag) {
        console.log('Resetting schema inside existing postgres_phase2 instead...');
        const fallbackClient = new Client({
          host,
          port,
          user,
          password,
          database: 'postgres_phase2',
          ssl: { rejectUnauthorized: false }
        });
        await fallbackClient.connect();
        await fallbackClient.query('DROP SCHEMA public CASCADE;');
        await fallbackClient.query('CREATE SCHEMA public;');
        await fallbackClient.query('GRANT ALL ON SCHEMA public TO postgres;');
        await fallbackClient.query('GRANT ALL ON SCHEMA public TO public;');
        await fallbackClient.end();
        console.log('Existing database public schema reset completed successfully.');
      }
    }

    // Recreate database if it was successfully dropped
    const checkDbRes2 = await adminClient.query("SELECT 1 FROM pg_database WHERE datname = 'postgres_phase2'");
    if (checkDbRes2.rows.length === 0) {
      try {
        await adminClient.query('CREATE DATABASE postgres_phase2;');
        console.log('Created database postgres_phase2 successfully.');
      } catch (createErr) {
        console.error('Failed to create database postgres_phase2:', createErr.message);
        throw createErr;
      }
    }
  } catch (err) {
    console.error('Admin connection failed:', err);
    process.exit(1);
  } finally {
    await adminClient.end();
  }

  // Connect to source (postgres_test) and target (postgres_phase2)
  const sourceClient = new Client({
    host,
    port,
    user,
    password,
    database: 'postgres_test',
    ssl: { rejectUnauthorized: false }
  });

  const targetClient = new Client({
    host,
    port,
    user,
    password,
    database: 'postgres_phase2',
    ssl: { rejectUnauthorized: false }
  });

  try {
    await sourceClient.connect();
    await targetClient.connect();

    // Verify SELECT current_database() matches postgres_phase2 after connecting
    const dbTargetRes = await targetClient.query('SELECT current_database()');
    const currentDb = dbTargetRes.rows[0].current_database;
    if (currentDb !== 'postgres_phase2') {
      throw new Error(`Safety guard: Connected database is '${currentDb}', expected strictly 'postgres_phase2'`);
    }

    console.log('Connected to both source and target databases.');

    // Fetch applied migrations from source
    const srcMigRes = await sourceClient.query('SELECT migration_name FROM _migrations_history ORDER BY id ASC');
    const sourceMigrations = srcMigRes.rows.map(r => r.migration_name);

    // Create target _migrations_history if not exists
    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS _migrations_history (
        id SERIAL PRIMARY KEY,
        migration_name VARCHAR(255) UNIQUE NOT NULL,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Fetch applied migrations on target
    const targetMigRes = await targetClient.query('SELECT migration_name FROM _migrations_history');
    const targetMigrations = targetMigRes.rows.map(r => r.migration_name);

    // Apply baseline migrations 0001 through 0005 to target if missing
    const migrationsDir = path.join(__dirname, '..', 'migrations');
    for (const migration of sourceMigrations) {
      const num = parseInt(migration.split('_')[0], 10);
      if (num > 5) continue; // Only apply baseline migrations (0001 - 0005)

      if (targetMigrations.includes(migration)) {
        console.log(`Migration ${migration} already applied on target.`);
        continue;
      }

      console.log(`Applying migration to target: ${migration}`);
      const sql = fs.readFileSync(path.join(migrationsDir, migration), 'utf8');
      await targetClient.query(sql);
      await targetClient.query('INSERT INTO _migrations_history (migration_name) VALUES ($1)', [migration]);
    }

    // 2. Reconcile data by copying rows from postgres_test to postgres_phase2 for all domain tables in dependency order
    const tables = [
      'companies', 'roles', 'users', 'permissions', 'currencies', 'accounts',
      'products', 'customers', 'suppliers', 'settings', 'notifications',
      'audit_logs', 'audit_trail_logs', 'print_logs', 
      'warehouses', 'product_warehouse_stock',
      'sales_invoices', 'sales_invoice_items', 'purchase_invoices', 'purchase_invoice_items',
      'inventory_movements', 'cashbox_transactions', 'expenses',
      'journal_entries', 'journal_entry_lines', 'attachments',
      'user_dashboard_settings', 'sales_returns', 'sales_return_items',
      'purchase_returns', 'purchase_return_items', 'waste_transactions',
      'deleted_records', 'backups',
      'draft_invoices', 'draft_invoice_items', 'expense_categories',
      'recurring_expenses', 'employees', 'employee_advances', 'payroll_runs',
      'payroll_items', 'employee_attendance', 'salary_payments', 'fixed_assets',
      'asset_depreciation_schedule', 'asset_transactions', 'bom_formulas',
      'bom_items', 'manufacturing_operations', 'restaurant_orders',
      'restaurant_order_items', 'report_favorites', 'report_saved_filters',
      'report_saved_layouts', 'report_templates', 'report_schedules',
      'report_custom_definitions', 'report_pivot_definitions',
      'report_background_jobs', 'report_materialized_cache', 'report_audit_logs'
    ];

    // Clean tables in reverse dependency order
    console.log('Cleaning target tables before copying data...');
    for (let i = tables.length - 1; i >= 0; i--) {
      await targetClient.query(`TRUNCATE TABLE ${tables[i]} CASCADE;`);
    }

    // Copy rows in forward dependency order
    for (const table of tables) {
      const srcRes = await sourceClient.query(`SELECT * FROM ${table}`);
      const rows = srcRes.rows;
      if (rows.length === 0) continue;

      // Query columns on target table to filter out schema drift
      const targetColsRes = await targetClient.query(`
        SELECT column_name FROM information_schema.columns 
        WHERE table_name = $1 AND table_schema = 'public'
      `, [table]);
      const targetCols = targetColsRes.rows.map(r => r.column_name);

      const firstRow = rows[0];
      const columns = Object.keys(firstRow).filter(col => targetCols.includes(col));

      console.log(`Copying rows for table: ${table}...`);
      
      for (const row of rows) {
        const values = columns.map(col => row[col]);
        const placeholders = columns.map((_, idx) => `$${idx + 1}`).join(', ');
        const colNamesStr = columns.map(col => `"${col}"`).join(', ');

        const insertQuery = `INSERT INTO "${table}" (${colNamesStr}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;
        await targetClient.query(insertQuery, values);
      }
      console.log(`Copied ${rows.length} rows (columns: ${columns.length}/${Object.keys(firstRow).length}) for table: ${table}`);
    }

    console.log('Synchronizing all serial sequences on target...');
    await targetClient.query(`
      DO $$
      DECLARE
        r RECORD;
        v_seq TEXT;
      BEGIN
        FOR r IN 
          SELECT table_name, column_name 
          FROM information_schema.columns 
          WHERE table_schema = 'public' 
            AND (column_default LIKE 'nextval%' OR is_identity = 'YES')
        LOOP
          v_seq := pg_get_serial_sequence('"' || r.table_name || '"', r.column_name);
          IF v_seq IS NOT NULL THEN
            EXECUTE 'SELECT setval(''' || v_seq || ''', COALESCE(MAX("' || r.column_name || '"), 1)) FROM "' || r.table_name || '"';
          END IF;
        END LOOP;
      END $$;
    `);
    console.log('Sequences synchronized successfully.');

    console.log('Postgres_phase2 cloner finished successfully.');
  } catch (err) {
    console.error('Cloner failed:', err.message);
    process.exit(1);
  } finally {
    await sourceClient.end();
    await targetClient.end();
  }
}

if (require.main === module) {
  run();
}
