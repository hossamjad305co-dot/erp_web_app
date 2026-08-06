// database/scripts/apply-phase7-migrations.js
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

async function applyPhase7Migrations() {
  const targetDbName = process.argv[2] || 'phase7_recovery_acceptance_clean';
  let connStr = process.env.DATABASE_URL;
  if (!connStr) {
    console.error('DATABASE_URL environment variable is missing.');
    process.exit(1);
  }

  const baseConn = connStr.substring(0, connStr.lastIndexOf('/'));
  const params = connStr.includes('?') ? connStr.substring(connStr.indexOf('?')) : '';
  const targetDbUrl = `${baseConn}/${targetDbName}${params}`;

  console.log(`Applying migrations to ${targetDbName}...`);

  const pool = new Pool({
    connectionString: targetDbUrl,
    ssl: { rejectUnauthorized: false }
  });

  const client = await pool.connect();

  try {
    const migrationsDir = path.join(__dirname, '..', 'migrations');
    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();

    console.log(`Found ${files.length} migration files to apply.`);

    for (const file of files) {
      console.log(`Applying ${file}...`);
      const filePath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(filePath, 'utf8');

      try {
        await client.query('BEGIN');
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
        await client.query(sql);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`[ERROR] Migration ${file} failed:`, err.message);
        throw err;
      }
    }

    console.log(`[SUCCESS] All migrations applied cleanly to ${targetDbName}.`);
  } finally {
    client.release();
    await pool.end();
  }
}

applyPhase7Migrations().catch(err => {
  console.error('Fatal migration failure:', err);
  process.exit(1);
});
