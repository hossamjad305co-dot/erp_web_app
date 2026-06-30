// database/scripts/verify-db.js
require('dotenv').config();
const { Client } = require('pg');

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres@127.0.0.1:5433/erp';

const expectedTables = [
  'companies', 'roles', 'users', 'permissions', 'currencies', 'accounts',
  'products', 'customers', 'suppliers', 'sales_invoices', 'sales_invoice_items',
  'purchase_invoices', 'purchase_invoice_items', 'inventory_movements',
  'cashbox_transactions', 'expenses', 'journal_entries', 'journal_entry_lines',
  'settings', 'attachments', 'user_dashboard_settings', 'sales_returns',
  'sales_return_items', 'purchase_returns', 'purchase_return_items',
  'audit_logs', 'print_logs', 'waste_transactions', 'draft_invoices',
  'draft_invoice_items', 'expense_categories', 'recurring_expenses',
  'employees', 'employee_advances', 'payroll_runs', 'payroll_items',
  'fixed_assets', 'asset_depreciation_schedule', 'asset_transactions',
  'deleted_records', 'backups', 'notifications', 'employee_attendance',
  'salary_payments', 'bom_formulas', 'bom_items', 'manufacturing_operations',
  'restaurant_orders', 'restaurant_order_items', 'audit_trail_logs'
];

async function verify() {
  console.log('=== ERP Database Verification ===');
  console.log(`Connecting to database: ${connectionString.replace(/:([^:@]+)@/, ':****@')}`);
  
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
    console.log('✓ PostgreSQL Connection: SUCCESS');
  } catch (connErr) {
    console.error('✗ PostgreSQL Connection: FAILED');
    console.error(connErr.message);
    process.exit(1);
  }

  try {
    // Get all tables in public schema
    const tablesRes = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
    `);
    const existingTables = tablesRes.rows.map(r => r.table_name);
    
    console.log('\n--- 1. Table Verification ---');
    let tablesMissing = 0;
    expectedTables.forEach(t => {
      if (existingTables.includes(t)) {
        // Table exists
      } else {
        console.error(`  ✗ Table ${t} is MISSING!`);
        tablesMissing++;
      }
    });

    if (tablesMissing === 0) {
      console.log(`✓ All ${expectedTables.length} required database tables exist.`);
    } else {
      console.error(`✗ Validation failed: ${tablesMissing} tables are missing.`);
      process.exit(1);
    }

    // 2. Check Key Foreign Keys
    console.log('\n--- 2. Foreign Key Constraint Verification ---');
    const fkRes = await client.query(`
      SELECT tc.table_name, tc.constraint_name
      FROM information_schema.table_constraints AS tc
      WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public';
    `);
    console.log(`✓ Found ${fkRes.rows.length} active foreign key constraints in database.`);
    if (fkRes.rows.length < 10) {
      console.error('✗ Critical error: Too few foreign keys found in the enterprise schema!');
      process.exit(1);
    }

    // 3. Check Indexes
    console.log('\n--- 3. Database Indexes Verification ---');
    const idxRes = await client.query(`
      SELECT indexname FROM pg_indexes WHERE schemaname = 'public';
    `);
    console.log(`✓ Found ${idxRes.rows.length} active indexes in database.`);
    if (idxRes.rows.length < expectedTables.length) {
      console.error('✗ Critical error: Insufficient index definitions detected!');
      process.exit(1);
    }

    // 4. Check Audit Tables
    console.log('\n--- 4. Audit Tables Verification ---');
    const auditRequired = ['audit_logs', 'audit_trail_logs'];
    let auditOk = true;
    auditRequired.forEach(a => {
      if (existingTables.includes(a)) {
        console.log(`  ✓ Audit table '${a}' is present.`);
      } else {
        console.error(`  ✗ Audit table '${a}' is MISSING!`);
        auditOk = false;
      }
    });
    if (!auditOk) {
      console.error('✗ Validation failed: Audit trail components are missing!');
      process.exit(1);
    }

    // 5. Check Invoice Sequences (Prefix settings)
    console.log('\n--- 5. Invoice Sequences Configuration Verification ---');
    const seqSettingsRes = await client.query(`
      SELECT name, value 
      FROM settings 
      WHERE name IN ('Prefix Sales Invoice', 'Prefix Purchase Invoice', 'Prefix Receipt Voucher', 'Prefix Payment Voucher');
    `);
    console.log(`✓ Found ${seqSettingsRes.rows.length} sequence prefix configurations.`);
    if (seqSettingsRes.rows.length < 4) {
      console.error('✗ Critical error: Missing default sequence settings prefixes in configurations table!');
      process.exit(1);
    }
    seqSettingsRes.rows.forEach(r => {
      console.log(`  - Prefix for '${r.name}': "${r.value}"`);
    });

    console.log('\n=============================================');
    console.log('✓ DATABASE VERIFICATION COMPLETED SUCCESSFULLY!');
    console.log('=============================================');
    process.exit(0);

  } catch (err) {
    console.error('✗ An unexpected error occurred during database verification:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

verify();
