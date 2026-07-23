// tests/recreate-test-db.js
// Safe database recreation helper script with strict environment and naming guards.

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const dbUrl = process.env.DATABASE_URL;

// Guard 1: Verify DATABASE_URL exists without printing it
if (!dbUrl) {
  console.error('FATAL ERROR: DATABASE_URL environment variable is not defined.');
  process.exit(1);
}

// Extract database name securely
let dbName = '';
try {
  const urlObj = new URL(dbUrl.replace(/\?sslmode=require$/, ''));
  dbName = urlObj.pathname.replace(/^\//, '');
} catch (e) {
  console.error('FATAL ERROR: Invalid DATABASE_URL format.');
  process.exit(1);
}

// Guard 2: Second explicit confirmation environment flag
const allowReset = process.env.ALLOW_DESTRUCTIVE_RESET === 'true';

// Guard 3: Explicit approved patterns allowlist
const isApprovedPattern =
  dbName === 'phase8_acceptance_clean' ||
  dbName === 'phase7_acceptance_clean' ||
  dbName === 'phase7_repro_clean' ||
  dbName.startsWith('phase8_sandbox_') ||
  dbName.startsWith('phase7_sandbox_');

// Guard 4: Explicit rejection list
const isRejected =
  dbName === 'postgres' ||
  dbName === 'production' ||
  dbName === 'postgres_phase2' ||
  dbName === 'postgres_phase2_prodclone';

/**
 * Validates the database target before performing any destructive reset.
 */
function validateDatabaseTarget(name) {
  if (isRejected || name === 'postgres_phase2_prodclone' || name === 'postgres_phase2') {
    throw new Error(`Access Denied: Target database '${name}' is forbidden from destructive reset.`);
  }
  if (!allowReset) {
    throw new Error('Access Denied: ALLOW_DESTRUCTIVE_RESET=true flag is missing.');
  }
  if (!isApprovedPattern) {
    throw new Error(`Access Denied: Database name '${name}' does not match approved test patterns.`);
  }
  return true;
}

const { validateTestRunner } = require('./test-runner-guard');

// Execute guard checks
try {
  validateDatabaseTarget(dbName);
  validateTestRunner(dbName);
} catch (e) {
  console.error('FATAL GUARD BLOCK:', e.message);
  process.exit(1);
}

async function run() {
  console.log(`Database validation passed. Recreating target test database: ${dbName}...`);

  const client = new Client({
    connectionString: dbUrl.replace(/\?sslmode=require$/, ''),
    ssl: { rejectUnauthorized: false }
  });

  await client.connect();

  try {
    // 1. Destructive reset public schema
    await client.query('DROP SCHEMA IF EXISTS public CASCADE;');
    await client.query('CREATE SCHEMA public;');
    await client.query('GRANT ALL ON SCHEMA public TO postgres;');
    await client.query('GRANT ALL ON SCHEMA public TO public;');
    console.log('Wiped public schema clean.');

    // 2. Set GUC parameters for AL_RAZZAQ tenant
    const tAId = 'e8273b50-f8f2-498c-bb07-d3eb7c8a6fdf';
    await client.query(`SELECT set_config('app.tenant_id', $1, false);`, [tAId]);
    await client.query(`SELECT set_config('app.tenant_code', 'AL_RAZZAQ', false);`, []);
    await client.query(`SELECT set_config('app.tenant_name_ar', 'شركة الرزاق الاستثمارية', false);`, []);
    await client.query(`SELECT set_config('app.tenant_name_en', 'Al-Razzaq Investment Company', false);`, []);
    await client.query(`SELECT set_config('app.default_branch_code', 'MAIN', false);`, []);
    await client.query(`SELECT set_config('app.default_branch_name_ar', 'الفرع الرئيسي', false);`, []);
    await client.query(`SELECT set_config('app.default_branch_name_en', 'Main Branch', false);`, []);
    await client.query(`SELECT set_config('app.fiscal_year_code', 'FY2026', false);`, []);
    await client.query(`SELECT set_config('app.fiscal_year_start_date', '2026-01-01', false);`, []);
    await client.query(`SELECT set_config('app.fiscal_year_end_date', '2026-12-31', false);`, []);
    await client.query(`SELECT set_config('app.fiscal_year_status', 'Open', false);`, []);

    // Create migrations history table
    await client.query(`
      CREATE TABLE IF NOT EXISTS _migrations_history (
        id SERIAL PRIMARY KEY,
        migration_name VARCHAR(255) UNIQUE NOT NULL,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 3. Apply migrations in order
    const migrationsDir = path.join(__dirname, '../database/migrations');
    let files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();

    if (process.env.MAX_MIGRATION) {
      files = files.filter(f => f <= process.env.MAX_MIGRATION);
    }

    console.log(`Found ${files.length} migrations. Applying sequentially...`);

    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await client.query('BEGIN;');
      try {
        await client.query(`SET search_path TO public, pg_temp;`);
        await client.query(`SELECT set_config('app.tenant_id', '${tAId}', false);`);
        await client.query(`SELECT set_config('app.tenant_code', 'AL_RAZZAQ', false);`);
        await client.query(`SELECT set_config('app.tenant_name_ar', 'شركة الرزاق الاستثمارية', false);`);
        await client.query(`SELECT set_config('app.tenant_name_en', 'Al-Razzaq Investment Company', false);`);
        await client.query(`SELECT set_config('app.default_branch_code', 'MAIN', false);`);
        await client.query(`SELECT set_config('app.default_branch_name_ar', 'الفرع الرئيسي', false);`);
        await client.query(`SELECT set_config('app.default_branch_name_en', 'Main Branch', false);`);
        await client.query(`SELECT set_config('app.fiscal_year_code', 'FY2026', false);`);
        await client.query(`SELECT set_config('app.fiscal_year_start_date', '2026-01-01', false);`);
        await client.query(`SELECT set_config('app.fiscal_year_end_date', '2026-12-31', false);`);
        await client.query(`SELECT set_config('app.fiscal_year_status', 'Open', false);`);

        await client.query(sql);
        await client.query(`INSERT INTO _migrations_history (migration_name) VALUES ($1);`, [file]);
        await client.query('COMMIT;');
      } catch (err) {
        await client.query('ROLLBACK;');
        console.error(`Migration ${file} failed:`, err);
        throw err;
      }
    }

    const checkHistory = await client.query('SELECT migration_name FROM _migrations_history ORDER BY id ASC');
    console.log('Migrations in history:', checkHistory.rows.length, checkHistory.rows.map(r => r.migration_name));

    // 4. Seed active enterprise subscription for test fixture tenants in test database
    await client.query(`
      INSERT INTO tenant_subscriptions (tenant_id, plan_code, status, billing_cycle_start, billing_cycle_end)
      SELECT id, 'enterprise', 'active', CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '10 years'
      FROM tenants
      ON CONFLICT (tenant_id) DO UPDATE
      SET status = 'active', billing_cycle_end = CURRENT_TIMESTAMP + INTERVAL '10 years';

      INSERT INTO tenant_usages (tenant_id, active_users, active_companies, active_branches, storage_bytes_used, monthly_transactions_count, last_reset_at)
      SELECT id, 0, 0, 0, 0, 0, CURRENT_TIMESTAMP
      FROM tenants
      ON CONFLICT (tenant_id) DO NOTHING;
    `);

    console.log('Database recreation and migration completed successfully.');
  } catch (err) {
    console.error('Recreation run failed:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

// Proving that postgres_phase2_prodclone is explicitly blocked
try {
  validateDatabaseTarget('postgres_phase2_prodclone');
  console.error('TEST ERROR: postgres_phase2_prodclone was not blocked!');
  process.exit(1);
} catch (e) {
  console.log('[PROVED] Guard correctly blocked postgres_phase2_prodclone:', e.message);
}

run();
