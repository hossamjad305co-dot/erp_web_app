// database/scripts/verify-db.js
require('dotenv').config();
const { Client } = require('pg');

const targetDbName = process.argv[2] || process.env.EXPECTED_MIGRATION_DATABASE || process.env.TARGET_DATABASE;
let connectionString = process.env.DATABASE_URL || 'postgresql://postgres@127.0.0.1:5433/erp';
if (targetDbName) {
  try {
    const u = new URL(connectionString);
    u.pathname = `/${targetDbName}`;
    connectionString = u.toString();
  } catch (_) {}
}

const expectedTables = [
  'companies', 'roles', 'users', 'permissions', 'currencies', 'accounts',
  'products', 'customers', 'suppliers', 'settings', 'notifications',
  'audit_logs', 'audit_trail_logs', 'print_logs', 'sales_invoices',
  'sales_invoice_items', 'purchase_invoices', 'purchase_invoice_items',
  'inventory_movements', 'cashbox_transactions', 'expenses',
  'journal_entries', 'journal_entry_lines', 'attachments',
  'user_dashboard_settings', 'sales_returns', 'sales_return_items',
  'purchase_returns', 'purchase_return_items', 'waste_transactions',
  'deleted_records', 'backups',
  'draft_invoices', 'draft_invoice_items', 'expense_categories',
  'recurring_expenses', 'employees', 'employee_advances', 'payroll_runs',
  'payroll_items', 'employee_attendance', 'salary_payments', 'fixed_assets',
  'asset_depreciation_schedule', 'asset_transactions', 'bom_formulas',
  'bom_items', 'manufacturing_operations', 'restaurant_orders',
  'restaurant_order_items', 'report_favorites', 'report_saved_filters',
  'report_saved_layouts', 'report_templates', 'report_schedules',
  'report_custom_definitions', 'report_pivot_definitions',
  'report_background_jobs', 'report_materialized_cache', 'report_audit_logs'
];

const requiredIndexes = [
  'users_pkey',
  'roles_pkey',
  'companies_pkey',
  'settings_pkey',
  'products_code_key',
  'customers_code_key',
  'suppliers_code_key',
  'sales_invoices_pkey',
  'purchase_invoices_pkey',
  'ux_permissions_role_module',
  'ux_cashbox_transactions_company_ref',
  'ux_expenses_company_voucher',
  'ux_report_favorites_user_target',
  'ux_report_cache_key'
];

const numericColumns = [
  ['accounts', 'opening_balance'],
  ['accounts', 'current_balance'],
  ['products', 'purchase_price'],
  ['products', 'retail_price'],
  ['products', 'wholesale_price'],
  ['products', 'current_stock'],
  ['customers', 'opening_balance'],
  ['customers', 'current_balance'],
  ['suppliers', 'opening_balance'],
  ['suppliers', 'current_balance'],
  ['sales_invoices', 'grand_total'],
  ['sales_invoices', 'paid_amount'],
  ['sales_invoices', 'remaining_amount'],
  ['sales_invoice_items', 'quantity'],
  ['sales_invoice_items', 'unit_price'],
  ['purchase_invoices', 'grand_total'],
  ['purchase_invoices', 'paid_amount'],
  ['purchase_invoices', 'remaining_amount'],
  ['purchase_invoice_items', 'quantity'],
  ['purchase_invoice_items', 'unit_price'],
  ['inventory_movements', 'quantity'],
  ['cashbox_transactions', 'amount'],
  ['expenses', 'amount'],
  ['journal_entry_lines', 'debit'],
  ['journal_entry_lines', 'credit'],
  ['fixed_assets', 'purchase_cost'],
  ['fixed_assets', 'accumulated_depreciation'],
  ['fixed_assets', 'net_book_value'],
  ['payroll_items', 'net_salary'],
  ['waste_transactions', 'quantity']
];

function shouldUseSsl(url) {
  return /sslmode=require/i.test(url)
    || /supabase\.(co|com)/i.test(url)
    || process.env.PGSSLMODE === 'require';
}

function maskConnectionString(url) {
  return url.replace(/:([^:@/?]+)@/, ':****@');
}

async function main() {
  let connStr = connectionString;
  const hasSslParam = connStr.includes('sslmode') || connStr.includes('sslcert') || connStr.includes('sslkey') || connStr.includes('sslrootcert');
  if (hasSslParam) {
    connStr = connStr.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
  }
  const failures = [];
  const fail = (message) => {
    failures.push(message);
    console.error(`[FAIL] ${message}`);
  };
  const pass = (message) => console.log(`[OK] ${message}`);

  console.log('=== ERP Database Verification ===');
  console.log(`Database: ${maskConnectionString(connectionString)}`);

  let client;
  try {
    let connected = false;
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        client = new Client({
          connectionString: connStr,
          ssl: (shouldUseSsl(connectionString) || hasSslParam) ? { rejectUnauthorized: false } : undefined
        });
        await client.connect();
        connected = true;
        break;
      } catch (e) {
        if (client) await client.end().catch(() => {});
        if (attempt === 5) throw e;
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
    pass('PostgreSQL connection established');

    const tablesRes = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `);
    const existingTables = new Set(tablesRes.rows.map((row) => row.table_name));
    const missingTables = expectedTables.filter((table) => !existingTables.has(table));
    if (missingTables.length === 0) {
      pass(`All ${expectedTables.length} required tables exist`);
    } else {
      fail(`Missing tables: ${missingTables.join(', ')}`);
    }

    const settingsPkRes = await client.query(`
      SELECT kcu.column_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
       AND tc.table_schema = kcu.table_schema
      WHERE tc.table_schema = 'public'
        AND tc.table_name = 'settings'
        AND tc.constraint_type = 'PRIMARY KEY'
      ORDER BY kcu.ordinal_position;
    `);
    const settingsPk = settingsPkRes.rows.map(r => r.column_name);
    if (JSON.stringify(settingsPk) === JSON.stringify(['company_id', 'name'])) {
      pass('settings primary key is (company_id, name)');
    } else {
      fail(`settings primary key is [${settingsPk.join(', ')}], expected [company_id, name]`);
    }

    const indexesRes = await client.query(`
      SELECT indexname FROM pg_indexes WHERE schemaname = 'public';
    `);
    const indexes = new Set(indexesRes.rows.map((row) => row.indexname));
    const missingIndexes = requiredIndexes.filter((index) => !indexes.has(index));
    if (missingIndexes.length === 0) {
      pass('Required uniqueness/index protections exist');
    } else {
      fail(`Missing required indexes: ${missingIndexes.join(', ')}`);
    }

    const numericProblems = [];
    for (const [tableName, columnName] of numericColumns) {
      const res = await client.query(`
        SELECT data_type
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2;
      `, [tableName, columnName]);
      if (res.rows.length === 0) {
        numericProblems.push(`${tableName}.${columnName} missing`);
      } else if (res.rows[0].data_type !== 'numeric') {
        numericProblems.push(`${tableName}.${columnName} is ${res.rows[0].data_type}`);
      }
    }
    if (numericProblems.length === 0) {
      pass('Financial amount, rate, and quantity columns use NUMERIC');
    } else {
      fail(`Numeric precision problems: ${numericProblems.join('; ')}`);
    }

    const doublePrecisionRes = await client.query(`
      SELECT table_name, column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = ANY($1)
        AND data_type = 'double precision'
      ORDER BY table_name, ordinal_position;
    `, [expectedTables]);
    if (doublePrecisionRes.rows.length === 0) {
      pass('No application table columns remain DOUBLE PRECISION');
    } else {
      fail(`DOUBLE PRECISION columns remain: ${doublePrecisionRes.rows.map((row) => `${row.table_name}.${row.column_name}`).join(', ')}`);
    }

    const prefixRes = await client.query(`
      SELECT name
      FROM settings
      WHERE name IN (
        'Prefix Sales Invoice',
        'Prefix Purchase Invoice',
        'Prefix Receipt Voucher',
        'Prefix Payment Voucher'
      )
      GROUP BY name;
    `);
    if (prefixRes.rows.length === 4) {
      pass('Required voucher/invoice prefix settings exist');
    } else {
      fail(`Expected 4 prefix settings, found ${prefixRes.rows.length}`);
    }

    const journalImbalanceRes = await client.query(`
      SELECT je.journal_id,
             COALESCE(SUM(jel.debit), 0) AS debit,
             COALESCE(SUM(jel.credit), 0) AS credit
      FROM journal_entries je
      JOIN journal_entry_lines jel ON jel.journal_id = je.journal_id
      WHERE je.deleted_at IS NULL AND jel.deleted_at IS NULL
      GROUP BY je.journal_id
      HAVING ABS(COALESCE(SUM(jel.debit), 0) - COALESCE(SUM(jel.credit), 0)) > 0.01
      LIMIT 10;
    `);
    if (journalImbalanceRes.rows.length === 0) {
      pass('All posted journals are balanced');
    } else {
      fail(`Unbalanced journal entries found: ${journalImbalanceRes.rows.map((row) => row.journal_id).join(', ')}`);
    }

    const accountMismatchRes = await client.query(`
      WITH journal_movements AS (
        SELECT je.company_id,
               jel.account_code,
               COALESCE(SUM(jel.debit), 0) AS debit,
               COALESCE(SUM(jel.credit), 0) AS credit
        FROM journal_entries je
        JOIN journal_entry_lines jel ON jel.journal_id = je.journal_id
        WHERE je.deleted_at IS NULL AND jel.deleted_at IS NULL
        GROUP BY je.company_id, jel.account_code
      ),
      account_movements AS (
        SELECT a.company_id,
               a.account_code,
               a.opening_balance::numeric AS opening_balance,
               a.current_balance::numeric AS current_balance,
               CASE
                 WHEN lower(a.nature) = 'debit'
                   THEN COALESCE(jm.debit, 0) - COALESCE(jm.credit, 0)
                 ELSE COALESCE(jm.credit, 0) - COALESCE(jm.debit, 0)
               END AS movement
        FROM accounts a
        LEFT JOIN journal_movements jm
          ON jm.company_id = a.company_id
         AND jm.account_code = a.account_code
        WHERE a.deleted_at IS NULL
      )
      SELECT company_id, account_code, current_balance, opening_balance + movement AS expected_balance
      FROM account_movements
      WHERE ABS(current_balance - (opening_balance + movement)) > 0.01
      LIMIT 10;
    `);
    if (accountMismatchRes.rows.length === 0) {
      pass('Account balances reconcile to opening balances plus journal movements');
    } else {
      fail(`Account balance mismatches: ${accountMismatchRes.rows.map((row) => `${row.company_id}/${row.account_code}`).join(', ')}`);
    }

    const stockMismatchRes = await client.query(`
      WITH stock_movements AS (
        SELECT p.company_id,
               p.id AS product_id,
               p.current_stock::numeric AS current_stock,
               COALESCE(SUM(
                 CASE
                   WHEN im.movement_type IN ('Purchase', 'Sale Return', 'Adjustment In', 'Opening Stock') THEN im.quantity
                   WHEN im.movement_type IN ('Sale', 'Purchase Return', 'Adjustment Out', 'Inventory Loss') THEN -im.quantity
                   ELSE 0
                 END
               ), 0) AS expected_stock
        FROM products p
        LEFT JOIN inventory_movements im
          ON im.product_id = p.id
         AND im.company_id = p.company_id
         AND im.deleted_at IS NULL
        WHERE p.deleted_at IS NULL
        GROUP BY p.company_id, p.id, p.current_stock
      )
      SELECT company_id, product_id, current_stock, expected_stock
      FROM stock_movements
      WHERE ABS(current_stock - expected_stock) > 0.000001
      LIMIT 10;
    `);
    if (stockMismatchRes.rows.length === 0) {
      pass('Product stock reconciles to inventory movements');
    } else {
      fail(`Product stock mismatches: ${stockMismatchRes.rows.map((row) => `${row.company_id}/${row.product_id}`).join(', ')}`);
    }

    const customerMismatchRes = await client.query(`
      WITH invoice_totals AS (
        SELECT company_id,
               customer_id,
               COALESCE(SUM(remaining_amount * exchange_rate), 0) AS invoice_balance
        FROM sales_invoices
        WHERE deleted_at IS NULL
        GROUP BY company_id, customer_id
      ),
      receipt_totals AS (
        SELECT company_id,
               party_id AS customer_id,
               COALESCE(SUM(amount * exchange_rate), 0) AS receipt_amount
        FROM cashbox_transactions
        WHERE deleted_at IS NULL
          AND transaction_type = 'Receipt'
          AND party_type = 'Customer'
        GROUP BY company_id, party_id
      ),
      return_totals AS (
        SELECT company_id,
               customer_id,
               COALESCE(SUM(grand_total * exchange_rate), 0) AS return_amount
        FROM sales_returns
        WHERE deleted_at IS NULL
          AND refund_method = 'Store Credit'
        GROUP BY company_id, customer_id
      )
      SELECT c.company_id,
             c.id AS customer_id,
             c.current_balance::numeric AS current_balance,
             c.opening_balance::numeric
               + COALESCE(i.invoice_balance, 0)
               - COALESCE(r.receipt_amount, 0)
               - COALESCE(sr.return_amount, 0) AS expected_balance
      FROM customers c
      LEFT JOIN invoice_totals i
        ON i.company_id = c.company_id
       AND i.customer_id = c.id
      LEFT JOIN receipt_totals r
        ON r.company_id = c.company_id
       AND r.customer_id = c.id
      LEFT JOIN return_totals sr
        ON sr.company_id = c.company_id
       AND sr.customer_id = c.id
      WHERE c.deleted_at IS NULL
        AND ABS(
          c.current_balance::numeric - (
            c.opening_balance::numeric
            + COALESCE(i.invoice_balance, 0)
            - COALESCE(r.receipt_amount, 0)
            - COALESCE(sr.return_amount, 0)
          )
        ) > 0.01
      LIMIT 10;
    `);
    if (customerMismatchRes.rows.length === 0) {
      pass('Customer balances reconcile to invoices, receipts, returns, and opening balances');
    } else {
      fail(`Customer balance mismatches: ${customerMismatchRes.rows.map((row) => `${row.company_id}/${row.customer_id}`).join(', ')}`);
    }

    const supplierMismatchRes = await client.query(`
      WITH invoice_totals AS (
        SELECT company_id,
               supplier_id,
               COALESCE(SUM(remaining_amount * exchange_rate), 0) AS invoice_balance
        FROM purchase_invoices
        WHERE deleted_at IS NULL
        GROUP BY company_id, supplier_id
      ),
      payment_totals AS (
        SELECT company_id,
               party_id AS supplier_id,
               COALESCE(SUM(amount * exchange_rate), 0) AS payment_amount
        FROM cashbox_transactions
        WHERE deleted_at IS NULL
          AND transaction_type = 'Payment'
          AND party_type = 'Supplier'
        GROUP BY company_id, party_id
      ),
      return_totals AS (
        SELECT company_id,
               supplier_id,
               COALESCE(SUM(grand_total * exchange_rate), 0) AS return_amount
        FROM purchase_returns
        WHERE deleted_at IS NULL
          AND refund_method = 'Store Credit'
        GROUP BY company_id, supplier_id
      )
      SELECT s.company_id,
             s.id AS supplier_id,
             s.current_balance::numeric AS current_balance,
             s.opening_balance::numeric
               + COALESCE(i.invoice_balance, 0)
               - COALESCE(p.payment_amount, 0)
               - COALESCE(pr.return_amount, 0) AS expected_balance
      FROM suppliers s
      LEFT JOIN invoice_totals i
        ON i.company_id = s.company_id
       AND i.supplier_id = s.id
      LEFT JOIN payment_totals p
        ON p.company_id = s.company_id
       AND p.supplier_id = s.id
      LEFT JOIN return_totals pr
        ON pr.company_id = s.company_id
       AND pr.supplier_id = s.id
      WHERE s.deleted_at IS NULL
        AND ABS(
          s.current_balance::numeric - (
            s.opening_balance::numeric
            + COALESCE(i.invoice_balance, 0)
            - COALESCE(p.payment_amount, 0)
            - COALESCE(pr.return_amount, 0)
          )
        ) > 0.01
      LIMIT 10;
    `);
    if (supplierMismatchRes.rows.length === 0) {
      pass('Supplier balances reconcile to invoices, payments, returns, and opening balances');
    } else {
      fail(`Supplier balance mismatches: ${supplierMismatchRes.rows.map((row) => `${row.company_id}/${row.supplier_id}`).join(', ')}`);
    }

    if (failures.length > 0) {
      console.error(`\nVerification failed with ${failures.length} issue(s).`);
      process.exitCode = 1;
      return;
    }

    console.log('\nDATABASE VERIFICATION COMPLETED SUCCESSFULLY');
  } catch (err) {
    console.error('[FAIL] Unexpected verification error:', err);
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => undefined);
  }
}

main();
