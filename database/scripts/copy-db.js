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

  // Parse connection string to connect to default database for CREATE DATABASE
  let connStr = connectionString;
  const hasSslParam = connStr.includes('sslmode') || connStr.includes('sslcert') || connStr.includes('sslkey') || connStr.includes('sslrootcert');
  if (hasSslParam) {
    connStr = connStr.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
  }

  const { URL } = require('url');
  const urlObj = new URL(connStr);
  
  // Base connection details
  const host = urlObj.hostname;
  const port = urlObj.port;
  const user = urlObj.username;
  const password = urlObj.password;
  
  // Connect to default database (e.g. postgres_test) to run CREATE/DROP DATABASE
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
    }

    // Create postgres_phase2 database
    try {
      await adminClient.query('CREATE DATABASE postgres_phase2;');
      console.log('Created database postgres_phase2 successfully.');
    } catch (createErr) {
      console.error('Failed to create database postgres_phase2:', createErr.message);
      throw createErr;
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
    console.log('Connected to both source and target databases.');

    // 1. Run migrations 0001 through 0005 on target database to set up schema
    const migrations = [
      '0001_init_schema.sql',
      '0002_seed_data.sql',
      '0003_stabilize_financial_schema.sql',
      '0004_add_performance_indexes.sql',
      '0005_multi_warehouse.sql'
    ];

    const migrationsDir = path.join(__dirname, '..', 'migrations');
    
    // Check if _migrations_history exists on target, if not create it
    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS _migrations_history (
        id SERIAL PRIMARY KEY,
        migration_name VARCHAR(255) UNIQUE NOT NULL,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    for (const mig of migrations) {
      const checkRes = await targetClient.query('SELECT 1 FROM _migrations_history WHERE migration_name = $1', [mig]);
      if (checkRes.rows.length > 0) {
        console.log(`Migration ${mig} already applied on target.`);
        continue;
      }

      console.log(`Applying migration to target: ${mig}`);
      const sql = fs.readFileSync(path.join(migrationsDir, mig), 'utf8');
      await targetClient.query('BEGIN;');
      try {
        await targetClient.query(sql);
        await targetClient.query('INSERT INTO _migrations_history (migration_name) VALUES ($1);', [mig]);
        await targetClient.query('COMMIT;');
      } catch (err) {
        await targetClient.query('ROLLBACK;');
        console.error(`Migration ${mig} failed on target:`, err.message);
        throw err;
      }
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

      console.log(`Copying rows for table: ${table}...`);
      const srcColumns = Object.keys(rows[0]);
      const validCols = srcColumns.filter(c => targetCols.includes(c));
      
      const colNames = validCols.map(c => `"${c}"`).join(', ');
      const placeholders = validCols.map((_, idx) => `$${idx + 1}`).join(', ');
      const query = `INSERT INTO ${table} (${colNames}) VALUES (${placeholders});`;

      await targetClient.query('BEGIN;');
      try {
        for (const row of rows) {
          const values = validCols.map(col => row[col]);
          await targetClient.query(query, values);
        }
        await targetClient.query('COMMIT;');
        console.log(`Copied ${rows.length} rows (columns: ${validCols.length}/${srcColumns.length}) for table: ${table}`);
      } catch (copyErr) {
        await targetClient.query('ROLLBACK;');
        console.error(`Failed to copy table ${table}:`, copyErr.message);
        throw copyErr;
      }

      // Reset serial sequences safely
      if (validCols.includes('id')) {
        try {
          const hasIdSeq = await targetClient.query(`
            SELECT pg_get_serial_sequence($1, 'id') as seq;
          `, [table]);
          if (hasIdSeq.rows.length > 0 && hasIdSeq.rows[0].seq) {
            await targetClient.query(`
              SELECT setval(pg_get_serial_sequence($1, 'id'), coalesce(max(id), 1)) FROM ${table};
            `, [table]);
          }
        } catch (seqErr) {
          // Ignore tables that do not have a sequence on ID column
          console.log(`Skipping sequence reset on ${table}: ${seqErr.message}`);
        }
      }
    }

    console.log('Postgres_phase2 cloner finished successfully.');
  } catch (err) {
    console.error('Execution failed:', err);
    process.exit(1);
  } finally {
    await sourceClient.end().catch(() => undefined);
    await targetClient.end().catch(() => undefined);
  }
}

run();
