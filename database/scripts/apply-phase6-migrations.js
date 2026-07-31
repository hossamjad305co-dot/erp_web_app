// database/scripts/apply-phase6-migrations.js
require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

async function applyMigrations() {
  let connStr = process.env.DATABASE_URL;
  const targetDbName = process.argv[2] || 'phase6_recovery_acceptance_clean';
  const baseConn = connStr.substring(0, connStr.lastIndexOf('/'));
  const params = connStr.includes('?') ? connStr.substring(connStr.indexOf('?')) : '';
  const targetDbUrl = `${baseConn}/${targetDbName}${params}`;

  console.log(`Applying migrations to ${targetDbName}...`);

  const pool = new Pool({
    connectionString: targetDbUrl,
    ssl: { rejectUnauthorized: false }
  });

  const migrationsDir = path.resolve(__dirname, '../migrations');
  const files = fs.readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql'))
    .sort();

  console.log(`Found ${files.length} migration files to apply.`);

  const client = await pool.connect();
  try {
    for (const f of files) {
      console.log(`Applying ${f}...`);
      await client.query('BEGIN;');
      await client.query("SELECT set_config('app.tenant_id', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', true);");
      await client.query("SELECT set_config('app.tenant_code', 'TENANT_ALPHA', true);");
      await client.query("SELECT set_config('app.tenant_name_ar', 'الشركة الكبرى', true);");
      await client.query("SELECT set_config('app.tenant_name_en', 'Alpha Tenant Ltd', true);");
      await client.query("SELECT set_config('app.default_branch_code', 'MAIN', true);");
      await client.query("SELECT set_config('app.default_branch_name_ar', 'الفرع الرئيسي', true);");
      await client.query("SELECT set_config('app.default_branch_name_en', 'Main Branch', true);");
      await client.query("SELECT set_config('app.fiscal_year_code', 'FY2026', true);");
      await client.query("SELECT set_config('app.fiscal_year_start_date', '2026-01-01', true);");
      await client.query("SELECT set_config('app.fiscal_year_end_date', '2026-12-31', true);");
      await client.query("SELECT set_config('app.fiscal_year_status', 'Open', true);");
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const sql = fs.readFileSync(path.join(migrationsDir, f), 'utf8');
      await client.query(sql);
      await client.query('COMMIT;');
    }
    console.log(`[SUCCESS] All migrations applied cleanly to ${targetDbName}.`);
  } catch (e) {
    await client.query('ROLLBACK;');
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
}

applyMigrations().catch(err => {
  console.error('Migration execution failed:', err);
  process.exit(1);
});
