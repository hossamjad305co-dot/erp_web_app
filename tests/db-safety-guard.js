// tests/db-safety-guard.js
// Blocks execution of any script if connection is not targeted strictly to postgres_phase2 on development hosts.

require('dotenv').config();

function runSafetyCheck(targetDbName = '') {
  const connStr = process.env.DATABASE_URL;

  if (!connStr) {
    console.error('DATABASE_URL is not set.');
    process.exit(1);
  }

  const { URL } = require('url');
  let cleanConnStr = connStr;
  const hasSslParam = connStr.includes('sslmode') || connStr.includes('sslcert') || connStr.includes('sslkey') || connStr.includes('sslrootcert');
  if (hasSslParam) {
    cleanConnStr = connStr.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
  }

  const urlObj = new URL(cleanConnStr);
  const host = urlObj.hostname;
  const dbName = urlObj.pathname.replace(/^\//, '');
  const user = urlObj.username;

  console.log(`Safety Guard: Host=${host}, DB=${dbName}, User=${user}`);

  // Reject production targets explicitly, and now reject postgres_phase2 as well
  if (
    host.includes('vercel.app') ||
    host.includes('production') ||
    dbName === 'postgres' ||
    dbName === 'postgres_test' ||
    dbName === 'postgres_phase2'
  ) {
    console.error('FATAL: Database connection target points to production, staging, or legacy phase2!');
    process.exit(1);
  }

  if (targetDbName && dbName !== targetDbName) {
    console.error(`FATAL: Database name is '${dbName}', expected target database '${targetDbName}'!`);
    process.exit(1);
  }

  const isApproved =
    dbName === 'phase12_acceptance_clean' ||
    dbName === 'phase11_acceptance_clean' ||
    dbName === 'phase10_acceptance_clean' ||
    dbName === 'phase9_acceptance_clean' ||
    dbName === 'phase8_acceptance_clean' ||
    dbName === 'phase7_acceptance_clean' ||
    dbName === 'phase7_repro_clean' ||
    dbName.startsWith('phase12_sandbox_') ||
    dbName.startsWith('phase11_sandbox_') ||
    dbName.startsWith('phase10_sandbox_') ||
    dbName.startsWith('phase9_sandbox_') ||
    dbName.startsWith('phase8_sandbox_') ||
    dbName.startsWith('phase7_sandbox_');
  if (!isApproved) {
    console.error(`FATAL: Database name is '${dbName}', which is not an approved test database!`);
    process.exit(1);
  }

  if (host !== 'aws-0-eu-west-1.pooler.supabase.com') {
    console.error(`FATAL: Database host is '${host}', expected strictly dev host 'aws-0-eu-west-1.pooler.supabase.com'!`);
    process.exit(1);
  }

  if (!user.startsWith('postgres.virecinrnuhpbadrswjj')) {
    console.error(`FATAL: Database username is '${user}', expected strictly dev project connection format!`);
    process.exit(1);
  }

  console.log('Safety Guard passed.');
}

if (require.main === module) {
  runSafetyCheck();
}

module.exports = { runSafetyCheck };
