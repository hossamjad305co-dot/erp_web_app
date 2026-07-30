// database/scripts/migrate.js
require('dotenv').config();
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

// Load environment variables (fallback to default)
let connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/erp';
if (process.env.RUN_TEST_MIGRATION === 'true') {
  connectionString = connectionString.replace(/\/postgres(\?|$)/, '/postgres_test$1');
  console.log('Redirecting connection to isolated test database: postgres_test');
}

async function run() {
  console.log('Starting PostgreSQL migrations...');
  // Parse connection string to extract components for Supabase pooler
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
    console.log('Connected to PostgreSQL database.');

    // 1. Create migrations history table
    await client.query(`
      CREATE TABLE IF NOT EXISTS _migrations_history (
        id SERIAL PRIMARY KEY,
        migration_name VARCHAR(255) UNIQUE NOT NULL,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 2. Read migration files
    const migrationsDir = path.join(__dirname, '..', 'migrations');
    if (!fs.existsSync(migrationsDir)) {
      console.error(`Migrations directory not found at: ${migrationsDir}`);
      process.exit(1);
    }

    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort(); // Sort alphabetically to guarantee execution sequence

    console.log(`Found ${files.length} migration file(s).`);

    // 3. Process each migration
    for (const file of files) {
      // Check if migration is already applied
      const res = await client.query('SELECT 1 FROM _migrations_history WHERE migration_name = $1', [file]);
      if (res.rows.length > 0) {
        console.log(`Migration ${file} is already applied. Skipping.`);
        continue;
      }

      console.log(`Applying migration: ${file}...`);
      const filePath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(filePath, 'utf8');

      // Execute SQL content in a transaction
      await client.query('BEGIN;');
      try {
        await client.query(`
          SELECT set_config('app.tenant_id', 'a0000000-0000-0000-0000-000000000001', true),
                 set_config('app.tenant_code', 'TNT-DEFAULT', true),
                 set_config('app.tenant_name_ar', 'شركة الرزاق الاستثمارية', true),
                 set_config('app.tenant_name_en', 'Al-Razzaq Investment Company', true),
                 set_config('app.tenant_name', 'Al-Razzaq Investment Company', true),
                 set_config('app.default_branch_code', 'BR-01', true),
                 set_config('app.default_branch_name_ar', 'الفرع الرئيسي', true),
                 set_config('app.default_branch_name_en', 'Main Branch', true),
                 set_config('app.default_branch_name', 'Main Branch', true),
                 set_config('app.fiscal_year_code', 'FY2026', true),
                 set_config('app.fiscal_year_name_ar', 'السنة المالية 2026', true),
                 set_config('app.fiscal_year_name_en', 'Fiscal Year 2026', true),
                 set_config('app.fiscal_year_name', 'Fiscal Year 2026', true),
                 set_config('app.fiscal_year_status', 'Open', true),
                 set_config('app.fiscal_year_start_date', '2026-01-01', true),
                 set_config('app.fiscal_year_end_date', '2026-12-31', true);
        `);
        await client.query(sql);
        await client.query('INSERT INTO _migrations_history (migration_name) VALUES ($1);', [file]);
        await client.query('COMMIT;');
        console.log(`Successfully applied migration: ${file}`);
      } catch (err) {
        await client.query('ROLLBACK;');
        console.error(`Failed to apply migration: ${file}. Transaction rolled back.`);
        throw err;
      }
    }

    console.log('All migrations completed successfully.');
  } catch (err) {
    console.error('Migration execution failed:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
