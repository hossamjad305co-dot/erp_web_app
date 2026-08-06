// database/scripts/setup-phase7-db.js
require('dotenv').config();
const { Pool } = require('pg');

async function setupPhase7Db() {
  let connStr = process.env.DATABASE_URL;
  if (!connStr) {
    console.error('DATABASE_URL not set.');
    process.exit(1);
  }

  const targetDbName = process.argv[2] || 'phase7_recovery_acceptance_clean';

  const baseConn = connStr.substring(0, connStr.lastIndexOf('/'));
  const params = connStr.includes('?') ? connStr.substring(connStr.indexOf('?')) : '';
  const targetDbUrl = `${baseConn}/${targetDbName}${params}`;

  console.log(`Connecting to database host to provision ${targetDbName}...`);

  const masterPool = new Pool({
    connectionString: `${baseConn}/postgres${params}`,
    ssl: { rejectUnauthorized: false }
  });

  const masterClient = await masterPool.connect();
  try {
    const dbExists = await masterClient.query("SELECT 1 FROM pg_database WHERE datname = $1", [targetDbName]);
    if (dbExists.rows.length === 0) {
      await masterClient.query(`CREATE DATABASE ${targetDbName}`);
      console.log(`[OK] Created database ${targetDbName}`);
    } else {
      console.log(`[OK] Database ${targetDbName} already exists`);
    }
  } catch (err) {
    console.log('[NOTE] Postgres DB check failed or direct CREATE DATABASE restricted:', err.message);
  } finally {
    masterClient.release();
    await masterPool.end();
  }

  const targetPool = new Pool({
    connectionString: targetDbUrl,
    ssl: { rejectUnauthorized: false }
  });

  const targetClient = await targetPool.connect();
  try {
    console.log(`Resetting schema public on ${targetDbName}...`);
    await targetClient.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND pid != pg_backend_pid();");
    await targetClient.query('DROP SCHEMA IF EXISTS public CASCADE;');
    await targetClient.query('CREATE SCHEMA public;');
    await targetClient.query('GRANT ALL ON SCHEMA public TO postgres;');
    await targetClient.query('GRANT ALL ON SCHEMA public TO public;');
    console.log('[OK] Schema public reset cleanly.');
  } finally {
    targetClient.release();
    await targetPool.end();
  }
}

setupPhase7Db().catch(console.error);
