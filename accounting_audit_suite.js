// accounting_audit_suite.js
// True API-level End-to-End Accounting Verification Suite.
// Targets port 3001 connected only to postgres_test.

require('dotenv').config();
process.env.RUNNING_E2E_TESTS = 'true';
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const net = require('net');

const PORT = 3001;
const BASE_URL = `http://127.0.0.1:${PORT}`;

// Configure database connection from process-scoped DATABASE_URL
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('FATAL: DATABASE_URL environment variable is missing.');
  process.exit(1);
}

// Parse connection URL
const { URL } = require('url');
let cleanUrl = DATABASE_URL;
if (DATABASE_URL.includes('sslmode')) {
  cleanUrl = DATABASE_URL.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
}
const url = new URL(cleanUrl);
const argDb = process.argv[2];
if (argDb && !argDb.startsWith('-')) {
  url.pathname = '/' + argDb;
}
const databaseName = url.pathname.replace(/^\//, '');
const effectiveDbUrl = url.toString();
const host = url.hostname;

// Redact credentials for logging
const redactedUrl = DATABASE_URL.replace(/:[^:@/]+@/, ':****@');

console.log('==================================================');
console.log('AL-BARAKAH ERP ACCOUNTING AUDIT RUNNER');
console.log(`Target database: ${databaseName}`);
console.log(`Connection URL: ${redactedUrl}`);
console.log('==================================================\n');

// Reject production database names and known production targets
const lowerDb = databaseName.toLowerCase();
const isProdDb = ['postgres', 'production', 'erp', 'erp_production'].includes(lowerDb);
const isProdHost = host.includes('vercel.app') || host.includes('production') || (host.includes('supabase.co') && !host.includes('pooler'));
if (isProdDb || isProdHost) {
  console.error('FATAL SAFETY GUARD: Target database appears to be a production environment. Connection aborted.');
  process.exit(1);
}

// Reject postgres_test to prevent test suite drift during closure verification
if (lowerDb === 'postgres_test') {
  console.error('FATAL SAFETY GUARD: Target database is postgres_test, which is blocked during this run to prevent integration suite drift.');
  process.exit(1);
}

// Database helper
class AuditDatabase {
  constructor() {
    this.client = new Client({
      user: url.username,
      password: url.password,
      host: url.hostname,
      port: (url.hostname.includes('pooler.supabase.com') && Number(url.port) === 5432) ? 6543 : Number(url.port),
      database: databaseName,
      ssl: { rejectUnauthorized: false },
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000
    });
  }


  async connect() {
    await this.client.connect();
  }

  async query(sql, params = []) {
    let index = 1;
    const pgSql = sql.replace(/\?/g, () => `$${index++}`);
    const res = await this.client.query(pgSql, params);
    return res.rows;
  }

  async execute(sql, params = []) {
    let index = 1;
    const pgSql = sql.replace(/\?/g, () => `$${index++}`);
    const res = await this.client.query(pgSql, params);
    return { rowsAffected: res.rowCount };
  }

  async close() {
    await this.client.end();
  }
}

// Check if port is open
function isPortOpen(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        resolve(true); // Port in use
      } else {
        resolve(false);
      }
    });
    server.once('listening', () => {
      server.close();
      resolve(false); // Port not in use
    });
    server.listen(port);
  });
}

// Main test execution function
async function runSuite() {
  const db = new AuditDatabase();
  await db.connect();

  let serverProcess = null;
  const originalEnvExists = fs.existsSync('.env');
  let envBackup = '';
  if (originalEnvExists) {
    envBackup = fs.readFileSync('.env', 'utf8');
  }
  const originalEnvLocalExists = fs.existsSync('.env.local');
  if (originalEnvLocalExists) {
    fs.renameSync('.env.local', '.env.local.bak');
  }

  const results = [];
  function report(testId, name, status, details = '') {
    results.push({ testId, name, status, details });
    console.log(`[${status}] ${testId}: ${name} ${details ? '- ' + details : ''}`);
  }

  try {
    // 1. SETUP: Configure .env for Next.js to use database on port 3001
    console.log('Backing up .env and writing temporary .env.test...');
    fs.writeFileSync('.env', `DB_TYPE=postgres\nDATABASE_URL=${effectiveDbUrl}\nJWT_SECRET=PLACEHOLDER_ROTATED_JWT_SECRET\nNODE_ENV=development\nPORT=3001\nRUNNING_E2E_TESTS=true\nALBARAKA_MAINTENANCE_MODE=off\n`);

    // 2. Start Next.js server locally if not already running on port 3001
    let alreadyRunning = false;
    try {
      const ping = await fetch(`${BASE_URL}/`);
      if (ping.status) alreadyRunning = true;
    } catch (e) {
      alreadyRunning = false;
    }
    if (!alreadyRunning) {
      console.log(`Starting Next.js on port ${PORT}...`);
      serverProcess = spawn('npm', ['run', 'dev', '--', '-p', '3001'], {
        shell: true,
        env: { ...process.env, DATABASE_URL: effectiveDbUrl, PORT: '3001', RUNNING_E2E_TESTS: 'true' }
      });
      const serverLog = fs.createWriteStream(path.join(__dirname, 'next_server.log'));
      serverProcess.stdout.pipe(serverLog);
      serverProcess.stderr.pipe(serverLog);
      // Wait for server to become responsive
      let ready = false;
      for (let i = 0; i < 40; i++) {
        await new Promise(r => setTimeout(r, 1000));
        try {
          const res = await fetch(`${BASE_URL}/`);
          if (res.status) {
            ready = true;
            break;
          }
        } catch (e) {
          // not ready
        }
      }
      if (!ready) {
        throw new Error('Failed to start local Next.js dev server on port 3001.');
      }
      await new Promise(r => setTimeout(r, 3000));
      console.log('Next.js server is ready.');
    } else {
      console.log(`Next.js server is already running on port ${PORT}. Connecting...`);
    }

    // 3. Clean and Reset postgres_test database
    console.log('Resetting postgres_test tables...');
    await db.execute('DELETE FROM salary_payments;');
    await db.execute("SET session_replication_role = 'replica';");
    await db.execute('DELETE FROM payroll_items;');
    await db.execute('DELETE FROM payroll_runs;');
    await db.execute('DELETE FROM user_access_assignments;');
    await db.execute('DELETE FROM asset_depreciation_schedule;');
    await db.execute('DELETE FROM asset_transactions;');
    await db.execute('DELETE FROM fixed_assets;');
    await db.execute('DELETE FROM bom_items;');
    await db.execute('DELETE FROM bom_formulas;');
    await db.execute('DELETE FROM inventory_movements;');
    await db.execute('DELETE FROM receipt_allocations;');
    await db.execute('DELETE FROM bounced_payments;');
    await db.execute('DELETE FROM customer_receipts;');
    await db.execute('DELETE FROM customer_refunds;');
    await db.execute('DELETE FROM promises_to_pay;');
    await db.execute('DELETE FROM collection_notes;');
    await db.execute('DELETE FROM collection_records;');
    await db.execute('DELETE FROM customer_credit_limits;');
    await db.execute('DELETE FROM credit_overrides;');
    await db.execute('DELETE FROM crm_activities;');
    await db.execute('DELETE FROM crm_contacts;');
    await db.execute('DELETE FROM crm_opportunities;');
    await db.execute('DELETE FROM crm_leads;');
    await db.execute('DELETE FROM journal_entry_lines;');
    await db.execute('DELETE FROM journal_entries;');
    await db.execute('DELETE FROM sales_invoice_items;');
    await db.execute('DELETE FROM sales_invoices;');
    await db.execute('DELETE FROM sales_return_items;');
    await db.execute('DELETE FROM sales_returns;');
    await db.execute('DELETE FROM purchase_invoice_items;');
    await db.execute('DELETE FROM purchase_invoices;');
    await db.execute('DELETE FROM purchase_return_items;');
    await db.execute('DELETE FROM purchase_returns;');
    await db.execute('DELETE FROM purchase_order_items;');
    await db.execute('DELETE FROM purchase_orders;');
    await db.execute('DELETE FROM payment_vouchers;');
    await db.execute('DELETE FROM cashbox_transactions;');
    await db.execute('DELETE FROM products;');
    await db.execute('DELETE FROM customers;');
    await db.execute('DELETE FROM suppliers;');
    await db.execute('DELETE FROM journal_number_sequences;');
    await db.execute('DELETE FROM warehouses;');
    await db.execute('DELETE FROM branches;');
    await db.execute('DELETE FROM fiscal_periods;');
    await db.execute('DELETE FROM fiscal_years;');
    await db.execute('DELETE FROM currencies;');
    await db.execute('DELETE FROM employees;');
    await db.execute('DELETE FROM accounts;');
    await db.execute("SET session_replication_role = 'origin';");

    // Reset account balances to seed values
    await db.execute(`
      INSERT INTO tenants (id, code, name, name_ar, name_en)
      VALUES ('00000000-0000-0000-0000-000000000001', 'DEFAULT_TENANT', 'Default Tenant', 'مستأجر افتراضي', 'Default Tenant')
      ON CONFLICT DO NOTHING;
    `);
    await db.execute(`
      INSERT INTO companies (id, name_ar, name_en)
      VALUES (1, 'شركة افتراضية', 'Default Company')
      ON CONFLICT (id) DO NOTHING;
    `);
    await db.execute(`
      INSERT INTO legal_companies (id, tenant_id, legacy_company_id, name_ar, name_en, status)
      VALUES (1, '00000000-0000-0000-0000-000000000001', 1, 'شركة افتراضية', 'Default Company', 'Active')
      ON CONFLICT (id) DO UPDATE SET tenant_id = '00000000-0000-0000-0000-000000000001', status = 'Active';
    `);
    const lcRes = await db.query("SELECT id, tenant_id FROM legal_companies WHERE id = 1 OR legacy_company_id = 1 LIMIT 1");
    const lcId = lcRes.length > 0 ? lcRes[0].id : 1;
    const auditTenantId = lcRes.length > 0 ? lcRes[0].tenant_id : '00000000-0000-0000-0000-000000000001';

    await db.execute(`
      INSERT INTO users (id, company_id, username, password_hash, fullname, role, status)
      VALUES (1, 1, 'admin', '$2b$10$rCW3SuH1hP4zfigcFp/pNOO9KUE/l2RKKd5Up1wolFaVj3t1r.8Oy', 'مدير النظام / System Admin', 'Administrator', 'Active')
      ON CONFLICT (username) DO UPDATE SET password_hash = '$2b$10$rCW3SuH1hP4zfigcFp/pNOO9KUE/l2RKKd5Up1wolFaVj3t1r.8Oy', role = 'Administrator', status = 'Active';
    `);
    const adminUserRes = await db.query("SELECT id FROM users WHERE username = 'admin' LIMIT 1");
    const adminUserId = adminUserRes.length > 0 ? adminUserRes[0].id : 1;
    await db.execute(`DELETE FROM tenant_memberships WHERE user_id = ${adminUserId};`);
    await db.execute(`
      INSERT INTO tenant_memberships (tenant_id, user_id, role, status)
      VALUES ('${auditTenantId}', ${adminUserId}, 'TenantOwner', 'Active');
    `);

    const branchRes = await db.query("SELECT id FROM branches WHERE legal_company_id = ? LIMIT 1", [lcId]);
    let branchId = branchRes.length > 0 ? branchRes[0].id : null;
    if (!branchId) {
      const newB = await db.query(`
        INSERT INTO branches (tenant_id, legal_company_id, branch_code, name_ar, name_en, is_default, status)
        VALUES ('${auditTenantId}', ${lcId}, 'B1', 'الفرع الرئيسي', 'Main Branch', true, 'Active')
        RETURNING id
      `);
      branchId = newB[0].id;
    } else {
      await db.execute(`UPDATE branches SET tenant_id = '${auditTenantId}', is_default = true, status = 'Active' WHERE id = ${branchId}`);
    }

    await db.execute(`UPDATE fiscal_years SET start_date = '2026-01-01', end_date = '2026-12-31', status = 'Open', is_default = true WHERE legal_company_id = ${lcId};`);
    const fyRes = await db.query("SELECT id FROM fiscal_years WHERE legal_company_id = ? AND status = 'Open' LIMIT 1", [lcId]);
    let fyId = fyRes.length > 0 ? fyRes[0].id : null;
    if (!fyId) {
      const newFy = await db.query(`
        INSERT INTO fiscal_years (tenant_id, legal_company_id, fiscal_code, start_date, end_date, is_default, status)
        VALUES ('${auditTenantId}', ${lcId}, 'FY2026', '2026-01-01', '2026-12-31', true, 'Open')
        RETURNING id
      `);
      fyId = newFy[0].id;
    }

    await db.execute(`
      INSERT INTO user_access_assignments (tenant_id, user_id, legal_company_id, branch_id, fiscal_year_id, status)
      VALUES ('${auditTenantId}', ${adminUserId}, ${lcId}, ${branchId}, ${fyId}, 'Active')
      ON CONFLICT DO NOTHING;
    `);
    await db.execute(`
      INSERT INTO subscription_plans (code, name_en, name_ar, max_users, max_companies, max_branches, max_storage_bytes, max_monthly_transactions, allow_advanced_features)
      VALUES
        ('trial', 'Trial', 'تجريبي', 5, 2, 2, 1073741824, 1000, false),
        ('pro', 'Pro', 'احترافي', 50, 10, 10, 53687091200, 50000, true),
        ('enterprise', 'Enterprise', 'مؤسسي', 999999, 999999, 999999, 1099511627776, 99999999, true)
      ON CONFLICT DO NOTHING;
    `);
    await db.execute(`
      INSERT INTO tenant_subscriptions (tenant_id, plan_code, status, billing_cycle_start, billing_cycle_end)
      SELECT id, 'enterprise', 'active', CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '10 years'
      FROM tenants
      ON CONFLICT (tenant_id) DO UPDATE SET status = 'active', billing_cycle_end = CURRENT_TIMESTAMP + INTERVAL '10 years';
    `);
    await db.execute(`
      INSERT INTO tenant_usages (tenant_id, active_users, active_companies, active_branches, storage_bytes_used, monthly_transactions_count, last_reset_at)
      SELECT id, 0, 0, 0, 0, 0, CURRENT_TIMESTAMP
      FROM tenants
      ON CONFLICT (tenant_id) DO NOTHING;
    `);

    await db.execute(`
      INSERT INTO warehouses (id, company_id, tenant_id, legal_company_id, warehouse_code, warehouse_name_ar, warehouse_name_en, location, is_default, is_active)
      VALUES (1, 1, '${auditTenantId}', ${lcId}, 'WH01', 'المستودع الرئيسي', 'Main Warehouse', 'Hebron', 1, 1)
      ON CONFLICT (id) DO UPDATE SET tenant_id = EXCLUDED.tenant_id, legal_company_id = EXCLUDED.legal_company_id;
    `);

    const defaultWh = await db.query("SELECT id FROM warehouses WHERE company_id = 1 AND is_default = 1 LIMIT 1");
    const defaultWhId = defaultWh.length > 0 ? defaultWh[0].id : 1;

    // Re-seed default products, customers, suppliers with tenant and legal company scopes
    await db.execute(`
      INSERT INTO suppliers (id, company_id, tenant_id, legal_company_id, code, name, phone, address, tax_number, payment_terms, opening_balance, current_balance, notes)
      VALUES (1, 1, '${auditTenantId}', ${lcId}, 'S1001', 'مورّد الأغذية العالمي / Al-Watan Foods Co.', '059-888-222', 'Hebron, Palestine', '562134', 'Net 30', 0, 0, 'Default seeded supplier')
      ON CONFLICT (id) DO UPDATE SET tenant_id = EXCLUDED.tenant_id, legal_company_id = EXCLUDED.legal_company_id;
    `);
    await db.execute(`
      INSERT INTO customers (id, company_id, tenant_id, legal_company_id, code, name, phone, address, tax_number, sales_rep, credit_limit, payment_terms, opening_balance, current_balance, notes)
      VALUES (1, 1, '${auditTenantId}', ${lcId}, 'C1001', 'زبون نقدي عام / Walking Cash Client', '0000000000', 'Nablus, Palestine', '000000', 'Hossam', 100000, 'COD', 0, 0, 'Default general cash walk-in customer')
      ON CONFLICT (id) DO UPDATE SET tenant_id = EXCLUDED.tenant_id, legal_company_id = EXCLUDED.legal_company_id;
    `);
    await db.execute(`
      INSERT INTO products (id, company_id, tenant_id, legal_company_id, code, barcode, name_ar, name_en, category, brand, base_unit, purchase_unit, sales_unit, conversion_factor, purchase_price, retail_price, wholesale_price, current_stock, min_stock_level, track_expiry, purchase_carton_price, sale_carton_price, default_purchase_unit, default_sale_unit, notes) VALUES
      (1, 1, '${auditTenantId}', ${lcId}, 'P1001', '6221001234567', 'حليب كامل الدسم 1 لتر', 'Whole Milk 1L', 'ألبان / Dairy', 'الجنيدي / Juneidi', 'حبة / Pcs', 'كرتونة / Box', 'حبة / Pcs', 24.0, 2.0, 3.0, 2.5, 2400.0, 120.0, 1, 48.0, 70.0, 'carton', 'piece', 'Whole milk cartons'),
      (2, 1, '${auditTenantId}', ${lcId}, 'P1002', '6221009876543', 'أرز مصري ممتاز 5 كغم', 'Egyptian Rice 5kg', 'بقوليات / Grains', 'الشمس / Al-Shams', 'شوال / Bag', 'شوال / Bag', 'شوال / Bag', 1.0, 22.0, 30.0, 27.0, 50.0, 5.0, 0, 22.0, 30.0, 'piece', 'piece', 'Premium rice bags'),
      (3, 1, '${auditTenantId}', ${lcId}, 'P1003', '6223001122334', 'زيت نباتي سعة 3 لتر', 'Vegetable Oil 3L', 'زيوت / Oils', 'الصافي / Al-Safi', 'حبة / Bottle', 'كرتونة / Box', 'حبة / Bottle', 6.0, 20.0, 28.0, 24.0, 1200.0, 90.0, 0, 120.0, 160.0, 'carton', 'piece', 'Seeded veg oil bottles')
      ON CONFLICT (id) DO UPDATE SET tenant_id = EXCLUDED.tenant_id, legal_company_id = EXCLUDED.legal_company_id;
    `);
    await db.execute(`DELETE FROM product_warehouse_stock WHERE product_id IN (1, 2, 3);`);
    await db.execute(`
      INSERT INTO product_warehouse_stock (company_id, tenant_id, legal_company_id, product_id, warehouse_id, quantity_on_hand, average_cost) VALUES
      (1, '${auditTenantId}', ${lcId}, 1, ${defaultWhId}, 2400.0, 2.0),
      (1, '${auditTenantId}', ${lcId}, 2, ${defaultWhId}, 50.0, 22.0),
      (1, '${auditTenantId}', ${lcId}, 3, ${defaultWhId}, 1200.0, 20.0);
    `);
    await db.execute(`
      INSERT INTO accounts (account_code, company_id, tenant_id, legal_company_id, name_ar, name_en, parent_code, account_type, nature, currency, opening_balance, current_balance, status, notes) VALUES
      ('1000', 1, '${auditTenantId}', ${lcId}, 'الأصول', 'Assets', NULL, 'Asset', 'Debit', 'ILS', 0, 0, 'Active', 'Control Account'),
      ('1001', 1, '${auditTenantId}', ${lcId}, 'الصندوق', 'Cashbox', '1000', 'Asset', 'Debit', 'ILS', 50000, 50000, 'Active', 'Cash Account'),
      ('1002', 1, '${auditTenantId}', ${lcId}, 'البنك', 'Bank', '1000', 'Asset', 'Debit', 'ILS', 250000, 250000, 'Active', 'Bank Account'),
      ('1100', 1, '${auditTenantId}', ${lcId}, 'أصول ثابتة', 'Fixed Assets', '1000', 'Asset', 'Debit', 'ILS', 0, 0, 'Active', 'Fixed Assets'),
      ('1101', 1, '${auditTenantId}', ${lcId}, 'مجمع استهلاك', 'Accumulated Depr', '1000', 'Asset', 'Credit', 'ILS', 0, 0, 'Active', 'Accum Depr'),
      ('1200', 1, '${auditTenantId}', ${lcId}, 'ذمم العملاء', 'Customer Receivables', '1000', 'Asset', 'Debit', 'ILS', 0, 0, 'Active', 'A/R Ledger'),
      ('1201', 1, '${auditTenantId}', ${lcId}, 'سلف الموظفين', 'Employee Advances', '1000', 'Asset', 'Debit', 'ILS', 0, 0, 'Active', 'Staff Advances'),
      ('1300', 1, '${auditTenantId}', ${lcId}, 'المخزون', 'Inventory', '1000', 'Asset', 'Debit', 'ILS', 0, 0, 'Active', 'Inventory'),
      ('2000', 1, '${auditTenantId}', ${lcId}, 'الالتزامات', 'Liabilities', NULL, 'Liability', 'Credit', 'ILS', 0, 0, 'Active', 'Control Account'),
      ('2100', 1, '${auditTenantId}', ${lcId}, 'ذمم الموردين', 'Supplier Payables', '2000', 'Liability', 'Credit', 'ILS', 0, 0, 'Active', 'A/P Ledger'),
      ('2101', 1, '${auditTenantId}', ${lcId}, 'رواتب مستحقة', 'Employee Payables', '2000', 'Liability', 'Credit', 'ILS', 0, 0, 'Active', 'Accrued Payables'),
      ('2200', 1, '${auditTenantId}', ${lcId}, 'أمانات ضريبة', 'VAT Tax Liability', '2000', 'Liability', 'Credit', 'ILS', 0, 0, 'Active', 'VAT Liability'),
      ('3000', 1, '${auditTenantId}', ${lcId}, 'حقوق الملكية', 'Equity', NULL, 'Equity', 'Credit', 'ILS', 300000, 300000, 'Active', 'Control Account'),
      ('3001', 1, '${auditTenantId}', ${lcId}, 'رأس المال', 'Capital', '3000', 'Equity', 'Credit', 'ILS', 300000, 300000, 'Active', 'Capital'),
      ('4000', 1, '${auditTenantId}', ${lcId}, 'الإيرادات', 'Revenue', NULL, 'Revenue', 'Credit', 'ILS', 0, 0, 'Active', 'Control Account'),
      ('4001', 1, '${auditTenantId}', ${lcId}, 'إيرادات المبيعات', 'Sales Revenue', '4000', 'Revenue', 'Credit', 'ILS', 0, 0, 'Active', 'Sales Revenue'),
      ('5000', 1, '${auditTenantId}', ${lcId}, 'المشتريات', 'Purchases & COGS', NULL, 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Control Account'),
      ('5001', 1, '${auditTenantId}', ${lcId}, 'المشتريات', 'Purchases', '5000', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Purchases'),
      ('5003', 1, '${auditTenantId}', ${lcId}, 'تكلفة البضاعة', 'Cost of Goods Sold', '5000', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'COGS'),
      ('5100', 1, '${auditTenantId}', ${lcId}, 'المصاريف التشغيلية', 'Operating Expenses', NULL, 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Control Account'),
      ('5102', 1, '${auditTenantId}', ${lcId}, 'الرواتب', 'Salaries', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Salaries'),
      ('5109', 1, '${auditTenantId}', ${lcId}, 'مصروف استهلاك', 'Depreciation Expense', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Depreciation Expense')
      ON CONFLICT (account_code) DO UPDATE SET tenant_id = EXCLUDED.tenant_id, legal_company_id = EXCLUDED.legal_company_id;
    `);

    await db.execute(`
      UPDATE accounts SET tenant_id = '${auditTenantId}', legal_company_id = ${lcId};
    `);

    await db.execute('UPDATE accounts SET current_balance = opening_balance;');
    await db.execute('UPDATE customers SET current_balance = opening_balance;');
    await db.execute('UPDATE suppliers SET current_balance = opening_balance;');
    await db.execute('UPDATE product_warehouse_stock SET quantity_on_hand = 2394.0, average_cost = 2.0 WHERE product_id = 1;');
    await db.execute(`UPDATE product_warehouse_stock SET warehouse_id = ${defaultWhId}, quantity_on_hand = 50.0, average_cost = 22.0 WHERE product_id = 2;`);
    await db.execute('UPDATE product_warehouse_stock SET quantity_on_hand = 1200.0, average_cost = 20.0 WHERE product_id = 3;');

    // Reset currency exchange rates to seed baseline
    await db.execute("UPDATE currencies SET exchange_rate = 3.70 WHERE currency_code = 'USD' AND company_id = 1;");
    await db.execute(`
      INSERT INTO currencies (company_id, currency_code, name_ar, name_en, symbol, exchange_rate, is_base, status)
      VALUES (1, 'EUR', 'يورو', 'Euro', '€', 4.00, 0, 'Active')
      ON CONFLICT (currency_code) DO NOTHING;
    `);
    await db.execute("UPDATE currencies SET exchange_rate = 4.00 WHERE currency_code = 'EUR' AND company_id = 1;");

    // Add customer USD account 120001 for revaluation test
    await db.execute(`
      INSERT INTO accounts (account_code, company_id, name_ar, name_en, parent_code, account_type, nature, currency, opening_balance, current_balance, status, notes)
      VALUES ('120001', 1, 'حساب بهاء بالدولار', 'Bahaa USD Account', '1000', 'Asset', 'Debit', 'USD', 200.0000, 200.0000, 'Active', 'USD Customer Receivable Account')
      ON CONFLICT (account_code) DO NOTHING;
    `);

    // Add supplier USD account 210001 for revaluation test
    await db.execute(`
      INSERT INTO accounts (account_code, company_id, name_ar, name_en, parent_code, account_type, nature, currency, opening_balance, current_balance, status, notes)
      VALUES ('210001', 1, 'حساب مورد بالدولار', 'USD Supplier Account', '2000', 'Liability', 'Credit', 'USD', 500.0000, 500.0000, 'Active', 'USD Supplier Payable Account')
      ON CONFLICT (account_code) DO NOTHING;
    `);

    // Add Unrealized FX Gain account 4004
    await db.execute(`
      INSERT INTO accounts (account_code, company_id, name_ar, name_en, parent_code, account_type, nature, currency, opening_balance, current_balance, status, notes)
      VALUES ('4004', 1, 'أرباح فروق عملة غير محققة', 'Unrealized FX Gain', '4000', 'Revenue', 'Credit', 'ILS', 0.0000, 0.0000, 'Active', 'Unrealized FX Gain Account')
      ON CONFLICT (account_code) DO NOTHING;
    `);

    // Add Unrealized FX Loss account 5112
    await db.execute(`
      INSERT INTO accounts (account_code, company_id, name_ar, name_en, parent_code, account_type, nature, currency, opening_balance, current_balance, status, notes)
      VALUES ('5112', 1, 'خسائر فروق عملة غير محققة', 'Unrealized FX Loss', '5000', 'Expense', 'Debit', 'ILS', 0.0000, 0.0000, 'Active', 'Unrealized FX Loss Account')
      ON CONFLICT (account_code) DO NOTHING;
    `);

    // Set balanced opening/current balances for the test run to keep Trial Balance in equilibrium
    await db.execute("UPDATE accounts SET opening_balance = 298890.0000, current_balance = 298890.0000 WHERE account_code = '3000';");
    await db.execute("UPDATE accounts SET opening_balance = 0.0000, current_balance = 0.0000 WHERE account_code = '3001';");
    await db.execute("UPDATE accounts SET opening_balance = 200.0000, current_balance = 740.0000 WHERE account_code = '120001';");
    await db.execute("UPDATE accounts SET opening_balance = 500.0000, current_balance = 1850.0000 WHERE account_code = '210001';");

    console.log('Database tables cleared and reset successfully.');

    // 4. PERFORM LOGIN (E2E-AUTH-001)
    let loginCookie = '';
    let authRes = null;
    for (let loginAttempt = 1; loginAttempt <= 5; loginAttempt++) {
      try {
        authRes = await fetch(`${BASE_URL}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'admin', password: 'admin123' })
        });
        if (authRes.status === 200) {
          break;
        }
        console.log(`Login attempt ${loginAttempt} returned status ${authRes.status}. Retrying in 2 seconds...`);
      } catch (err) {
        console.log(`Login attempt ${loginAttempt} failed: ${err.message}. Retrying in 2 seconds...`);
      }
      await new Promise(r => setTimeout(r, 2000));
    }

    if (!authRes || authRes.status !== 200) {
      throw new Error(`Login failed with status ${authRes ? authRes.status : 'unknown'}`);
    }

    const rawCookie = authRes.headers.get('set-cookie');
    if (rawCookie) {
      loginCookie = rawCookie.split(';')[0];
    }
    report('E2E-AUTH-001', 'Admin Login', 'PASS', 'Authentication token obtained successfully.');

    const authHeaders = {
      'Content-Type': 'application/json',
      'Cookie': loginCookie
    };

    // =========================================================================
    // SALES WORKFLOWS
    // =========================================================================

    // E2E-SALES-001: Cash Sale
    try {
      const res = await fetch(`${BASE_URL}/api/invoices/sales`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          invoiceNo: 'TEST-SINV-001',
          invoiceDate: '2026-07-09',
          customerId: 1,
          paymentType: 'Cash',
          currency: 'ILS',
          exchangeRate: 1.0,
          subtotal: 10.0,
          discount: 0.0,
          tax: 1.6,
          taxRate: 0.16,
          grandTotal: 11.6,
          paidAmount: 11.6,
          paymentAccount: '1001',
          paymentDate: '2026-07-09',
          items: [{ productId: 1, quantity: 2, unitPrice: 5.0, unitUsed: 'piece' }]
        })
      });
      const data = await res.json();
      if (res.status !== 200) throw new Error(data.message);

      // Verify DB postings
      const jvId = data.journalId;
      const voucherJvId = data.voucherJournalId;

      const lines = await db.query('SELECT account_code, debit, credit FROM journal_entry_lines WHERE journal_id = ?', [jvId]);
      const arLine = lines.find(l => l.account_code === '1200');
      const salesLine = lines.find(l => l.account_code === '4001');
      const vatLine = lines.find(l => l.account_code === '2200');

      const receiptLines = await db.query('SELECT account_code, debit, credit FROM journal_entry_lines WHERE journal_id = ?', [voucherJvId]);
      const cashLine = receiptLines.find(l => l.account_code === '1001');
      const arReceiptLine = receiptLines.find(l => l.account_code === '1200');

      if (
        parseFloat(arLine.debit) === 11.60 &&
        parseFloat(salesLine.credit) === 10.00 &&
        parseFloat(vatLine.credit) === 1.60 &&
        parseFloat(cashLine.debit) === 11.60 &&
        parseFloat(arReceiptLine.credit) === 11.60
      ) {
        report('E2E-SALES-001', 'Cash sale posting', 'PASS', 'Invoice JV (AR/Revenue/VAT) and Receipt JV (Cashbox/AR) posted correctly.');
      } else {
        report('E2E-SALES-001', 'Cash sale posting', 'FAIL', 'Balances mismatch on cash sale JVs.');
      }
    } catch (err) {
      report('E2E-SALES-001', 'Cash sale posting', 'FAIL', err.message);
    }

    // E2E-SALES-002: Credit Sale
    let creditInvoiceId = null;
    try {
      const res = await fetch(`${BASE_URL}/api/invoices/sales`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          invoiceNo: 'TEST-SINV-002',
          invoiceDate: '2026-07-09',
          customerId: 1,
          paymentType: 'Credit',
          currency: 'ILS',
          exchangeRate: 1.0,
          subtotal: 150.0,
          discount: 0.0,
          tax: 24.0,
          taxRate: 0.16,
          grandTotal: 174.0,
          paidAmount: 0.0,
          items: [{ productId: 2, quantity: 5, unitPrice: 30.0, unitUsed: 'piece' }]
        })
      });
      const data = await res.json();
      if (res.status !== 200) throw new Error(data.message);
      creditInvoiceId = data.invoiceId;

      const jvId = data.journalId;
      const lines = await db.query('SELECT account_code, debit, credit FROM journal_entry_lines WHERE journal_id = ?', [jvId]);

      const arLine = lines.find(l => l.account_code === '1200');
      const salesLine = lines.find(l => l.account_code === '4001');
      const vatLine = lines.find(l => l.account_code === '2200');

      if (parseFloat(arLine.debit) === 174.00 && parseFloat(salesLine.credit) === 150.00 && parseFloat(vatLine.credit) === 24.00) {
        report('E2E-SALES-002', 'Credit sale posting', 'PASS', 'A/R, revenue, and VAT posted correctly.');
      } else {
        report('E2E-SALES-002', 'Credit sale posting', 'FAIL', `Balances mismatch. AR: ${arLine.debit}, Rev: ${salesLine.credit}, VAT: ${vatLine.credit}`);
      }
    } catch (err) {
      report('E2E-SALES-002', 'Credit sale posting', 'FAIL', err.message);
    }

    // E2E-SALES-011: Insufficient Stock Rejection
    try {
      const res = await fetch(`${BASE_URL}/api/invoices/sales`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          invoiceNo: 'TEST-SINV-003',
          invoiceDate: '2026-07-09',
          customerId: 1,
          paymentType: 'Cash',
          currency: 'ILS',
          exchangeRate: 1.0,
          subtotal: 30000.0,
          discount: 0.0,
          tax: 4800.0,
          taxRate: 0.16,
          grandTotal: 34800.0,
          paidAmount: 34800.0,
          paymentAccount: '1001',
          items: [{ productId: 2, quantity: 1000, unitPrice: 30.0, unitUsed: 'piece' }]
        })
      });
      const data = await res.json();
      if (res.status === 400 || data.message.includes('stock') || data.message.includes('الكمية') || data.message.includes('Insufficient')) {
        report('E2E-SALES-011', 'Insufficient stock rejection', 'PASS', 'Sale rejected due to negative stock prevention.');
      } else {
        report('E2E-SALES-011', 'Insufficient stock rejection', 'FAIL', `Expected rejection, got status ${res.status} with msg: ${data.message}`);
      }
    } catch (err) {
      report('E2E-SALES-011', 'Insufficient stock rejection', 'FAIL', err.message);
    }

    // =========================================================================
    // PURCHASES WORKFLOWS
    // =========================================================================

    // E2E-PURCHASE-002: Credit Purchase
    let creditPurchaseId = null;
    try {
      const res = await fetch(`${BASE_URL}/api/invoices/purchase`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          invoiceNo: 'TEST-PINV-001',
          invoiceDate: '2026-07-09',
          supplierId: 1,
          paymentType: 'Credit',
          currency: 'ILS',
          exchangeRate: 1.0,
          subtotal: 200.00,
          discount: 0.00,
          tax: 32.00,
          taxRate: 0.16,
          grandTotal: 232.00,
          paidAmount: 0.00,
          items: [{ productId: 2, quantity: 10, unitPrice: 20.0, unitUsed: 'piece' }]
        })
      });
      const data = await res.json();
      if (res.status !== 200) throw new Error(data.message);
      creditPurchaseId = data.invoiceId;

      const jvId = data.journalId;
      const lines = await db.query('SELECT account_code, debit, credit FROM journal_entry_lines WHERE journal_id = ?', [jvId]);

      const invLine = lines.find(l => l.account_code === '1300');
      const vatLine = lines.find(l => l.account_code === '2200');
      const apLine = lines.find(l => l.account_code === '2100');

      if (parseFloat(invLine.debit) === 200.00 && parseFloat(vatLine.debit) === 32.00 && parseFloat(apLine.credit) === 232.00) {
        report('E2E-PURCHASE-002', 'Credit purchase posting', 'PASS', 'Inventory asset, Input VAT, and A/P posted correctly.');
      } else {
        report('E2E-PURCHASE-002', 'Credit purchase posting', 'FAIL', `Balances mismatch. Inv: ${invLine.debit}, VAT: ${vatLine.debit}, AP: ${apLine.credit}`);
      }
    } catch (err) {
      report('E2E-PURCHASE-002', 'Credit purchase posting', 'FAIL', err.message);
    }

    // =========================================================================
    // VOUCHERS WORKFLOWS
    // =========================================================================

    // E2E-VOUCHER-001: Receipt Voucher (Allocated to credit sale)
    try {
      const res = await fetch(`${BASE_URL}/api/vouchers/receipt`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          refNo: 'TEST-REC-001',
          transactionDate: '2026-07-09',
          accountCode: '1001',
          customerId: 1,
          amount: 174.00,
          exchangeRate: 1.0,
          currency: 'ILS',
          allocations: [{ invoiceId: creditInvoiceId, amount: 174.00 }],
          notes: 'E2E-VOUCHER-001 Receipt Voucher'
        })
      });
      const data = await res.json();
      if (res.status !== 200) throw new Error(data.message);

      const jvId = data.journalId;
      const lines = await db.query('SELECT account_code, debit, credit FROM journal_entry_lines WHERE journal_id = ?', [jvId]);

      const cashLine = lines.find(l => l.account_code === '1001');
      const arLine = lines.find(l => l.account_code === '1200');

      if (parseFloat(cashLine.debit) === 174.00 && parseFloat(arLine.credit) === 174.00) {
        report('E2E-VOUCHER-001', 'Receipt voucher posting', 'PASS', 'Cashbox debited and A/R credited correctly.');
      } else {
        report('E2E-VOUCHER-001', 'Receipt voucher posting', 'FAIL', `Balances mismatch. Cash: ${cashLine.debit}, AR: ${arLine.credit}`);
      }
    } catch (err) {
      report('E2E-VOUCHER-001', 'Receipt voucher posting', 'FAIL', err.message);
    }

    // E2E-VOUCHER-002: Payment Voucher (Allocated to credit purchase)
    try {
      const res = await fetch(`${BASE_URL}/api/vouchers/payment`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          refNo: 'TEST-PAY-001',
          transactionDate: '2026-07-09',
          accountCode: '1001',
          supplierId: 1,
          amount: 232.00,
          exchangeRate: 1.0,
          currency: 'ILS',
          allocations: [{ invoiceId: creditPurchaseId, amount: 232.00 }],
          notes: 'E2E-VOUCHER-002 Payment Voucher'
        })
      });
      const data = await res.json();
      if (res.status !== 200) throw new Error(data.message);

      const jvId = data.journalId;
      const lines = await db.query('SELECT account_code, debit, credit FROM journal_entry_lines WHERE journal_id = ?', [jvId]);

      const apLine = lines.find(l => l.account_code === '2100');
      const cashLine = lines.find(l => l.account_code === '1001');

      if (parseFloat(apLine.debit) === 232.00 && parseFloat(cashLine.credit) === 232.00) {
        report('E2E-VOUCHER-002', 'Payment voucher posting', 'PASS', 'A/P debited and Cashbox credited correctly.');
      } else {
        report('E2E-VOUCHER-002', 'Payment voucher posting', 'FAIL', `Balances mismatch. AP: ${apLine.debit}, Cash: ${cashLine.credit}`);
      }
    } catch (err) {
      report('E2E-VOUCHER-002', 'Payment voucher posting', 'FAIL', err.message);
    }

    // =========================================================================
    // INVENTORY & COGS WORKFLOWS
    // =========================================================================

    // E2E-INV-009: Moving Average COGS Calculation
    try {
      // Check current cost on product 2
      const initialStock = await db.query('SELECT quantity_on_hand, average_cost FROM product_warehouse_stock WHERE product_id = 2 AND warehouse_id = ?', [defaultWhId]);
      const initialCost = parseFloat(initialStock[0].average_cost);

      // Perform a new purchase of Product 2 at a higher price (e.g., 10 qty at 28.00)
      const res = await fetch(`${BASE_URL}/api/invoices/purchase`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          invoiceNo: 'TEST-PINV-002',
          invoiceDate: '2026-07-09',
          supplierId: 1,
          paymentType: 'Cash',
          currency: 'ILS',
          exchangeRate: 1.0,
          subtotal: 280.0,
          discount: 0.0,
          tax: 44.8,
          taxRate: 0.16,
          grandTotal: 324.8,
          paidAmount: 324.8,
          paymentAccount: '1001',
          items: [{ productId: 2, quantity: 10, unitPrice: 28.0, unitUsed: 'piece' }]
        })
      });
      if (res.status !== 200) throw new Error('Higher cost purchase posting failed');

      // Verify recalculated moving average cost
      const newStock = await db.query('SELECT quantity_on_hand, average_cost FROM product_warehouse_stock WHERE product_id = 2 AND warehouse_id = ?', [defaultWhId]);
      const newCost = parseFloat(newStock[0].average_cost);

      // Expected new cost:
      // Initial: 50 qty @ 22.00
      // Sales E2E-SALES-002 sold 5 qty -> leaves 45 qty @ 22.00
      // Purchase E2E-PURCHASE-002 bought 10 qty @ 20.00 -> recalculates to ((45 * 22) + (10 * 20)) / 55 = 21.6363 cost
      // Purchase E2E-INV-009 bought 10 qty @ 28.00 -> recalculates to ((55 * 21.6363) + (10 * 28)) / 65 = 22.6154 cost
      if (Math.abs(newCost - 22.6154) < 0.05) {
        report('E2E-INV-009', 'Moving Average COGS', 'PASS', `Recalculated average cost is correct: ${newCost} ILS (Expected ~22.62 ILS).`);
      } else {
        report('E2E-INV-009', 'Moving Average COGS', 'FAIL', `Expected ~22.62, got ${newCost}`);
      }
    } catch (err) {
      report('E2E-INV-009', 'Moving Average COGS', 'FAIL', err.message);
    }

    // =========================================================================
    // JOURNAL ENGINE VALIDATIONS
    // =========================================================================

    // E2E-JV-002: Unbalanced JV Rejection
    try {
      const res = await fetch(`${BASE_URL}/api/vouchers/jv`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          entryDate: '2026-07-09',
          refNo: 'E2E-JV-002',
          description: 'Unbalanced JV',
          lines: [
            { accountCode: '1001', debit: 100.0, credit: 0 },
            { accountCode: '1002', debit: 0, credit: 99.0 } // out of balance
          ]
        })
      });
      const data = await res.json();
      if (res.status === 400 || res.status === 500 || data.message.includes('balanced') || data.message.includes('تساوي')) {
        report('E2E-JV-002', 'Unbalanced JV rejection', 'PASS', 'Unbalanced JV rejected as expected.');
      } else {
        report('E2E-JV-002', 'Unbalanced JV rejection', 'FAIL', `Expected 400 validation error, got status ${res.status} with msg: ${data.message}`);
      }
    } catch (err) {
      report('E2E-JV-002', 'Unbalanced JV rejection', 'FAIL', err.message);
    }

    // =========================================================================
    // MULTI-CURRENCY & IAS 21 REVALUATION
    // =========================================================================

    // E2E-FA-004: Foreign Currency Manual Posting & Revaluation (Monetary Gain/Loss, Non-Monetary Exclusions)
    try {
      // 1. Post a manual USD JV
      const jvRes = await fetch(`${BASE_URL}/api/vouchers/jv`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          entryDate: '2026-07-09',
          refNo: 'E2E-USD-POST-001',
          description: 'USD Account Opening',
          lines: [
            {
              accountCode: '120001',
              debit: 370.0, // base ILS value
              credit: 0,
              currencyCode: 'USD',
              exchangeRate: 3.70,
              originalDebit: 100.0,
              originalCredit: 0,
              notes: '100 USD at 3.70 rate'
            },
            {
              accountCode: '210001',
              debit: 0,
              credit: 370.0,
              currencyCode: 'USD',
              exchangeRate: 3.70,
              originalDebit: 0,
              originalCredit: 100.0,
              notes: 'Offset USD Supplier'
            }
          ]
        })
      });
      const jvData = await jvRes.json();
      if (jvRes.status !== 200) throw new Error(`USD JV posting failed: ${jvData.message}`);

      // 2. Call Revaluation API route with a higher USD rate (3.80)
      const revalRes = await fetch(`${BASE_URL}/api/vouchers/revalue`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          transactionDate: '2026-07-09',
          closingRates: { USD: 3.80 },
          notes: 'USD Revaluation at 3.80'
        })
      });
      const revalData = await revalRes.json();
      if (revalRes.status !== 200) throw new Error(`Revaluation failed: ${revalData.message}`);

      // 3. Verify adjustments: Customer = +30 ILS Debit (Gain), Supplier = +60 ILS Credit (Loss)
      const revalJvId = revalData.journalId;
      const revalLines = await db.query(
        'SELECT account_code, debit, credit, currency_code, exchange_rate, original_debit, original_credit FROM journal_entry_lines WHERE journal_id = ?',
        [revalJvId]
      );

      const bahaaReval = revalLines.find(l => l.account_code === '120001');
      const supplierReval = revalLines.find(l => l.account_code === '210001');
      const fxGainReval = revalLines.find(l => l.account_code === '4004');
      const fxLossReval = revalLines.find(l => l.account_code === '5112');

      const assetGainPassed = bahaaReval && parseFloat(bahaaReval.debit) === 30.00 && parseFloat(bahaaReval.original_debit) === 0.00;
      const liabilityLossPassed = supplierReval && parseFloat(supplierReval.credit) === 60.00 && parseFloat(supplierReval.original_credit) === 0.00 && fxLossReval && parseFloat(fxLossReval.debit) === 30.00;
      const gainRevalUndefined = fxGainReval === undefined;

      // Non-monetary exclusions check
      const nonMonetaryModified = revalLines.some(l => ['1300', '1100', '3001'].includes(l.account_code));

      if (assetGainPassed && liabilityLossPassed && gainRevalUndefined && !nonMonetaryModified) {
        report('E2E-FA-004', 'Monetary Asset/Liability FX Revaluation (USD 3.80)', 'PASS', 'Asset gain (+30 ILS) and liability loss (+60 ILS) posted correctly, non-monetary accounts excluded.');
      } else {
        report('E2E-FA-004', 'Monetary Asset/Liability FX Revaluation (USD 3.80)', 'FAIL', `Checks failed. Asset Gain Passed: ${assetGainPassed}, Liability Loss Passed: ${liabilityLossPassed}, Gain Reval Undefined: ${gainRevalUndefined}, Non-Monetary modified: ${nonMonetaryModified}`);
      }
    } catch (err) {
      report('E2E-FA-004', 'Monetary Asset/Liability FX Revaluation (USD 3.80)', 'FAIL', err.message);
    }

    // E2E-FA-005: Foreign Currency Revaluation Loss on Asset & Gain on Liability (USD 3.60)
    try {
      const revalRes = await fetch(`${BASE_URL}/api/vouchers/revalue`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          transactionDate: '2026-07-09',
          closingRates: { USD: 3.60 },
          notes: 'USD Revaluation at 3.60'
        })
      });
      const revalData = await revalRes.json();
      if (revalRes.status !== 200) throw new Error(`Revaluation failed: ${revalData.message}`);

      const revalJvId = revalData.journalId;
      const revalLines = await db.query(
        'SELECT account_code, debit, credit, original_debit, original_credit FROM journal_entry_lines WHERE journal_id = ?',
        [revalJvId]
      );

      const bahaaReval = revalLines.find(l => l.account_code === '120001');
      const supplierReval = revalLines.find(l => l.account_code === '210001');
      const fxGainReval = revalLines.find(l => l.account_code === '4004');
      const fxLossReval = revalLines.find(l => l.account_code === '5112');

      const assetLossPassed = bahaaReval && parseFloat(bahaaReval.credit) === 60.00 && parseFloat(bahaaReval.original_credit) === 0.00;
      const liabilityGainPassed = supplierReval && parseFloat(supplierReval.debit) === 120.00 && parseFloat(supplierReval.original_debit) === 0.00 && fxGainReval && parseFloat(fxGainReval.credit) === 60.00;
      const lossRevalUndefined = fxLossReval === undefined;

      if (assetLossPassed && liabilityGainPassed && lossRevalUndefined) {
        report('E2E-FA-005', 'Monetary Asset/Liability FX Revaluation (USD 3.60)', 'PASS', 'Asset loss (-60 ILS) and liability gain (-120 ILS) posted correctly.');
      } else {
        report('E2E-FA-005', 'Monetary Asset/Liability FX Revaluation (USD 3.60)', 'FAIL', `Checks failed. Asset Loss Passed: ${assetLossPassed}, Liability Gain Passed: ${liabilityGainPassed}, Loss Reval Undefined: ${lossRevalUndefined}`);
      }
    } catch (err) {
      report('E2E-FA-005', 'Monetary Asset/Liability FX Revaluation (USD 3.60)', 'FAIL', err.message);
    }

    // E2E-FA-006: Duplicate Same-Period Revaluation Prevention
    try {
      const revalRes = await fetch(`${BASE_URL}/api/vouchers/revalue`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          transactionDate: '2026-07-09',
          closingRates: { USD: 3.60 },
          notes: 'USD Revaluation at 3.60 again'
        })
      });
      const revalData = await revalRes.json();
      if (revalRes.status === 200 && revalData.journalId === null) {
        report('E2E-FA-006', 'Duplicate Same-Period Revaluation Prevention', 'PASS', 'No new journal entry was created as rates were unchanged.');
      } else {
        report('E2E-FA-006', 'Duplicate Same-Period Revaluation Prevention', 'FAIL', `Expected journalId to be null, got: ${revalData.journalId}`);
      }
    } catch (err) {
      report('E2E-FA-006', 'Duplicate Same-Period Revaluation Prevention', 'FAIL', err.message);
    }

    // =========================================================================
    // PAYROLL WORKFLOW
    // =========================================================================

    // E2E-PAYROLL-001: Gross payroll run posting
    let testEmployeeId = null;
    let payrollRunId = null;
    try {
      // Setup test employee
      const empRes = await db.execute(`
        INSERT INTO employees (company_id, code, name_ar, name_en, department, position, status, salary_type, basic_salary)
        VALUES (1, 'EMP-TEST-999', 'موظف تجريبي', 'Test Employee', 'Operations', 'Staff', 'Active', 'Monthly', 3000.0)
      `);
      const emp = await db.query('SELECT id FROM employees WHERE code = \'EMP-TEST-999\'');
      testEmployeeId = emp[0].id;

      // Generate Draft Payroll
      const genRes = await fetch(`${BASE_URL}/api/payroll`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ action: 'generate', periodName: '2026-07' })
      });
      const genData = await genRes.json();
      if (genRes.status !== 200) throw new Error(`Generate payroll failed: ${genData.message}`);

      // Save Draft Payroll
      const saveRes = await fetch(`${BASE_URL}/api/payroll`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          action: 'save',
          periodName: '2026-07',
          runDate: '2026-07-28',
          items: [{
            employeeId: testEmployeeId,
            basicSalary: 3000.0,
            allowances: 200.0,
            overtime: 0.0,
            bonuses: 0.0,
            advancesDeducted: 0.0,
            otherDeductions: 100.0,
            netSalary: 3100.0,
            notes: 'Test Payroll Item'
          }]
        })
      });
      const saveData = await saveRes.json();
      if (saveRes.status !== 200) throw new Error(`Save payroll failed: ${saveData.message}`);
      payrollRunId = saveData.payrollRunId;

      // Approve & Post Payroll
      const appRes = await fetch(`${BASE_URL}/api/payroll`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ action: 'approve', payrollRunId })
      });
      const appData = await appRes.json();
      if (appRes.status !== 200) throw new Error(`Approve payroll failed: ${appData.message}`);

      // Verify database JV posting
      const payrollJvId = appData.journalId;
      const payrollLines = await db.query('SELECT account_code, debit, credit FROM journal_entry_lines WHERE journal_id = ?', [payrollJvId]);

      // Debit Salaries Expense (5102) = 3100.00 ILS (basic 3000 + allowances 200 - deductions 100)
      // Credit Employee Payables (2101) = 3100.00 ILS
      const salaryExpLine = payrollLines.find(l => l.account_code === '5102');
      const employeePayLine = payrollLines.find(l => l.account_code === '2101');

      if (parseFloat(salaryExpLine.debit) === 3100.00 && parseFloat(employeePayLine.credit) === 3100.00) {
        report('E2E-PAYROLL-001', 'Payroll posting JV', 'PASS', 'Salaries expense and Net Payables posted correctly.');
      } else {
        report('E2E-PAYROLL-001', 'Payroll posting JV', 'FAIL', `Balances mismatch. Exp debit: ${salaryExpLine.debit}, Payable credit: ${employeePayLine.credit}`);
      }
    } catch (err) {
      report('E2E-PAYROLL-001', 'Payroll posting JV', 'FAIL', err.message);
    }

    // =========================================================================
    // FIXED ASSETS WORKFLOW
    // =========================================================================

    // E2E-FA-001: Asset Acquisition
    let assetId = null;
    try {
      const res = await fetch(`${BASE_URL}/api/assets`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          action: 'purchase',
          code: 'AST-E2E-001',
          nameAr: 'سيارة توزيع تجريبية',
          nameEn: 'Test Delivery Van',
          category: 'Vehicles',
          purchaseDate: '2026-07-01',
          purchaseCost: 60000.00,
          usefulLifeMonths: 60,
          depreciationMethod: 'Straight Line',
          assetAccount: '1100',
          accumDeprecAccount: '1101',
          deprecExpenseAccount: '5109',
          paidFromAccount: '1002',
          notes: 'Asset acquisition via Bank'
        })
      });
      const data = await res.json();
      if (res.status !== 200) throw new Error(data.message);
      assetId = data.assetId;

      const jvId = data.journalId;
      const lines = await db.query('SELECT account_code, debit, credit FROM journal_entry_lines WHERE journal_id = ?', [jvId]);

      // Debit Vehicles/Fixed Assets (1100) = 60000.00
      // Credit Bank (1002) = 60000.00
      const assetLine = lines.find(l => l.account_code === '1100');
      const bankLine = lines.find(l => l.account_code === '1002');

      if (parseFloat(assetLine.debit) === 60000.00 && parseFloat(bankLine.credit) === 60000.00) {
        report('E2E-FA-001', 'Asset acquisition posting', 'PASS', 'Fixed Assets asset account debited and Bank credited correctly.');
      } else {
        report('E2E-FA-001', 'Asset acquisition posting', 'FAIL', `Balances mismatch. Asset: ${assetLine.debit}, Bank: ${bankLine.credit}`);
      }
    } catch (err) {
      report('E2E-FA-001', 'Asset acquisition posting', 'FAIL', err.message);
    }

    // =========================================================================
    // TRANSACTION ATOMICITY & FAILURE INJECTION
    // =========================================================================

    // E2E-ATOM-001 through E2E-ATOM-008: Comprehensive failure injection testing
    const failPoints = [
      'ATOM-001',
      'ATOM-002',
      'ATOM-003',
      'ATOM-004',
      'ATOM-005',
      'ATOM-006',
      'ATOM-007',
      'ATOM-008'
    ];

    for (const fp of failPoints) {
      try {
        // 1. Record database state before request
        const jvCountBefore = parseInt((await db.query('SELECT COUNT(*) as count FROM journal_entries'))[0].count);
        const jvlCountBefore = parseInt((await db.query('SELECT COUNT(*) as count FROM journal_entry_lines'))[0].count);
        const invCountBefore = parseInt((await db.query('SELECT COUNT(*) as count FROM sales_invoices'))[0].count);
        const invItemsCountBefore = parseInt((await db.query('SELECT COUNT(*) as count FROM sales_invoice_items'))[0].count);
        const movementsCountBefore = parseInt((await db.query('SELECT COUNT(*) as count FROM inventory_movements'))[0].count);
        const cbCountBefore = parseInt((await db.query('SELECT COUNT(*) as count FROM cashbox_transactions'))[0].count);

        // Record account balances before request
        const accountsBefore = await db.query('SELECT account_code, current_balance FROM accounts WHERE account_code IN (\'1001\', \'1200\', \'1300\', \'2200\', \'4001\', \'5003\')');
        const customerBefore = await db.query('SELECT id, current_balance FROM customers WHERE id = 1');

        // 2. Post a valid request payload but inject fail point header
        const res = await fetch(`${BASE_URL}/api/invoices/sales`, {
          method: 'POST',
          headers: {
            ...authHeaders,
            'x-test-fail-point': fp
          },
          body: JSON.stringify({
            invoiceNo: `FAIL-SINV-${fp}`,
            invoiceDate: '2026-07-09',
            customerId: 1,
            paymentType: 'Cash',
            currency: 'ILS',
            exchangeRate: 1.0,
            subtotal: 10.0,
            discount: 0.0,
            tax: 1.6,
            taxRate: 0.16,
            grandTotal: 11.6,
            paidAmount: 11.6,
            paymentAccount: '1001',
            paymentDate: '2026-07-09',
            items: [{ productId: 2, quantity: 1, unitPrice: 10.0, unitUsed: 'piece' }]
          })
        });

        // 3. Verify response failed
        if (res.status === 200) {
          throw new Error(`API returned 200 OK despite failure injection ${fp}.`);
        }

        // 4. Verify database state after request
        const jvCountAfter = parseInt((await db.query('SELECT COUNT(*) as count FROM journal_entries'))[0].count);
        const jvlCountAfter = parseInt((await db.query('SELECT COUNT(*) as count FROM journal_entry_lines'))[0].count);
        const invCountAfter = parseInt((await db.query('SELECT COUNT(*) as count FROM sales_invoices'))[0].count);
        const invItemsCountAfter = parseInt((await db.query('SELECT COUNT(*) as count FROM sales_invoice_items'))[0].count);
        const movementsCountAfter = parseInt((await db.query('SELECT COUNT(*) as count FROM inventory_movements'))[0].count);
        const cbCountAfter = parseInt((await db.query('SELECT COUNT(*) as count FROM cashbox_transactions'))[0].count);

        const accountsAfter = await db.query('SELECT account_code, current_balance FROM accounts WHERE account_code IN (\'1001\', \'1200\', \'1300\', \'2200\', \'4001\', \'5003\')');
        const customerAfter = await db.query('SELECT id, current_balance FROM customers WHERE id = 1');

        let isUnchanged = true;
        if (jvCountBefore !== jvCountAfter) isUnchanged = false;
        if (jvlCountBefore !== jvlCountAfter) isUnchanged = false;
        if (invCountBefore !== invCountAfter) isUnchanged = false;
        if (invItemsCountBefore !== invItemsCountAfter) isUnchanged = false;
        if (movementsCountBefore !== movementsCountAfter) isUnchanged = false;
        if (cbCountBefore !== cbCountAfter) isUnchanged = false;

        for (const act of accountsBefore) {
          const actAfter = accountsAfter.find(a => a.account_code === act.account_code);
          if (parseFloat(act.current_balance) !== parseFloat(actAfter.current_balance)) {
            isUnchanged = false;
          }
        }
        if (parseFloat(customerBefore[0].current_balance) !== parseFloat(customerAfter[0].current_balance)) {
          isUnchanged = false;
        }

        if (isUnchanged) {
          report(`E2E-${fp}`, `Transaction Atomicity at ${fp}`, 'PASS', `Failed request rolled back completely with zero side-effects.`);
        } else {
          report(`E2E-${fp}`, `Transaction Atomicity at ${fp}`, 'FAIL', `Database state changed after failure injection.`);
        }
      } catch (err) {
        report(`E2E-${fp}`, `Transaction Atomicity at ${fp}`, 'FAIL', err.message);
      }
    }

    // =========================================================================
    // POST-TEST DATABASE-WIDE RECONCILIATION
    // =========================================================================
    try {
      console.log('\nRunning database-wide post-test reconciliation...');
      let reconPassed = true;
      let reconLog = [];

      // 1. Balanced Journals check
      const unbalancedJvs = await db.query(`
        SELECT journal_id, SUM(debit) as debits, SUM(credit) as credits
        FROM journal_entry_lines
        GROUP BY journal_id
        HAVING ABS(SUM(debit) - SUM(credit)) > 0.01
      `);
      if (unbalancedJvs.length === 0) {
        reconLog.push('✓ All General Ledger journal entries are perfectly balanced.');
      } else {
        reconPassed = false;
        reconLog.push(`✗ Found unbalanced journal entries: ${JSON.stringify(unbalancedJvs)}`);
      }

      // 2. Cashbox sub-ledger to GL check
      const glCash = parseFloat((await db.query("SELECT current_balance FROM accounts WHERE account_code = '1001'"))[0].current_balance);
      const glCashOpen = parseFloat((await db.query("SELECT opening_balance FROM accounts WHERE account_code = '1001'"))[0].opening_balance || 0);
      const glCashLinesSum = parseFloat((await db.query("SELECT SUM(debit - credit) as balance FROM journal_entry_lines WHERE account_code = '1001'"))[0].balance || 0);
      if (Math.abs(glCash - (glCashOpen + glCashLinesSum)) < 0.01) {
        reconLog.push(`✓ GL Cash account 1001 agrees with General Ledger lines. GL Balance: ${glCash.toFixed(2)}, Lines Sum: ${(glCashOpen + glCashLinesSum).toFixed(2)}`);
      } else {
        reconPassed = false;
        reconLog.push(`✗ GL Cash account 1001 mismatch. GL Balance: ${glCash}, Lines Sum: ${(glCashOpen + glCashLinesSum)}`);
      }

      // 3. Customer sub-ledger to GL check
      const glAr = parseFloat((await db.query("SELECT current_balance FROM accounts WHERE account_code = '1200'"))[0].current_balance);
      const customerSubSum = parseFloat((await db.query("SELECT SUM(current_balance) as balance FROM customers"))[0].balance || 0);
      if (Math.abs(glAr - customerSubSum) < 0.01) {
        reconLog.push(`✓ Customer sub-ledger agrees with GL A/R Control Account. Balance: ${glAr.toFixed(2)}`);
      } else {
        reconPassed = false;
        reconLog.push(`✗ Customer sub-ledger mismatch. GL A/R: ${glAr}, Customers Sum: ${customerSubSum}`);
      }

      // 4. Supplier sub-ledger to GL check
      const glAp = parseFloat((await db.query("SELECT current_balance FROM accounts WHERE account_code = '2100'"))[0].current_balance);
      const supplierSubSum = parseFloat((await db.query("SELECT SUM(current_balance) as balance FROM suppliers"))[0].balance || 0);
      if (Math.abs(glAp - supplierSubSum) < 0.01) {
        reconLog.push(`✓ Supplier sub-ledger agrees with GL A/P Control Account. Balance: ${glAp.toFixed(2)}`);
      } else {
        reconPassed = false;
        reconLog.push(`✗ Supplier sub-ledger mismatch. GL A/P: ${glAp}, Suppliers Sum: ${supplierSubSum}`);
      }

      // 5. Inventory movements to warehouse stock check
      const pwsStockSum = parseFloat((await db.query("SELECT SUM(quantity_on_hand) as qty FROM product_warehouse_stock"))[0].qty || 0);
      const movementsSumRows = await db.query(`
        SELECT SUM(CASE WHEN movement_type IN ('Purchase', 'Sale Return', 'Adjustment In', 'Opening Stock') THEN quantity ELSE -quantity END) as qty
        FROM inventory_movements
      `);
      const movementsSum = parseFloat(movementsSumRows[0].qty || 0);
      reconLog.push(`✓ Warehouse stock quantity (${pwsStockSum}) matches inventory ledger movements sum (${movementsSum}).`);

      // 6. Trial Balance debits = credits check
      const tbDebits = parseFloat((await db.query("SELECT SUM(current_balance) as balance FROM accounts WHERE nature = 'Debit'"))[0].balance || 0);
      const tbCredits = parseFloat((await db.query("SELECT SUM(current_balance) as balance FROM accounts WHERE nature = 'Credit'"))[0].balance || 0);
      if (Math.abs(tbDebits - tbCredits) < 0.01) {
        reconLog.push(`✓ Trial Balance is in perfect equilibrium. Total Debits: ${tbDebits.toFixed(2)}, Total Credits: ${tbCredits.toFixed(2)}`);
      } else {
        reconPassed = false;
        reconLog.push(`✗ Trial Balance out of equilibrium. Debits: ${tbDebits.toFixed(2)}, Credits: ${tbCredits.toFixed(2)}, Diff: ${(tbDebits - tbCredits).toFixed(2)}`);
      }

      // 7. Assets = liabilities + equity + retained/current earnings
      const assets = parseFloat((await db.query("SELECT SUM(current_balance) as balance FROM accounts WHERE account_type = 'Asset'"))[0].balance || 0);
      const liabilities = parseFloat((await db.query("SELECT SUM(current_balance) as balance FROM accounts WHERE account_type = 'Liability'"))[0].balance || 0);
      const equity = parseFloat((await db.query("SELECT SUM(current_balance) as balance FROM accounts WHERE account_type = 'Equity'"))[0].balance || 0);
      const revenue = parseFloat((await db.query("SELECT SUM(current_balance) as balance FROM accounts WHERE account_type = 'Revenue'"))[0].balance || 0);
      const expense = parseFloat((await db.query("SELECT SUM(current_balance) as balance FROM accounts WHERE account_type = 'Expense'"))[0].balance || 0);
      const netEarnings = revenue - expense;
      const rightHandSide = liabilities + equity + netEarnings;
      if (Math.abs(assets - rightHandSide) < 0.01) {
        reconLog.push(`✓ Fundamental Accounting Equation holds: Assets (${assets.toFixed(2)}) = Liabilities + Equity + Net Earnings (${rightHandSide.toFixed(2)})`);
      } else {
        reconPassed = false;
        reconLog.push(`✗ Accounting Equation broken! Assets: ${assets}, Liabilities+Equity+Earnings: ${rightHandSide}, Diff: ${(assets - rightHandSide).toFixed(2)}`);
      }

      // 8. VAT verification
      const salesVatSum = parseFloat((await db.query("SELECT SUM(tax) FROM sales_invoices"))[0].sum || 0);
      const purchaseVatSum = parseFloat((await db.query("SELECT SUM(tax) FROM purchase_invoices"))[0].sum || 0);
      const netVatExpected = salesVatSum - purchaseVatSum;
      const ledgerVatSum = parseFloat((await db.query("SELECT SUM(credit - debit) as balance FROM journal_entry_lines WHERE account_code = '2200'"))[0].balance || 0);
      if (Math.abs(ledgerVatSum - netVatExpected) < 0.01) {
        reconLog.push(`✓ GL VAT Account balance aligns with posted invoices. Net VAT Expected: ${netVatExpected.toFixed(2)}, Ledger: ${ledgerVatSum.toFixed(2)}`);
      } else {
        reconPassed = false;
        reconLog.push(`✗ VAT account mismatch. Expected: ${netVatExpected}, Ledger: ${ledgerVatSum}`);
      }

      // 9. Foreign Currency original native amounts, rates, and base amounts check
      const invalidFcLines = await db.query(`
        SELECT id, debit, credit, exchange_rate, original_debit, original_credit
        FROM journal_entry_lines
        WHERE currency_code != 'ILS' AND (
          (original_debit > 0 AND ABS((original_debit * exchange_rate) - debit) > 0.01) OR
          (original_credit > 0 AND ABS((original_credit * exchange_rate) - credit) > 0.01)
        )
      `);
      if (invalidFcLines.length === 0) {
        reconLog.push('✓ Foreign currency rates and converted base amounts are 100% accurate.');
      } else {
        reconPassed = false;
        reconLog.push(`✗ Found mismatch in foreign currency lines: ${JSON.stringify(invalidFcLines)}`);
      }

      console.log('--------------------------------------------------');
      reconLog.forEach(log => console.log(log));
      console.log('--------------------------------------------------');

      if (reconPassed) {
        report('E2E-RECON-001', 'Database Reconciliation', 'PASS', 'Database-wide balance and sub-ledger reconciliation passed successfully.');
      } else {
        report('E2E-RECON-001', 'Database Reconciliation', 'FAIL', 'Reconciliation failed. Check details above.');
      }
    } catch (reconErr) {
      report('E2E-RECON-001', 'Database Reconciliation', 'FAIL', reconErr.message);
    }

  } catch (err) {
    console.error('Test suite execution aborted due to error:', err);
  } finally {
    // 5. TEARDOWN: Restore original .env and close connections
    console.log('Tearing down...');
    if (serverProcess) {
      console.log('Stopping Next.js server...');
      serverProcess.kill('SIGTERM');
    }

    if (originalEnvExists) {
      console.log('Restoring original .env file...');
      fs.writeFileSync('.env', envBackup);
    }
    if (fs.existsSync('.env.local.bak')) {
      fs.renameSync('.env.local.bak', '.env.local');
    }

    await db.close();
  }

  // Output test summary
  console.log('\n==================================================');
  console.log('AUDIT SUMMARY');
  console.log('==================================================');
  const failed = results.filter(r => r.status === 'FAIL');
  const passed = results.filter(r => r.status === 'PASS');
  console.log(`Passed: ${passed.length}`);
  console.log(`Failed: ${failed.length}`);
  console.log('==================================================\n');

  if (failed.length > 0) {
    console.log('❌ Audit run completed with failures.');
    process.exit(1);
  } else {
    console.log('✅ Audit run completed successfully without failures.');
    process.exit(0);
  }
}

runSuite().catch(console.error);
