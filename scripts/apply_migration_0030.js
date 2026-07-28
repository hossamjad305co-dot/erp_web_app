const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function applyMigration() {
  let cleanUrl = process.env.DATABASE_URL || '';
  if (cleanUrl.includes('sslmode')) {
    cleanUrl = cleanUrl.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
  }
  const urlObj = new URL(cleanUrl);
  urlObj.pathname = '/phase13_acceptance_clean';

  const client = new Client({
    user: urlObj.username,
    password: urlObj.password,
    host: urlObj.hostname,
    port: (urlObj.hostname.includes('pooler.supabase.com') && Number(urlObj.port) === 5432) ? 6543 : Number(urlObj.port),
    database: 'phase13_acceptance_clean',
    ssl: { rejectUnauthorized: false }
  });

  await client.connect();
  console.log('Connected to phase13_acceptance_clean');

  const sqlPath = path.join(__dirname, '../database/migrations/0030_phase13_ap_payments_expenses.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  await client.query(sql);
  console.log('Successfully applied migration 0030_phase13_ap_payments_expenses.sql');

  const res = await client.query("SELECT * FROM _migrations_history WHERE id = 30");
  console.log('Applied migration record:', res.rows[0]);

  await client.end();
}

applyMigration().catch(err => {
  console.error('Error applying migration 0030:', err);
  process.exit(1);
});
