// database/scripts/rebrand-production-db.js
require('dotenv').config();
const { Client } = require('pg');

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL environment variable is missing.');
  process.exit(1);
}

async function run() {
  console.log('Connecting to PostgreSQL database to execute rebrand update...');
  const { URL } = require('url');
  const url = new URL(connectionString.replace(/\?sslmode=require$/, ''));
  const clientConfig = {
    user: url.username,
    password: url.password,
    host: url.hostname,
    port: Number(url.port),
    database: url.pathname.replace(/^\//, ''),
    ssl: { rejectUnauthorized: false }
  };
  const client = new Client(clientConfig);

  try {
    await client.connect();
    console.log('Connected successfully. Executing update queries...');

    // 1. Update company record
    const companyRes = await client.query(`
      UPDATE companies 
      SET name_ar = 'شركة الرزاق الاستثمارية', 
          name_en = 'Al-Razzaq Investment Company' 
      WHERE id = 1 OR name_ar = 'شركة العرض التوضيحي للـ ERP' OR name_ar = 'شركة العروض التوضيحية' OR name_ar = 'Default Company';
    `);
    console.log(`Updated ${companyRes.rowCount} company records.`);

    // 2. Update store name setting
    const settingsRes = await client.query(`
      UPDATE settings 
      SET value = 'شركة الرزاق الاستثمارية' 
      WHERE name = 'Store Name' 
        AND (value = 'شركة العرض التوضيحي للـ ERP' OR value = 'شركة العروض التوضيحية' OR value = 'Default Company' OR value = 'مستودع البركة للمواد الغذائية بالجملة / Al-Barakah Foods');
    `);
    console.log(`Updated ${settingsRes.rowCount} settings records.`);

    console.log('Production database rebrand completed successfully.');
  } catch (err) {
    console.error('Failed to update production database:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
