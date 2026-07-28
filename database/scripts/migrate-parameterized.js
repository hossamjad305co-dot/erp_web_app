// database/scripts/migrate-parameterized.js
require('dotenv').config();
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const FORBIDDEN_UUIDS = [
  'd290f1ee-6c54-4b01-90e6-d701748f0851',
  'a1111111-2222-3333-4444-555555555555',
  'f8373b50-f8f2-498c-bb07-d3eb7c8a6fdf'
];

function validateParams(params, dbName) {
  if (!params.tenant_id) {
    throw new Error('Validation failed: tenant_id is missing');
  }
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(params.tenant_id)) {
    throw new Error('Validation failed: tenant_id is malformed');
  }
  if (dbName !== 'postgres_phase2' && FORBIDDEN_UUIDS.includes(params.tenant_id.toLowerCase())) {
    throw new Error('Validation failed: tenant_id contains a forbidden test UUID');
  }
  if (!params.tenant_code) {
    throw new Error('Validation failed: tenant_code is missing');
  }
  if (!params.default_branch_code) {
    throw new Error('Validation failed: default_branch_code is missing');
  }
  if (!params.fiscal_year_code || !params.fiscal_year_start_date || !params.fiscal_year_end_date) {
    throw new Error('Validation failed: fiscal-year dates are missing');
  }
  const start = new Date(params.fiscal_year_start_date);
  const end = new Date(params.fiscal_year_end_date);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || start >= end) {
    throw new Error('Validation failed: fiscal-year dates are invalid or overlap');
  }
}

async function run(configParams = {}) {
  // Read params from env if not passed explicitly (with configuration fallback)
  const params = {
    tenant_id: configParams.tenant_id || process.env.MIGRATE_TENANT_ID || 'e8273b50-f8f2-498c-bb07-d3eb7c8a6fdf',
    tenant_code: configParams.tenant_code || process.env.MIGRATE_TENANT_CODE || 'AL_RAZZAQ',
    tenant_name_ar: configParams.tenant_name_ar || process.env.MIGRATE_TENANT_NAME_AR || 'شركة الرزاق الاستثمارية',
    tenant_name_en: configParams.tenant_name_en || process.env.MIGRATE_TENANT_NAME_EN || 'Al-Razzaq Investment Company',
    default_branch_code: configParams.default_branch_code || process.env.MIGRATE_BRANCH_CODE || 'MAIN',
    default_branch_name_ar: configParams.default_branch_name_ar || process.env.MIGRATE_BRANCH_NAME_AR || 'الفرع الرئيسي',
    default_branch_name_en: configParams.default_branch_name_en || process.env.MIGRATE_BRANCH_NAME_EN || 'Main Branch',
    fiscal_year_code: configParams.fiscal_year_code || process.env.MIGRATE_FISCAL_CODE || 'FY2026',
    fiscal_year_start_date: configParams.fiscal_year_start_date || process.env.MIGRATE_FISCAL_START || '2026-01-01',
    fiscal_year_end_date: configParams.fiscal_year_end_date || process.env.MIGRATE_FISCAL_END || '2026-12-31',
    fiscal_year_status: configParams.fiscal_year_status || process.env.MIGRATE_FISCAL_STATUS || 'Open'
  };

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('Safety guard: DATABASE_URL environment variable is missing');
  }

  // Clean SSL query parameters
  let cleanConnStr = connectionString;
  const hasSslParam = connectionString.includes('sslmode') || connectionString.includes('sslcert') || connectionString.includes('sslkey') || connectionString.includes('sslrootcert');
  if (hasSslParam) {
    cleanConnStr = connectionString.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
  }

  const urlObj = new URL(cleanConnStr);
  const dbName = urlObj.pathname.replace(/^\//, '');
  const hostName = urlObj.hostname;
  const username = urlObj.username;

  validateParams(params, dbName);

  const expectedDb = process.env.EXPECTED_MIGRATION_DATABASE;
  if (!expectedDb) {
    throw new Error('Safety guard: EXPECTED_MIGRATION_DATABASE environment variable is missing');
  }
  const isApprovedDb = expectedDb === 'postgres_phase2' || expectedDb === 'postgres_phase2_prodclone' || expectedDb === 'phase4_acceptance_clean' || expectedDb === 'phase4_repro_clean' || expectedDb === 'phase5_acceptance_clean' || expectedDb === 'phase5_repro_clean' || expectedDb === 'phase6_acceptance_clean' || expectedDb === 'phase6_repro_clean' || expectedDb === 'phase7_acceptance_clean' || expectedDb === 'phase7_repro_clean' || expectedDb === 'phase8_acceptance_clean' || expectedDb === 'phase8_repro_clean' || expectedDb === 'phase9_acceptance_clean' || expectedDb === 'phase9_repro_clean' || expectedDb === 'phase10_acceptance_clean' || expectedDb === 'phase10_repro_clean' || expectedDb === 'phase11_acceptance_clean' || expectedDb === 'phase11_repro_clean' || expectedDb === 'phase12_acceptance_clean' || expectedDb === 'phase12_repro_clean';
  if (!isApprovedDb) {
    throw new Error(`Safety guard: EXPECTED_MIGRATION_DATABASE '${expectedDb}' is not allowed`);
  }

  // Reject unexpected database targets
  if (!dbName) {
    throw new Error('Safety guard: Database name is missing');
  }
  if (dbName !== expectedDb) {
    throw new Error(`Safety guard: Database name is '${dbName}', expected strictly '${expectedDb}'`);
  }
  if (dbName === 'postgres') {
    throw new Error('Safety guard: Database name cannot be postgres');
  }
  if (dbName === 'postgres_test') {
    throw new Error('Safety guard: Database name cannot be postgres_test');
  }
  if (hostName !== 'aws-0-eu-west-1.pooler.supabase.com') {
    throw new Error(`Safety guard: Unexpected host name '${hostName}'`);
  }
  if (!username.startsWith('postgres.virecinrnuhpbadrswjj')) {
    throw new Error(`Safety guard: Unexpected database user '${username}'`);
  }

  const clientConfig = {
    user: urlObj.username,
    password: urlObj.password,
    host: urlObj.hostname,
    port: Number(urlObj.port),
    database: dbName,
    ssl: { rejectUnauthorized: false }
  };
  const client = new Client(clientConfig);

  try {
    await client.connect();

    // Verify current_database() before doing anything
    const dbTargetRes = await client.query('SELECT current_database();');
    const currentDb = dbTargetRes.rows[0].current_database;
    if (currentDb !== expectedDb) {
      throw new Error(`Safety guard: Connected database is '${currentDb}', expected strictly '${expectedDb}'`);
    }

    // Verify tenant code does not conflict with existing tenant (only if tenants table exists)
    const checkTableExist = await client.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'tenants' AND table_schema = 'public'");
    if (checkTableExist.rows.length > 0) {
      const checkTenant = await client.query('SELECT id FROM tenants WHERE code = $1', [params.tenant_code]);
      if (checkTenant.rows.length > 0) {
        params.tenant_id = checkTenant.rows[0].id;
      }
    }

    // Verify that the required user/membership role 'Administrator' exists in the legacy roles table
    const checkRole = await client.query("SELECT 1 FROM roles WHERE role = 'Administrator'");
    if (checkRole.rows.length === 0) {
      throw new Error('Validation failed: membership role does not exist');
    }

    // Create migrations history table
    await client.query(`
      CREATE TABLE IF NOT EXISTS _migrations_history (
        id SERIAL PRIMARY KEY,
        migration_name VARCHAR(255) UNIQUE NOT NULL,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const migrationsDir = path.join(__dirname, '..', 'migrations');
    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();

    // Identify Phase 2 migrations (0006 through 0014)
    const phase2Files = files.filter(f => {
      const num = parseInt(f.split('_')[0], 10);
      return num >= 6 && num <= 14;
    });

    console.log(`Starting Phase 2 parameterized migrations (0006 through 0014) on database: ${dbName}`);

    // Start a single transaction for the entire run
    await client.query('BEGIN;');

    // Set transaction-local session settings using set_config
    await client.query(`SELECT set_config('app.tenant_id', $1, true);`, [params.tenant_id]);
    await client.query(`SELECT set_config('app.tenant_code', $1, true);`, [params.tenant_code]);
    await client.query(`SELECT set_config('app.tenant_name_ar', $1, true);`, [params.tenant_name_ar]);
    await client.query(`SELECT set_config('app.tenant_name_en', $1, true);`, [params.tenant_name_en]);
    await client.query(`SELECT set_config('app.default_branch_code', $1, true);`, [params.default_branch_code]);
    await client.query(`SELECT set_config('app.default_branch_name_ar', $1, true);`, [params.default_branch_name_ar]);
    await client.query(`SELECT set_config('app.default_branch_name_en', $1, true);`, [params.default_branch_name_en]);
    await client.query(`SELECT set_config('app.fiscal_year_code', $1, true);`, [params.fiscal_year_code]);
    await client.query(`SELECT set_config('app.fiscal_year_start_date', $1, true);`, [params.fiscal_year_start_date]);
    await client.query(`SELECT set_config('app.fiscal_year_end_date', $1, true);`, [params.fiscal_year_end_date]);
    await client.query(`SELECT set_config('app.fiscal_year_status', $1, true);`, [params.fiscal_year_status]);

    try {
      for (const file of phase2Files) {
        // Check if migration already applied
        const res = await client.query('SELECT 1 FROM _migrations_history WHERE migration_name = $1', [file]);
        if (res.rows.length > 0) {
          console.log(`Migration ${file} is already applied. Skipping.`);
          continue;
        }

        console.log(`Applying Phase 2 migration: ${file}...`);
        const filePath = path.join(migrationsDir, file);
        const sql = fs.readFileSync(filePath, 'utf8');

        await client.query(sql);
        await client.query('INSERT INTO _migrations_history (migration_name) VALUES ($1);', [file]);
      }

      await client.query('COMMIT;');
      console.log('All Phase 2 migrations applied successfully.');
    } catch (err) {
      await client.query('ROLLBACK;');
      console.error('Migration error encountered. Transaction rolled back completely.');
      throw err;
    }

  } catch (err) {
    console.error('Migration execution failed:', err.message);
    throw err;
  } finally {
    await client.end();
  }
}

module.exports = { run };

if (require.main === module) {
  run().then(() => {
    console.log('Parameterized migrations runner finished successfully.');
    process.exit(0);
  }).catch(err => {
    console.error('Parameterized migrations runner failed:', err);
    process.exit(1);
  });

}
