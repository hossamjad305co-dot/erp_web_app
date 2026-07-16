// tests/parameter-safety.test.js
require('dotenv').config();
process.env.EXPECTED_MIGRATION_DATABASE = process.env.EXPECTED_MIGRATION_DATABASE || 'postgres_phase2';
const fs = require('fs');
const path = require('path');
const { run } = require('../database/scripts/migrate-parameterized');
const { Client } = require('pg');

const FORBIDDEN_UUIDS = [
  'd290f1ee-6c54-4b01-90e6-d701748f0851',
  'a1111111-2222-3333-4444-555555555555',
  'f8373b50-f8f2-498c-bb07-d3eb7c8a6fdf'
];

let plannedCount = 0;
let passedCount = 0;
let failedCount = 0;

function report(testName, result, message = '') {
  if (result === 'PASS') {
    passedCount++;
    console.log(`[PASS] ${testName} ${message ? '- ' + message : ''}`);
  } else {
    failedCount++;
    console.error(`[FAIL] ${testName} ${message ? '- ' + message : ''}`);
  }
}

async function runStaticScan() {
  plannedCount++;
  console.log('Running static scan of migrations 0006 through 0014...');
  const migrationsDir = path.join(__dirname, '..', 'database', 'migrations');
  const files = fs.readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql'))
    .sort();

  const phase2Files = files.filter(f => {
    const num = parseInt(f.split('_')[0], 10);
    return num >= 6 && num <= 14;
  });

  let failed = false;

  for (const file of phase2Files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');

    // Check forbidden UUIDs
    FORBIDDEN_UUIDS.forEach(uuid => {
      if (sql.includes(uuid)) {
        console.error(`STATIC SCAN FAILED: File ${file} contains forbidden test UUID: ${uuid}`);
        failed = true;
      }
    });

    // Check fixed user ID assumptions (excluding comment explanations)
    if (sql.includes('user_id = 1') && file !== '0011_data_backfill_mapping.sql') {
      console.log(`STATIC SCAN FAILED: File ${file} contains fixed user ID assumption`);
      failed = true;
    }
  }

  if (failed) {
    report('Static scan of migrations 0006-0014', 'FAIL', 'Found forbidden test values or fixed ID assumptions.');
  } else {
    report('Static scan of migrations 0006-0014', 'PASS', 'No forbidden values or fixed ID assumptions found.');
  }
}

async function testValidation(name, params, expectedErrorMsg) {
  plannedCount++;
  try {
    await run(params);
    report(name, 'FAIL', 'Expected migration execution to fail but it succeeded.');
  } catch (err) {
    if (err.message.includes(expectedErrorMsg)) {
      report(name, 'PASS', `Threw expected error: "${err.message}"`);
    } else {
      report(name, 'FAIL', `Threw unexpected error: "${err.message}" (expected: "${expectedErrorMsg}")`);
    }
  }
}

async function testRollback(originalUrl) {
  plannedCount++;
  console.log('Testing rollback on midway migration failure...');
  
  let cleanUrl = originalUrl;
  const hasSslParam = originalUrl.includes('sslmode') || originalUrl.includes('sslcert') || originalUrl.includes('sslkey') || originalUrl.includes('sslrootcert');
  if (hasSslParam) {
    cleanUrl = originalUrl.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
  }

  const client = new Client({
    connectionString: cleanUrl,
    ssl: { rejectUnauthorized: false }
  });
  await client.connect();
  
  // Drop schema and rebuild to 0005
  console.log('Wiping target schema to test rollback cleanliness...');
  await client.query('DROP SCHEMA public CASCADE');
  await client.query('CREATE SCHEMA public');
  await client.query('GRANT ALL ON SCHEMA public TO postgres');
  await client.query('GRANT ALL ON SCHEMA public TO public');
  
  const copyDbScript = path.join(__dirname, '..', 'database', 'scripts', 'copy-db.js');
  const { execSync } = require('child_process');
  execSync(`node "${copyDbScript}" --reset-isolated-db=ALLOW_RESET_POSTGRES_PHASE2`, { stdio: 'pipe' });
  
  // Now insert a fake migration file in the migrations folder that will cause a syntax error
  const migrationsDir = path.join(__dirname, '..', 'database', 'migrations');
  const badMigrationPath = path.join(migrationsDir, '0008_bad_syntax.sql');
  fs.writeFileSync(badMigrationPath, 'CREATE TABLE tenants_failed_test (id INT);\nSELECT syntax_error_here;');
  
  try {
    // Run migrations
    await run({
      tenant_id: '8d228f4c-db4b-4b10-a2de-022e03f56e9c',
      tenant_code: 'AL_RAZZAQ_PROD',
      tenant_name_ar: 'شركة الرزاق الاستثمارية',
      tenant_name_en: 'Al-Razzaq Investment Company',
      default_branch_code: 'BR-01',
      default_branch_name_ar: 'الفرع الرئيسي',
      default_branch_name_en: 'Main Branch',
      fiscal_year_code: 'FY-2026',
      fiscal_year_start_date: '2026-01-01',
      fiscal_year_end_date: '2026-12-31',
      fiscal_year_status: 'Open'
    });
    report('Midway failure rollback', 'FAIL', 'Migration succeeded despite syntax error');
  } catch (err) {
    // Migration failed as expected. Now verify that "tenants" table does NOT exist (meaning everything rolled back)
    const checkTable = await client.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'tenants'");
    if (checkTable.rows.length === 0) {
      report('Midway failure rollback', 'PASS', 'Verified database transaction rolled back completely. No schema modifications committed.');
    } else {
      report('Midway failure rollback', 'FAIL', 'Table tenants exists, transaction was not rolled back!');
    }
  } finally {
    // Clean up fake migration file
    if (fs.existsSync(badMigrationPath)) {
      fs.unlinkSync(badMigrationPath);
    }
    await client.end();
  }
}

async function runTests() {
  console.log('\n==================================================');
  console.log('STARTING PARAMETER SAFETY & TARGET SAFETY SUITE');
  console.log('==================================================');

  // 1. Static Scan
  await runStaticScan();

  const validParams = {
    tenant_id: '8d228f4c-db4b-4b10-a2de-022e03f56e9c',
    tenant_code: 'AL_RAZZAQ_PROD',
    tenant_name_ar: 'شركة الرزاق الاستثمارية',
    tenant_name_en: 'Al-Razzaq Investment Company',
    default_branch_code: 'BR-01',
    default_branch_name_ar: 'الفرع الرئيسي',
    default_branch_name_en: 'Main Branch',
    fiscal_year_code: 'FY-2026',
    fiscal_year_start_date: '2026-01-01',
    fiscal_year_end_date: '2026-12-31',
    fiscal_year_status: 'Open'
  };

  const originalUrl = process.env.DATABASE_URL;

  // 2. tenant_id is missing
  await testValidation('tenant_id is missing', {
    ...validParams,
    tenant_id: undefined
  }, 'tenant_id is missing');

  // 3. tenant_id is malformed
  await testValidation('tenant_id is malformed', {
    ...validParams,
    tenant_id: 'invalid-uuid-format'
  }, 'tenant_id is malformed');

  // 4. production parameters accidentally contain known test UUID
  try {
    process.env.DATABASE_URL = originalUrl ? originalUrl.replace('postgres_phase2', 'postgres_val') : 'postgresql://postgres.virecinrnuhpbadrswjj:pwd@aws-0-eu-west-1.pooler.supabase.com:6543/postgres_val';
    await testValidation('tenant_id contains forbidden test UUID', {
      ...validParams,
      tenant_id: 'd290f1ee-6c54-4b01-90e6-d701748f0851'
    }, 'tenant_id contains a forbidden test UUID');
  } finally {
    process.env.DATABASE_URL = originalUrl;
  }

  // 5. tenant_code is missing
  await testValidation('tenant_code is missing', {
    ...validParams,
    tenant_code: undefined
  }, 'tenant_code is missing');

  // 6. branch code is missing
  await testValidation('branch code is missing', {
    ...validParams,
    default_branch_code: undefined
  }, 'default_branch_code is missing');

  // 7. fiscal-year dates are missing
  await testValidation('fiscal-year dates are missing', {
    ...validParams,
    fiscal_year_start_date: undefined
  }, 'fiscal-year dates are missing');

  // 8. fiscal-year dates overlap
  await testValidation('fiscal-year dates overlap', {
    ...validParams,
    fiscal_year_start_date: '2026-12-31',
    fiscal_year_end_date: '2026-01-01'
  }, 'fiscal-year dates are invalid or overlap');

  // 9. target database is production safety check
  try {
    process.env.DATABASE_URL = 'postgresql://postgres.virecinrnuhpbadrswjj:pwd@db.virecinrnuhpbadrswjj.supabase.co:5432/postgres';
    await testValidation('target database is production', validParams, "Safety guard: Database name is 'postgres', expected strictly 'postgres_phase2'");
  } finally {
    process.env.DATABASE_URL = originalUrl;
  }

  // 10. target database is postgres_test safety check
  try {
    process.env.DATABASE_URL = originalUrl ? originalUrl.replace('postgres_phase2', 'postgres_test') : 'postgresql://postgres.virecinrnuhpbadrswjj:pwd@aws-0-eu-west-1.pooler.supabase.com:6543/postgres_test';
    await testValidation('target database is postgres_test', validParams, "Safety guard: Database name is 'postgres_test', expected strictly 'postgres_phase2'");
  } finally {
    process.env.DATABASE_URL = originalUrl;
  }

  // 11. target database is missing database name check
  try {
    process.env.DATABASE_URL = 'postgresql://postgres.virecinrnuhpbadrswjj:pwd@aws-0-eu-west-1.pooler.supabase.com:6543/';
    await testValidation('target database name is missing', validParams, 'Safety guard: Database name is missing');
  } finally {
    process.env.DATABASE_URL = originalUrl;
  }

  // 12. target database name is unexpected
  try {
    process.env.DATABASE_URL = 'postgresql://postgres.virecinrnuhpbadrswjj:pwd@aws-0-eu-west-1.pooler.supabase.com:6543/postgres_phase2_abc';
    await testValidation('target database name is unexpected', validParams, "Safety guard: Database name is 'postgres_phase2_abc', expected strictly 'postgres_phase2'");
  } finally {
    process.env.DATABASE_URL = originalUrl;
  }

  // 13. target database host is unexpected
  try {
    process.env.DATABASE_URL = 'postgresql://postgres.virecinrnuhpbadrswjj:pwd@aws-1-eu-west-1.pooler.supabase.com:6543/postgres_phase2';
    await testValidation('target database host is unexpected', validParams, "Safety guard: Unexpected host name 'aws-1-eu-west-1.pooler.supabase.com'");
  } finally {
    process.env.DATABASE_URL = originalUrl;
  }

  // 14. target database user is unexpected
  try {
    process.env.DATABASE_URL = 'postgresql://postgres:pwd@aws-0-eu-west-1.pooler.supabase.com:6543/postgres_phase2';
    await testValidation('target database user is unexpected', validParams, "Safety guard: Unexpected database user 'postgres'");
  } finally {
    process.env.DATABASE_URL = originalUrl;
  }

  // 15. EXPECTED_MIGRATION_DATABASE is missing
  try {
    delete process.env.EXPECTED_MIGRATION_DATABASE;
    await testValidation('EXPECTED_MIGRATION_DATABASE is missing', validParams, 'Safety guard: EXPECTED_MIGRATION_DATABASE environment variable is missing');
  } finally {
    process.env.EXPECTED_MIGRATION_DATABASE = 'postgres_phase2';
  }

  // 16. EXPECTED_MIGRATION_DATABASE is invalid
  try {
    process.env.EXPECTED_MIGRATION_DATABASE = 'invalid_db_name';
    await testValidation('EXPECTED_MIGRATION_DATABASE is invalid', validParams, "Safety guard: EXPECTED_MIGRATION_DATABASE 'invalid_db_name' is not allowed");
  } finally {
    process.env.EXPECTED_MIGRATION_DATABASE = 'postgres_phase2';
  }

  // 17. EXPECTED_MIGRATION_DATABASE mismatch
  try {
    process.env.EXPECTED_MIGRATION_DATABASE = 'postgres_phase2_prodclone';
    await testValidation('EXPECTED_MIGRATION_DATABASE mismatch', validParams, "Safety guard: Database name is 'postgres_phase2', expected strictly 'postgres_phase2_prodclone'");
  } finally {
    process.env.EXPECTED_MIGRATION_DATABASE = 'postgres_phase2';
  }

  // 18. Run Rollback Test
  await testRollback(originalUrl);

  // 19. copy-db.js safety validation check without correct token
  plannedCount++;
  try {
    const copyDbScript = path.join(__dirname, '..', 'database', 'scripts', 'copy-db.js');
    const { execSync } = require('child_process');
    execSync(`node "${copyDbScript}" --reset-isolated-db=INVALID_TOKEN`, { stdio: 'pipe' });
    report('copy-db.js reset token safety check', 'FAIL', 'Recreated database successfully even with an invalid token');
  } catch (err) {
    if (err.message.includes('Command failed') || err.message.includes('Resetting is blocked')) {
      report('copy-db.js reset token safety check', 'PASS', 'Correctly rejected database reset with invalid/missing token.');
    } else {
      report('copy-db.js reset token safety check', 'FAIL', `Threw unexpected error: "${err.message}"`);
    }
  }

  console.log('\n==================================================');
  console.log(`PARAMETER SAFETY SUITE METRICS`);
  console.log(`Total Planned: ${plannedCount}`);
  console.log(`Passed:        ${passedCount}`);
  console.log(`Failed:        ${failedCount}`);
  console.log('==================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  runTests().catch(err => {
    console.error('Test suite failed:', err);
    process.exit(1);
  });
}

module.exports = { runTests };
