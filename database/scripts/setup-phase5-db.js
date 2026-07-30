// database/scripts/setup-phase5-db.js
require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

async function setupPhase5Db() {
  let connStr = process.env.DATABASE_URL;
  if (!connStr) {
    console.error('DATABASE_URL not set.');
    process.exit(1);
  }

  // Target database name: phase5_recovery_acceptance_clean
  const baseConn = connStr.substring(0, connStr.lastIndexOf('/'));
  const params = connStr.includes('?') ? connStr.substring(connStr.indexOf('?')) : '';
  const targetDbUrl = `${baseConn}/phase5_recovery_acceptance_clean${params}`;

  console.log('Connecting to database host to provision phase5_recovery_acceptance_clean...');

  const masterPool = new Pool({
    connectionString: `${baseConn}/postgres${params}`,
    ssl: { rejectUnauthorized: false }
  });

  const masterClient = await masterPool.connect();
  try {
    const dbExists = await masterClient.query("SELECT 1 FROM pg_database WHERE datname = 'phase5_recovery_acceptance_clean'");
    if (dbExists.rows.length === 0) {
      await masterClient.query('CREATE DATABASE phase5_recovery_acceptance_clean');
      console.log('[OK] Created database phase5_recovery_acceptance_clean');
    } else {
      console.log('[OK] Database phase5_recovery_acceptance_clean already exists');
    }
  } catch (err) {
    console.log('[NOTE] Postgres DB check failed or direct CREATE DATABASE restricted, resetting schema public directly:', err.message);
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
    console.log('Resetting schema public on phase5_recovery_acceptance_clean...');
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

setupPhase5Db().catch(console.error);
