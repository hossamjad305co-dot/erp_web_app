// database/scripts/backup-restore.js
require('dotenv').config();
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/erp';
const backupLimit = parseInt(process.env.MAX_BACKUPS || '10', 10);
const backupsDir = path.join(process.cwd(), 'database', 'backups');

const tablesOrder = [
  'companies',
  'roles',
  'users',
  'permissions',
  'currencies',
  'accounts',
  'products',
  'customers',
  'suppliers',
  'settings',
  'notifications',
  'audit_logs',
  'audit_trail_logs',
  'print_logs',
  'report_favorites',
  'report_saved_filters',
  'report_saved_layouts',
  'report_templates',
  'report_schedules',
  'report_custom_definitions',
  'report_pivot_definitions',
  'report_background_jobs',
  'report_materialized_cache',
  'report_audit_logs',
  'draft_invoices',
  'draft_invoice_items',
  'expense_categories',
  'recurring_expenses',
  'employees',
  'employee_attendance',
  'salary_payments',
  'employee_advances',
  'payroll_runs',
  'payroll_items',
  'fixed_assets',
  'asset_depreciation_schedule',
  'asset_transactions',
  'bom_formulas',
  'bom_items',
  'manufacturing_operations',
  'restaurant_orders',
  'restaurant_order_items',
  'waste_transactions',
  'sales_invoices',
  'sales_invoice_items',
  'purchase_invoices',
  'purchase_invoice_items',
  'inventory_movements',
  'cashbox_transactions',
  'expenses',
  'journal_entries',
  'journal_entry_lines',
  'attachments',
  'user_dashboard_settings',
  'sales_returns',
  'sales_return_items',
  'purchase_returns',
  'purchase_return_items',
  'deleted_records',
  'backups'
];

// Ensure backups directory exists
if (!fs.existsSync(backupsDir)) {
  fs.mkdirSync(backupsDir, { recursive: true });
}

async function getClient() {
  let connStr = connectionString;
  console.log('Connecting to:', connStr.replace(/:([^:@/?]+)@/, ':****@'));
  const hasSslParam = connStr.includes('sslmode') || connStr.includes('sslcert') || connStr.includes('sslkey') || connStr.includes('sslrootcert');
  if (hasSslParam) {
    connStr = connStr.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
  }
  try {
    const client = new Client({
      connectionString: connStr,
      ssl: (connStr.includes('supabase') || connStr.includes('pooler') || hasSslParam) ? { rejectUnauthorized: false } : undefined
    });
    await client.connect();
    return client;
  } catch (connectErr) {
    console.error('Failed to connect to database in getClient():', connectErr);
    throw connectErr;
  }
}

// Backup database
async function backup(backupName = 'manual_backup') {
  console.log(`Starting database backup: ${backupName}...`);
  const client = await getClient();
  const backupData = {
    version: '1.0',
    timestamp: new Date().toISOString(),
    tables: {}
  };

  try {
    for (const table of tablesOrder) {
      console.log(`Dumping table: ${table}...`);
      const res = await client.query(`SELECT * FROM ${table}`);
      backupData.tables[table] = res.rows;
    }

    // Convert to JSON and compress with Gzip
    const jsonStr = JSON.stringify(backupData, null, 2);
    const compressed = zlib.gzipSync(Buffer.from(jsonStr));

    const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${backupName}_${timestampStr}.json.gz`;
    const destPath = path.join(backupsDir, filename);

    fs.writeFileSync(destPath, compressed);
    console.log(`Backup successfully saved to: ${destPath}`);
    console.log(`Backup size: ${(compressed.length / 1024).toFixed(2)} KB`);

    // Prune old backups if count exceeds limit
    pruneOldBackups();
  } catch (err) {
    console.error('Backup failed:', err);
    throw err;
  } finally {
    await client.end();
  }
}

// Restore database from backup
async function restore(backupFilePath) {
  if (!fs.existsSync(backupFilePath)) {
    console.error(`Backup file not found at: ${backupFilePath}`);
    process.exit(1);
  }

  console.log(`Restoring database from: ${backupFilePath}...`);
  const client = await getClient();

  try {
    // Read and decompress
    const compressed = fs.readFileSync(backupFilePath);
    const decompressed = zlib.gunzipSync(compressed).toString('utf8');
    const backupData = JSON.parse(decompressed);

    // Verify integrity
    if (!backupData.version || !backupData.tables) {
      throw new Error('Invalid backup file format / integrity check failed.');
    }
    console.log('Integrity check passed. File verified.');

    // Clean tables in reverse order
    console.log('Cleaning existing tables...');
    for (let i = tablesOrder.length - 1; i >= 0; i--) {
      await client.query(`TRUNCATE TABLE ${tablesOrder[i]} CASCADE;`);
    }

    // Insert rows in topological order
    for (const table of tablesOrder) {
      const rows = backupData.tables[table] || [];
      if (rows.length === 0) continue;

      console.log(`Restoring table ${table} (${rows.length} rows)...`);
      const columns = Object.keys(rows[0]);
      const colNames = columns.join(', ');
      const placeholders = columns.map((_, idx) => `$${idx + 1}`).join(', ');
      const query = `INSERT INTO ${table} (${colNames}) VALUES (${placeholders});`;

      await client.query('BEGIN;');
      try {
        for (const row of rows) {
          const values = columns.map(col => row[col]);
          await client.query(query, values);
        }
        await client.query('COMMIT;');
      } catch (err) {
        await client.query('ROLLBACK;');
        throw err;
      }

      // Reset primary key sequences for Serial column tables
      const hasIdSeq = await client.query(`
        SELECT pg_get_serial_sequence($1, 'id') as seq;
      `, [table]);
      if (hasIdSeq.rows.length > 0 && hasIdSeq.rows[0].seq) {
        await client.query(`
          SELECT setval(pg_get_serial_sequence($1, 'id'), coalesce(max(id), 1)) FROM ${table};
        `, [table]);
      }
    }

    console.log('Database restore completed successfully.');
  } catch (err) {
    console.error('Restore failed:', err);
    throw err;
  } finally {
    await client.end();
  }
}

// Prune old backup files to keep within configured limits
function pruneOldBackups() {
  const files = fs.readdirSync(backupsDir)
    .filter(f => f.endsWith('.json.gz'))
    .map(f => ({
      name: f,
      time: fs.statSync(path.join(backupsDir, f)).mtime.getTime()
    }))
    .sort((a, b) => b.time - a.time); // Sort newest first

  if (files.length > backupLimit) {
    const toDelete = files.slice(backupLimit);
    console.log(`Pruning ${toDelete.length} old backup(s)...`);
    for (const file of toDelete) {
      const filePath = path.join(backupsDir, file.name);
      fs.unlinkSync(filePath);
      console.log(`Pruned backup file: ${file.name}`);
    }
  }
}

// Command execution helper
const args = process.argv.slice(2);
const command = args[0];

if (command === 'backup') {
  backup(args[1] || 'manual_backup').then(() => process.exit(0)).catch(() => process.exit(1));
} else if (command === 'restore') {
  if (!args[1]) {
    console.error('Usage: node database/scripts/backup-restore.js restore [backupFilePath]');
    process.exit(1);
  }
  restore(args[1]).then(() => process.exit(0)).catch(() => process.exit(1));
} else {
  // If imported programmatically
  module.exports = { backup, restore };
}
