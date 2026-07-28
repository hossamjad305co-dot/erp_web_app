const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

async function applyMigration() {
  const dbUrl = (process.env.DATABASE_URL || '').replace(/phase11_acceptance_clean/g, 'phase12_acceptance_clean');
  const urlObj = new URL(dbUrl.replace(/\?sslmode=require$/, ''));
  const port = (urlObj.hostname.includes('pooler.supabase.com') && Number(urlObj.port) === 5432) ? 6543 : Number(urlObj.port || 5432);

  const client = new Client({
    user: urlObj.username,
    password: urlObj.password,
    host: urlObj.hostname,
    port,
    database: 'phase12_acceptance_clean',
    ssl: { rejectUnauthorized: false }
  });

  await client.connect();
  console.log('Connected to phase12_acceptance_clean');

  const sqlPath = path.join(__dirname, '../database/migrations/0029_phase12_purchasing_integrity.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  await client.query(sql);
  console.log('Successfully applied migration 0029_phase12_purchasing_integrity.sql');

  await client.end();
}

applyMigration().catch(err => {
  console.error('Error applying migration 0029:', err);
  process.exit(1);
});
