// database/scripts/reset-phase3-db.js
require('dotenv').config();
const { Client } = require('pg');

const targetUrl = 'postgresql://postgres.virecinrnuhpbadrswjj:Jxxsy6L6Apbk5114@aws-0-eu-west-1.pooler.supabase.com:5432/phase3_recovery_acceptance_clean';

async function resetSchema() {
  const client = new Client({ connectionString: targetUrl, ssl: { rejectUnauthorized: false } });
  try {
    await client.connect();
    console.log('Re-creating schema public on phase3_recovery_acceptance_clean...');
    await client.query('DROP SCHEMA public CASCADE;');
    await client.query('CREATE SCHEMA public;');
    await client.query('GRANT ALL ON SCHEMA public TO postgres;');
    await client.query('GRANT ALL ON SCHEMA public TO public;');
    console.log('Schema public recreated cleanly!');
  } catch (err) {
    console.error('Failed to reset schema:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

resetSchema();
