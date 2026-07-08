const { Client } = require('pg');
require('dotenv').config();

let connectionString = process.env.DATABASE_URL;
const hasSslParam = connectionString.includes('sslmode') || connectionString.includes('sslcert') || connectionString.includes('sslkey') || connectionString.includes('sslrootcert');
if (hasSslParam) {
  connectionString = connectionString.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
}

async function main() {
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  await client.connect();
  
  const cos = await client.query('SELECT id, name_ar, name_en FROM companies');
  const users = await client.query('SELECT id, company_id, username, fullname, role FROM users');
  const settings = await client.query('SELECT name, company_id, value FROM settings');
  
  console.log('Companies:', cos.rows);
  console.log('Users:', users.rows);
  console.log('Settings:', settings.rows);
  
  await client.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
