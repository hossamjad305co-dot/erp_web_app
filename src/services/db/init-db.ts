import { dbService } from './index';
import bcrypt from 'bcryptjs';

export async function initializeDatabase() {
  await dbService.initialize();

  // Fast check to see if database is already initialized with core tables
  try {
    const checkResult = await dbService.query<any>(`
      SELECT 
        EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') as has_users,
        EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'report_materialized_cache') as has_cache
    `);
    if (checkResult[0]?.has_users && checkResult[0]?.has_cache) {
      console.log('Database already initialized with reports cache. Skipping DDL checks.');
      return;
    }
  } catch (err) {
    console.error('Failed to run fast initialization check:', err);
  }

  // Create tables in order of dependencies
  const tables = [
    // 1. Companies
    `CREATE TABLE IF NOT EXISTS companies (
      id SERIAL PRIMARY KEY,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      tax_number TEXT,
      phone TEXT,
      address TEXT,
      logo_path TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`,

    // 2. Roles
    `CREATE TABLE IF NOT EXISTS roles (
      role TEXT PRIMARY KEY,
      description TEXT
    );`,

    // 3. Users
    `CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      fullname TEXT NOT NULL,
      role TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      phone TEXT,
      last_login TIMESTAMP,
      force_password_change INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(role) REFERENCES roles(role)
    );`,

    // 4. Permissions
    `CREATE TABLE IF NOT EXISTS permissions (
      id SERIAL PRIMARY KEY,
      role TEXT NOT NULL,
      module_name TEXT NOT NULL,
      can_view TEXT DEFAULT 'No',
      can_add TEXT DEFAULT 'No',
      can_edit TEXT DEFAULT 'No',
      can_delete TEXT DEFAULT 'No',
      can_print TEXT DEFAULT 'No',
      can_export TEXT DEFAULT 'No',
      FOREIGN KEY(role) REFERENCES roles(role)
    );`,

    // 5. Currencies
    `CREATE TABLE IF NOT EXISTS currencies (
      currency_code TEXT PRIMARY KEY,
      company_id INTEGER NOT NULL,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      symbol TEXT NOT NULL,
      exchange_rate REAL DEFAULT 1.0,
      is_base INTEGER DEFAULT 0,
      status TEXT DEFAULT 'Active',
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,

    // 6. Accounts (Chart of Accounts)
    `CREATE TABLE IF NOT EXISTS accounts (
      account_code TEXT PRIMARY KEY,
      company_id INTEGER NOT NULL,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      parent_code TEXT,
      account_type TEXT NOT NULL,
      nature TEXT NOT NULL, -- Debit, Credit
      currency TEXT NOT NULL,
      opening_balance REAL DEFAULT 0,
      current_balance REAL DEFAULT 0,
      status TEXT DEFAULT 'Active',
      notes TEXT,
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,

    // 7. Products (Advanced Inventory)
    `CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      code TEXT UNIQUE NOT NULL,
      barcode TEXT,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      category TEXT,
      brand TEXT,
      base_unit TEXT NOT NULL,
      purchase_unit TEXT NOT NULL,
      sales_unit TEXT NOT NULL,
      conversion_factor REAL DEFAULT 1.0,
      purchase_price REAL DEFAULT 0,
      retail_price REAL DEFAULT 0,
      wholesale_price REAL DEFAULT 0,
      current_stock REAL DEFAULT 0,
      min_stock_level REAL DEFAULT 0,
      track_batch INTEGER DEFAULT 0,
      track_expiry INTEGER DEFAULT 0,
      preferred_supplier TEXT,
      notes TEXT,
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,

    // 8. Customers
    `CREATE TABLE IF NOT EXISTS customers (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      address TEXT,
      tax_number TEXT,
      sales_rep TEXT,
      credit_limit REAL DEFAULT 0,
      payment_terms TEXT,
      opening_balance REAL DEFAULT 0,
      current_balance REAL DEFAULT 0,
      notes TEXT,
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,

    // 9. Suppliers
    `CREATE TABLE IF NOT EXISTS suppliers (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      address TEXT,
      tax_number TEXT,
      payment_terms TEXT,
      opening_balance REAL DEFAULT 0,
      current_balance REAL DEFAULT 0,
      notes TEXT,
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,

    // 10. Sales Invoices
    `CREATE TABLE IF NOT EXISTS sales_invoices (
      invoice_no TEXT PRIMARY KEY,
      company_id INTEGER NOT NULL,
      invoice_date TIMESTAMP NOT NULL,
      customer_id INTEGER NOT NULL,
      payment_type TEXT NOT NULL, -- Cash, Credit, Bank, Mixed
      payment_status TEXT DEFAULT 'Unpaid',
      currency TEXT NOT NULL,
      exchange_rate REAL DEFAULT 1.0,
      subtotal REAL DEFAULT 0,
      discount REAL DEFAULT 0,
      tax REAL DEFAULT 0,
      grand_total REAL DEFAULT 0,
      paid_amount REAL DEFAULT 0,
      remaining_amount REAL DEFAULT 0,
      payment_account TEXT,
      payment_date TIMESTAMP,
      linked_receipt_voucher_id TEXT,
      payment_notes TEXT,
      notes TEXT,
      created_by TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(customer_id) REFERENCES customers(id)
    );`,

    // 11. Sales Invoice Items
    `CREATE TABLE IF NOT EXISTS sales_invoice_items (
      id SERIAL PRIMARY KEY,
      invoice_no TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      quantity REAL NOT NULL,
      unit_price REAL NOT NULL,
      unit_used TEXT NOT NULL,
      subtotal REAL NOT NULL,
      cost_price REAL NOT NULL,
      profit REAL NOT NULL,
      FOREIGN KEY(invoice_no) REFERENCES sales_invoices(invoice_no) ON DELETE CASCADE,
      FOREIGN KEY(product_id) REFERENCES products(id)
    );`,

    // 12. Purchase Invoices
    `CREATE TABLE IF NOT EXISTS purchase_invoices (
      invoice_no TEXT PRIMARY KEY,
      company_id INTEGER NOT NULL,
      invoice_date TIMESTAMP NOT NULL,
      supplier_id INTEGER NOT NULL,
      payment_type TEXT NOT NULL, -- Cash, Credit, Bank, Mixed
      payment_status TEXT DEFAULT 'Unpaid',
      currency TEXT NOT NULL,
      exchange_rate REAL DEFAULT 1.0,
      subtotal REAL DEFAULT 0,
      discount REAL DEFAULT 0,
      tax REAL DEFAULT 0,
      grand_total REAL DEFAULT 0,
      paid_amount REAL DEFAULT 0,
      remaining_amount REAL DEFAULT 0,
      payment_account TEXT,
      payment_date TIMESTAMP,
      linked_payment_voucher_id TEXT,
      payment_notes TEXT,
      notes TEXT,
      created_by TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(supplier_id) REFERENCES suppliers(id)
    );`,

    // 13. Purchase Invoice Items
    `CREATE TABLE IF NOT EXISTS purchase_invoice_items (
      id SERIAL PRIMARY KEY,
      invoice_no TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      quantity REAL NOT NULL,
      unit_price REAL NOT NULL,
      unit_used TEXT NOT NULL,
      subtotal REAL NOT NULL,
      FOREIGN KEY(invoice_no) REFERENCES purchase_invoices(invoice_no) ON DELETE CASCADE,
      FOREIGN KEY(product_id) REFERENCES products(id)
    );`,

    // 14. Inventory Movements
    `CREATE TABLE IF NOT EXISTS inventory_movements (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      movement_type TEXT NOT NULL, -- Purchase, Sale, Adjustment In, Adjustment Out
      ref_no TEXT NOT NULL,
      movement_date TIMESTAMP NOT NULL,
      quantity REAL NOT NULL,
      cost_price REAL DEFAULT 0,
      sales_price REAL DEFAULT 0,
      notes TEXT,
      created_by TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(product_id) REFERENCES products(id)
    );`,

    // 15. Cashbox Transactions
    `CREATE TABLE IF NOT EXISTS cashbox_transactions (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      ref_no TEXT NOT NULL,
      transaction_date TIMESTAMP NOT NULL,
      account_code TEXT NOT NULL,
      party_type TEXT, -- Customer, Supplier, Expense, Capital, None
      party_id INTEGER,
      amount REAL NOT NULL,
      transaction_type TEXT NOT NULL, -- Receipt, Payment
      source_type TEXT,
      source_id TEXT,
      invoice_no TEXT,
      notes TEXT,
      currency TEXT NOT NULL,
      exchange_rate REAL DEFAULT 1.0,
      created_by TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(account_code) REFERENCES accounts(account_code)
    );`,

    // 16. Expenses
    `CREATE TABLE IF NOT EXISTS expenses (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      voucher_no TEXT UNIQUE NOT NULL,
      expense_date TIMESTAMP NOT NULL,
      account_code TEXT NOT NULL,
      amount REAL NOT NULL,
      notes TEXT,
      paid_from TEXT NOT NULL, -- Account Code of Cash/Bank
      created_by TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(account_code) REFERENCES accounts(account_code)
    );`,

    // 17. Journal Entries
    `CREATE TABLE IF NOT EXISTS journal_entries (
      journal_id TEXT PRIMARY KEY,
      company_id INTEGER NOT NULL,
      entry_date TIMESTAMP NOT NULL,
      ref_type TEXT, -- Invoice, Voucher, Manual
      ref_no TEXT,
      description TEXT,
      authorized_operator TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,

    // 18. Journal Entry Lines
    `CREATE TABLE IF NOT EXISTS journal_entry_lines (
      id SERIAL PRIMARY KEY,
      journal_id TEXT NOT NULL,
      account_code TEXT NOT NULL,
      debit REAL DEFAULT 0,
      credit REAL DEFAULT 0,
      notes TEXT,
      FOREIGN KEY(journal_id) REFERENCES journal_entries(journal_id) ON DELETE CASCADE,
      FOREIGN KEY(account_code) REFERENCES accounts(account_code)
    );`,

    // 19. Settings
    `CREATE TABLE IF NOT EXISTS settings (
      name TEXT NOT NULL,
      company_id INTEGER NOT NULL,
      value TEXT NOT NULL,
      description TEXT,
      PRIMARY KEY (name, company_id),
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,

    // 20. Attachments
    `CREATE TABLE IF NOT EXISTS attachments (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      entity_type TEXT NOT NULL, -- Invoice, Voucher, Partner
      entity_id TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      upload_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,

    // 21. User Dashboard Settings
    `CREATE TABLE IF NOT EXISTS user_dashboard_settings (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      company_id INTEGER NOT NULL,
      card_id TEXT NOT NULL,
      is_visible INTEGER DEFAULT 1,
      order_index INTEGER DEFAULT 0,
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,

    // 22. Sales Returns
    `CREATE TABLE IF NOT EXISTS sales_returns (
      return_no TEXT PRIMARY KEY,
      company_id INTEGER NOT NULL,
      return_date TIMESTAMP NOT NULL,
      original_invoice_no TEXT,
      customer_id INTEGER NOT NULL,
      payment_type TEXT NOT NULL,
      currency TEXT NOT NULL,
      exchange_rate REAL DEFAULT 1.0,
      subtotal REAL DEFAULT 0,
      discount REAL DEFAULT 0,
      tax REAL DEFAULT 0,
      tax_rate REAL DEFAULT 0.16,
      grand_total REAL DEFAULT 0,
      refund_method TEXT NOT NULL,
      reason TEXT,
      notes TEXT,
      created_by TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(customer_id) REFERENCES customers(id)
    );`,

    // 23. Sales Return Items
    `CREATE TABLE IF NOT EXISTS sales_return_items (
      id SERIAL PRIMARY KEY,
      return_no TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      quantity REAL NOT NULL,
      unit_price REAL NOT NULL,
      unit_used TEXT NOT NULL,
      subtotal REAL NOT NULL,
      cost_price REAL NOT NULL,
      profit REAL NOT NULL,
      FOREIGN KEY(return_no) REFERENCES sales_returns(return_no) ON DELETE CASCADE,
      FOREIGN KEY(product_id) REFERENCES products(id)
    );`,

    // 24. Purchase Returns
    `CREATE TABLE IF NOT EXISTS purchase_returns (
      return_no TEXT PRIMARY KEY,
      company_id INTEGER NOT NULL,
      return_date TIMESTAMP NOT NULL,
      original_invoice_no TEXT,
      supplier_id INTEGER NOT NULL,
      payment_type TEXT NOT NULL,
      currency TEXT NOT NULL,
      exchange_rate REAL DEFAULT 1.0,
      subtotal REAL DEFAULT 0,
      discount REAL DEFAULT 0,
      tax REAL DEFAULT 0,
      tax_rate REAL DEFAULT 0.16,
      grand_total REAL DEFAULT 0,
      refund_method TEXT NOT NULL,
      reason TEXT,
      notes TEXT,
      created_by TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(supplier_id) REFERENCES suppliers(id)
    );`,

    // 25. Purchase Return Items
    `CREATE TABLE IF NOT EXISTS purchase_return_items (
      id SERIAL PRIMARY KEY,
      return_no TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      quantity REAL NOT NULL,
      unit_price REAL NOT NULL,
      unit_used TEXT NOT NULL,
      subtotal REAL NOT NULL,
      FOREIGN KEY(return_no) REFERENCES purchase_returns(return_no) ON DELETE CASCADE,
      FOREIGN KEY(product_id) REFERENCES products(id)
    );`
  ];

  for (const tableDdl of tables) {
    await dbService.execute(tableDdl);
  }

  // Database Migrations to keep existing DB up to date
  try {
    await dbService.execute(`ALTER TABLE users ADD COLUMN email TEXT;`);
  } catch (err) {}
  try {
    await dbService.execute(`ALTER TABLE users ADD COLUMN notes TEXT;`);
  } catch (err) {}
  try {
    await dbService.execute(`ALTER TABLE users ADD COLUMN last_login TIMESTAMP;`);
  } catch (err) {}
  try {
    await dbService.execute(`ALTER TABLE users ADD COLUMN force_password_change INTEGER DEFAULT 0;`);
  } catch (err) {}

  // Create audit_logs table
  await dbService.execute(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      operator TEXT NOT NULL,
      action_type TEXT NOT NULL,
      details TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );
  `);

  // Create print_logs table
  await dbService.execute(`
    CREATE TABLE IF NOT EXISTS print_logs (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      document_type TEXT NOT NULL,
      document_number TEXT NOT NULL,
      operator TEXT NOT NULL,
      action_type TEXT NOT NULL, -- 'Print' or 'Export PDF'
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );
  `);

  // Phase A Database Migrations
  try {
    await dbService.execute(`ALTER TABLE inventory_movements ADD COLUMN batch_no TEXT;`);
  } catch (err) {}
  try {
    await dbService.execute(`ALTER TABLE inventory_movements ADD COLUMN expiry_date TEXT;`);
  } catch (err) {}

  try {
    await dbService.execute(`ALTER TABLE sales_invoice_items ADD COLUMN batch_no TEXT;`);
  } catch (err) {}
  try {
    await dbService.execute(`ALTER TABLE sales_invoice_items ADD COLUMN expiry_date TEXT;`);
  } catch (err) {}

  try {
    await dbService.execute(`ALTER TABLE purchase_invoice_items ADD COLUMN batch_no TEXT;`);
  } catch (err) {}
  try {
    await dbService.execute(`ALTER TABLE purchase_invoice_items ADD COLUMN expiry_date TEXT;`);
  } catch (err) {}

  // Create waste_transactions table
  await dbService.execute(`
    CREATE TABLE IF NOT EXISTS waste_transactions (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      batch_no TEXT,
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      reason TEXT NOT NULL,
      transaction_date TIMESTAMP NOT NULL,
      notes TEXT,
      approved_by TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(product_id) REFERENCES products(id)
    );
  `);

  // Insert missing accounts
  const defaultNewAccounts = [
    ['1201', 'سلف الموظفين', 'Employee Advances', '1000', 'Asset', 'Debit', 'ILS', 0, 0],
    ['2101', 'رواتب مستحقة الدفع', 'Employee Payables', '2000', 'Liability', 'Credit', 'ILS', 0, 0],
    ['2200', 'أمانات ضريبة القيمة المضافة', 'VAT Tax Liability', '2000', 'Liability', 'Credit', 'ILS', 0, 0],
    ['1100', 'أصول ثابتة', 'Fixed Assets', '1000', 'Asset', 'Debit', 'ILS', 0, 0],
    ['1101', 'مجمع استهلاك متراكم', 'Accumulated Depreciation', '1000', 'Asset', 'Credit', 'ILS', 0, 0],
    ['5109', 'مصروف استهلاك أصول ثابتة', 'Depreciation Expense', '5100', 'Expense', 'Debit', 'ILS', 0, 0],
    ['5110', 'خسائر وتلف المخزون', 'Inventory Loss Expense', '5100', 'Expense', 'Debit', 'ILS', 0, 0],
    ['4003', 'أرباح بيع أصول ثابتة', 'Gain on Fixed Asset Disposal', '4000', 'Revenue', 'Credit', 'ILS', 0, 0],
    ['5111', 'خسائر بيع أصول ثابتة', 'Loss on Fixed Asset Disposal', '5100', 'Expense', 'Debit', 'ILS', 0, 0]
  ];

  for (const acc of defaultNewAccounts) {
    try {
      const existing = await dbService.query<any>('SELECT account_code FROM accounts WHERE account_code = ?', [acc[0]]);
      if (existing.length === 0) {
        const companies = await dbService.query<any>('SELECT id FROM companies');
        for (const company of companies) {
          await dbService.execute(
            `INSERT INTO accounts (account_code, company_id, name_ar, name_en, parent_code, account_type, nature, currency, opening_balance, current_balance) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
            [acc[0], company.id, acc[1], acc[2], acc[3], acc[4], acc[5], acc[6], acc[7], acc[8]]
          );
        }
      }
    } catch (err) {
      console.error(`Migration error inserting account ${acc[0]}:`, err);
    }
  }

  // Insert default account settings
  const defaultAccountSettings = [
    ['Salaries Expense Account', '5102', 'Staff Salaries Account'],
    ['Employee Advances Account', '1201', 'Employee salary advance receivable account'],
    ['Employee Payables Account', '2101', 'Employee net payables accrued liability account'],
    ['Fixed Asset Account', '1100', 'Fixed assets capital assets account'],
    ['Accumulated Depreciation Account', '1101', 'Contra-asset accumulated depreciation account'],
    ['Depreciation Expense Account', '5109', 'Operating depreciation expense account'],
    ['Inventory Loss Expense Account', '5110', 'Inventory waste/damages/loss expense account'],
    ['Disposal Gain Account', '4003', 'Gain on fixed asset disposal account'],
    ['Disposal Loss Account', '5111', 'Loss on fixed asset disposal account'],
    ['Prefix Sales Invoice', 'INV-', 'Prefix for Sales Invoice numbering'],
    ['Prefix Purchase Invoice', 'PINV-', 'Prefix for Purchase Invoice numbering'],
    ['Prefix Receipt Voucher', 'REC-', 'Prefix for Receipt Voucher numbering'],
    ['Prefix Payment Voucher', 'PAY-', 'Prefix for Payment Voucher numbering'],
    ['Prefix Journal Voucher', 'JV-', 'Prefix for Journal Voucher numbering'],
    ['Prefix Expense', 'EXP-', 'Prefix for Expense numbering']
  ];

  for (const [name, val, desc] of defaultAccountSettings) {
    try {
      const existing = await dbService.query<any>('SELECT name FROM settings WHERE name = ?', [name]);
      if (existing.length === 0) {
        const companies = await dbService.query<any>('SELECT id FROM companies');
        for (const company of companies) {
          await dbService.execute(
            `INSERT INTO settings (name, company_id, value, description) VALUES (?, ?, ?, ?);`,
            [name, company.id, val, desc]
          );
        }
      }
    } catch (err) {
      console.error(`Migration error inserting setting ${name}:`, err);
    }
  }

  // Create new tables for Phase A
  const newTables = [
    `CREATE TABLE IF NOT EXISTS draft_invoices (
      invoice_no TEXT PRIMARY KEY,
      company_id INTEGER NOT NULL,
      invoice_date TIMESTAMP NOT NULL,
      customer_id INTEGER,
      supplier_id INTEGER,
      payment_type TEXT NOT NULL,
      currency TEXT NOT NULL,
      exchange_rate REAL DEFAULT 1.0,
      subtotal REAL DEFAULT 0,
      discount REAL DEFAULT 0,
      tax REAL DEFAULT 0,
      grand_total REAL DEFAULT 0,
      paid_amount REAL DEFAULT 0,
      remaining_amount REAL DEFAULT 0,
      notes TEXT,
      invoice_type TEXT NOT NULL,
      created_by TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'Draft',
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,

    `CREATE TABLE IF NOT EXISTS draft_invoice_items (
      id SERIAL PRIMARY KEY,
      invoice_no TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      quantity REAL NOT NULL,
      unit_price REAL NOT NULL,
      unit_used TEXT NOT NULL,
      subtotal REAL NOT NULL,
      cost_price REAL DEFAULT 0,
      profit REAL DEFAULT 0,
      batch_no TEXT,
      expiry_date TEXT,
      FOREIGN KEY(invoice_no) REFERENCES draft_invoices(invoice_no) ON DELETE CASCADE,
      FOREIGN KEY(product_id) REFERENCES products(id)
    );`,

    `CREATE TABLE IF NOT EXISTS expense_categories (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      description TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,

    `CREATE TABLE IF NOT EXISTS recurring_expenses (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      account_code TEXT NOT NULL,
      amount REAL NOT NULL,
      frequency TEXT NOT NULL,
      last_posted TEXT,
      status TEXT DEFAULT 'Active',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(category_id) REFERENCES expense_categories(id)
    );`,

    `CREATE TABLE IF NOT EXISTS employees (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      code TEXT UNIQUE NOT NULL,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      national_id TEXT,
      phone TEXT,
      address TEXT,
      position TEXT,
      department TEXT,
      hire_date TEXT,
      salary_type TEXT NOT NULL,
      basic_salary REAL DEFAULT 0,
      allowances REAL DEFAULT 0,
      deductions REAL DEFAULT 0,
      status TEXT DEFAULT 'Active',
      photo_path TEXT,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,

    `CREATE TABLE IF NOT EXISTS employee_advances (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      employee_id INTEGER NOT NULL,
      advance_date TEXT NOT NULL,
      amount REAL NOT NULL,
      settled_amount REAL DEFAULT 0,
      status TEXT DEFAULT 'Pending',
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(employee_id) REFERENCES employees(id)
    );`,

    `CREATE TABLE IF NOT EXISTS payroll_runs (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      period_name TEXT NOT NULL,
      run_date TEXT NOT NULL,
      total_basic REAL DEFAULT 0,
      total_allowances REAL DEFAULT 0,
      total_deductions REAL DEFAULT 0,
      total_net REAL DEFAULT 0,
      status TEXT DEFAULT 'Draft',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,

    `CREATE TABLE IF NOT EXISTS payroll_items (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      payroll_run_id INTEGER NOT NULL,
      employee_id INTEGER NOT NULL,
      basic_salary REAL NOT NULL,
      allowances REAL DEFAULT 0,
      overtime REAL DEFAULT 0,
      bonuses REAL DEFAULT 0,
      advances_deducted REAL DEFAULT 0,
      other_deductions REAL DEFAULT 0,
      net_salary REAL NOT NULL,
      payment_method TEXT,
      paid_from_account TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(payroll_run_id) REFERENCES payroll_runs(id) ON DELETE CASCADE,
      FOREIGN KEY(employee_id) REFERENCES employees(id)
    );`,

    `CREATE TABLE IF NOT EXISTS fixed_assets (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      code TEXT UNIQUE NOT NULL,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      category TEXT,
      purchase_date TEXT NOT NULL,
      purchase_cost REAL NOT NULL,
      currency TEXT DEFAULT 'ILS',
      useful_life_months INTEGER NOT NULL,
      depreciation_method TEXT NOT NULL,
      depreciation_rate REAL DEFAULT 0,
      accumulated_depreciation REAL DEFAULT 0,
      net_book_value REAL NOT NULL,
      asset_account TEXT NOT NULL,
      accum_deprec_account TEXT NOT NULL,
      deprec_expense_account TEXT NOT NULL,
      status TEXT DEFAULT 'Active',
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,

    `CREATE TABLE IF NOT EXISTS asset_depreciation_schedule (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      asset_id INTEGER NOT NULL,
      period_name TEXT NOT NULL,
      depreciation_amount REAL NOT NULL,
      status TEXT DEFAULT 'Planned',
      posted_date TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(asset_id) REFERENCES fixed_assets(id) ON DELETE CASCADE
    );`,

    `CREATE TABLE IF NOT EXISTS asset_transactions (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      asset_id INTEGER NOT NULL,
      transaction_type TEXT NOT NULL,
      transaction_date TEXT NOT NULL,
      amount REAL NOT NULL,
      journal_id TEXT,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(asset_id) REFERENCES fixed_assets(id) ON DELETE CASCADE
    );`,

    `CREATE TABLE IF NOT EXISTS report_favorites (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      company_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      target_version TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`,

    `CREATE TABLE IF NOT EXISTS report_saved_filters (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      company_id INTEGER NOT NULL,
      report_id TEXT NOT NULL,
      report_version TEXT NOT NULL,
      name TEXT NOT NULL,
      filter_json TEXT NOT NULL,
      is_default INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`,

    `CREATE TABLE IF NOT EXISTS report_saved_layouts (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      company_id INTEGER NOT NULL,
      report_id TEXT NOT NULL,
      report_version TEXT NOT NULL,
      layout_json TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`,

    `CREATE TABLE IF NOT EXISTS report_templates (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      company_id INTEGER NOT NULL,
      report_id TEXT NOT NULL,
      report_version TEXT NOT NULL,
      name TEXT NOT NULL,
      config_json TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`,

    `CREATE TABLE IF NOT EXISTS report_schedules (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      company_id INTEGER NOT NULL,
      report_id TEXT NOT NULL,
      report_version TEXT NOT NULL,
      frequency TEXT NOT NULL,
      format TEXT NOT NULL,
      emails TEXT NOT NULL,
      filter_json TEXT NOT NULL,
      next_run TIMESTAMP,
      last_run TIMESTAMP,
      status TEXT DEFAULT 'Active',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`,

    `CREATE TABLE IF NOT EXISTS report_custom_definitions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      company_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      config_json TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`,

    `CREATE TABLE IF NOT EXISTS report_pivot_definitions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      company_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      report_id TEXT NOT NULL,
      config_json TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`,

    `CREATE TABLE IF NOT EXISTS report_background_jobs (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      report_id TEXT NOT NULL,
      params_json TEXT,
      status TEXT NOT NULL,
      progress REAL DEFAULT 0,
      file_path TEXT,
      error_message TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`,

    `CREATE TABLE IF NOT EXISTS report_materialized_cache (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      report_id TEXT NOT NULL,
      params_hash TEXT NOT NULL,
      cache_data TEXT NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`,

    `CREATE TABLE IF NOT EXISTS report_audit_logs (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      username TEXT NOT NULL,
      report_id TEXT NOT NULL,
      action_type TEXT NOT NULL,
      execution_duration_ms INTEGER,
      record_count INTEGER,
      details TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`
  ];

  for (const newTable of newTables) {
    await dbService.execute(newTable);
  }

  

  // 10. Unified Recycle Bin & Audit/Notification System Migrations
  try {
    // Create deleted_records table
    await dbService.execute(`
      CREATE TABLE IF NOT EXISTS deleted_records (
        id SERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL,
        record_type TEXT NOT NULL,
        source_table TEXT NOT NULL,
        source_id TEXT NOT NULL,
        record_number TEXT NOT NULL,
        description TEXT,
        deleted_by TEXT NOT NULL,
        deleted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        delete_reason TEXT,
        restore_deadline TIMESTAMP NOT NULL,
        original_module TEXT NOT NULL,
        json_snapshot TEXT,
        FOREIGN KEY(company_id) REFERENCES companies(id)
      );
    `);

    // Create backups table if missing
    await dbService.execute(`
      CREATE TABLE IF NOT EXISTS backups (
        id SERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL,
        backup_name TEXT NOT NULL,
        backup_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        file_path TEXT NOT NULL,
        file_size INTEGER DEFAULT 0,
        status TEXT NOT NULL,
        created_by TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        restored_at TIMESTAMP,
        restored_by TEXT,
        notes TEXT,
        FOREIGN KEY(company_id) REFERENCES companies(id)
      );
    `);

    // Create notifications table if missing
    await dbService.execute(`
      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        company_id INTEGER NOT NULL,
        type TEXT NOT NULL,
        title_ar TEXT NOT NULL,
        title_en TEXT NOT NULL,
        message_ar TEXT NOT NULL,
        message_en TEXT NOT NULL,
        target_module TEXT NOT NULL,
        target_id TEXT,
        target_url TEXT,
        severity TEXT DEFAULT 'Info',
        is_read INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(company_id) REFERENCES companies(id)
      );
    `);

    // Alter tables to add soft-delete fields
    const softDeleteTables = [
      'journal_entries',
      'journal_entry_lines',
      'sales_invoices',
      'sales_invoice_items',
      'purchase_invoices',
      'purchase_invoice_items',
      'cashbox_transactions',
      'expenses',
      'inventory_movements',
      'products',
      'customers',
      'suppliers',
      'accounts',
      'fixed_assets',
      'payroll_runs',
      'payroll_items',
      'employees',
      'sales_returns',
      'sales_return_items',
      'purchase_returns',
      'purchase_return_items'
    ];

    for (const table of softDeleteTables) {
      try {
        await dbService.execute(`ALTER TABLE ${table} ADD COLUMN deleted_at TIMESTAMP;`);
      } catch (err) {}
      try {
        await dbService.execute(`ALTER TABLE ${table} ADD COLUMN deleted_by TEXT;`);
      } catch (err) {}
      try {
        await dbService.execute(`ALTER TABLE ${table} ADD COLUMN delete_reason TEXT;`);
      } catch (err) {}
      try {
        await dbService.execute(`ALTER TABLE ${table} ADD COLUMN restored_at TIMESTAMP;`);
      } catch (err) {}
      try {
        await dbService.execute(`ALTER TABLE ${table} ADD COLUMN restored_by TEXT;`);
      } catch (err) {}
    }

    // Add tax_rate column to invoices
    try {
      await dbService.execute(`ALTER TABLE sales_invoices ADD COLUMN tax_rate REAL DEFAULT 0.16;`);
    } catch (err) {}
    try {
      await dbService.execute(`ALTER TABLE purchase_invoices ADD COLUMN tax_rate REAL DEFAULT 0.16;`);
    } catch (err) {}

    // Alter sales_invoices to add payment status columns
    try { await dbService.execute(`ALTER TABLE sales_invoices ADD COLUMN payment_status TEXT DEFAULT 'Unpaid';`); } catch (err) {}
    try { await dbService.execute(`ALTER TABLE sales_invoices ADD COLUMN paid_amount REAL DEFAULT 0;`); } catch (err) {}
    try { await dbService.execute(`ALTER TABLE sales_invoices ADD COLUMN remaining_amount REAL DEFAULT 0;`); } catch (err) {}
    try { await dbService.execute(`ALTER TABLE sales_invoices ADD COLUMN payment_account TEXT;`); } catch (err) {}
    try { await dbService.execute(`ALTER TABLE sales_invoices ADD COLUMN payment_date TIMESTAMP;`); } catch (err) {}
    try { await dbService.execute(`ALTER TABLE sales_invoices ADD COLUMN linked_receipt_voucher_id TEXT;`); } catch (err) {}
    try { await dbService.execute(`ALTER TABLE sales_invoices ADD COLUMN payment_notes TEXT;`); } catch (err) {}

    // Alter purchase_invoices to add payment status columns
    try { await dbService.execute(`ALTER TABLE purchase_invoices ADD COLUMN payment_status TEXT DEFAULT 'Unpaid';`); } catch (err) {}
    try { await dbService.execute(`ALTER TABLE purchase_invoices ADD COLUMN paid_amount REAL DEFAULT 0;`); } catch (err) {}
    try { await dbService.execute(`ALTER TABLE purchase_invoices ADD COLUMN remaining_amount REAL DEFAULT 0;`); } catch (err) {}
    try { await dbService.execute(`ALTER TABLE purchase_invoices ADD COLUMN payment_account TEXT;`); } catch (err) {}
    try { await dbService.execute(`ALTER TABLE purchase_invoices ADD COLUMN payment_date TIMESTAMP;`); } catch (err) {}
    try { await dbService.execute(`ALTER TABLE purchase_invoices ADD COLUMN linked_payment_voucher_id TEXT;`); } catch (err) {}
    try { await dbService.execute(`ALTER TABLE purchase_invoices ADD COLUMN payment_notes TEXT;`); } catch (err) {}

    // Alter cashbox_transactions to add source mapping columns
    try { await dbService.execute(`ALTER TABLE cashbox_transactions ADD COLUMN source_type TEXT;`); } catch (err) {}
    try { await dbService.execute(`ALTER TABLE cashbox_transactions ADD COLUMN source_id TEXT;`); } catch (err) {}
    try { await dbService.execute(`ALTER TABLE cashbox_transactions ADD COLUMN invoice_no TEXT;`); } catch (err) {}


  } catch (migErr) {
    console.error('Migration error:', migErr);
  }

  // Check if seeding is already done
  let companyId: number;
  const existingCompanies = await dbService.query<any>('SELECT id FROM companies LIMIT 1');

  await dbService.beginTransaction();
  try {
    if (existingCompanies.length === 0) {
      // 1. Seed Company
      const companyResult = await dbService.execute(
        `INSERT INTO companies (name_ar, name_en, tax_number, phone, address) 
         VALUES (?, ?, ?, ?, ?);`,
        ['شركة الرزاق الاستثمارية', 'Al-Razzaq Investment Company', '999-888-777', '+972-59-1234567', 'Gaza, Palestine']
      );
      companyId = companyResult.lastID as number;
    } else {
      companyId = existingCompanies[0].id;
    }

    // 2. Seed Roles
    const existingRoles = await dbService.query<any>('SELECT role FROM roles LIMIT 1');
    if (existingRoles.length === 0) {
      const roles = [
        ['Administrator', 'Primary System Admin Access / مدير النظام'],
        ['Accountant', 'Default Accountant Access / محاسب'],
        ['Data Entry', 'Default Operations & Data Entry / مدخل بيانات'],
        ['Sales', 'Default Salesperson Access / مبيعات'],
        ['Warehouse', 'Default Warehouse Keeper Access / أمين مخزن'],
        ['Cashier', 'Default Cashbox Keeper Access / أمين صندوق'],
        ['Owner', 'Executive Dashboard & View Access / مالك الشركة'],
        ['Viewer', 'Default Read-Only Viewer / مستعرض']
      ];

      for (const [role, desc] of roles) {
        await dbService.execute(`INSERT INTO roles (role, description) VALUES (?, ?);`, [role, desc]);
      }
    }

    // 3. Seed Permissions Matrix
    const existingPermissions = await dbService.query<any>('SELECT id FROM permissions LIMIT 1');
    if (existingPermissions.length === 0) {
      const permissions = [
        // Format: [role, module_name, view, add, edit, delete, print, export]
        ['Administrator', '*', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes'],
        
        ['Accountant', 'Chart_of_Accounts', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes'],
        ['Accountant', 'Journal_Entries', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes'],
        ['Accountant', 'Reports', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes'],
        ['Accountant', 'Cashbox', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes'],
        ['Accountant', 'Expenses', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes'],
        ['Accountant', 'Customers', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes'],
        ['Accountant', 'Suppliers', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes'],
        
        ['Sales', 'Sales_Invoices', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes'],
        ['Sales', 'Customers', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes'],
        ['Sales', 'Cashbox', 'Yes', 'Yes', 'No', 'No', 'Yes', 'Yes'],
        
        ['Warehouse', 'Products', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes'],
        ['Warehouse', 'Purchase_Invoices', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes'],
        ['Warehouse', 'Inventory_Adjustments', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes'],
        
        ['Cashier', 'Cashbox', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes'],
        ['Cashier', 'Expenses', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes'],
        
        ['Owner', '*', 'Yes', 'No', 'No', 'No', 'Yes', 'Yes'],
        ['Viewer', '*', 'Yes', 'No', 'No', 'No', 'Yes', 'No']
      ];

      for (const p of permissions) {
        await dbService.execute(
          `INSERT INTO permissions (role, module_name, can_view, can_add, can_edit, can_delete, can_print, can_export) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
          p
        );
      }
    }

    // 4. Seed Currencies (ILS Base, USD Secondary)
    const existingCurrencies = await dbService.query<any>('SELECT currency_code FROM currencies LIMIT 1');
    if (existingCurrencies.length === 0) {
      await dbService.execute(
        `INSERT INTO currencies (currency_code, company_id, name_ar, name_en, symbol, exchange_rate, is_base) 
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
        ['ILS', companyId, 'شيكل إسرائيلي', 'Israeli New Shekel', '₪', 1.0, 1]
      );
      await dbService.execute(
        `INSERT INTO currencies (currency_code, company_id, name_ar, name_en, symbol, exchange_rate, is_base) 
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
        ['USD', companyId, 'دولار أمريكي', 'US Dollar', '$', 3.7, 0] // 1 USD = 3.7 ILS
      );
    }

    // 5. Seed Users (Default admin user)
    const existingUsers = await dbService.query<any>('SELECT id FROM users LIMIT 1');
    if (existingUsers.length === 0) {
      const adminPasswordHash = bcrypt.hashSync('admin123', 10);
      await dbService.execute(
        `INSERT INTO users (company_id, username, password_hash, fullname, role, status) 
         VALUES (?, ?, ?, ?, ?, ?);`,
        [companyId, 'admin', adminPasswordHash, 'مدير النظام / System Admin', 'Administrator', 'Active']
      );
    }

    // 6. Seed Default Chart of Accounts
    const existingAccounts = await dbService.query<any>('SELECT account_code FROM accounts LIMIT 1');
    if (existingAccounts.length === 0) {
      const defaultAccounts = [
        // Code, Name AR, Name EN, Parent, Type, Nature, Currency, OpBal, CurBal, Notes
        ['1000', 'الأصول', 'Assets', null, 'Asset', 'Debit', 'ILS', 0, 0, 'Control Account / حساب رئيسي'],
        ['1001', 'الصندوق', 'Cashbox', '1000', 'Asset', 'Debit', 'ILS', 50000, 50000, 'Cash Account / حساب النقدية بالصندوق'],
        ['1002', 'البنك', 'Bank', '1000', 'Asset', 'Debit', 'ILS', 250000, 250000, 'Bank Account / حساب البنك الرئيسي'],
        ['1200', 'ذمم العملاء', 'Customer Receivables', '1000', 'Asset', 'Debit', 'ILS', 0, 0, 'A/R Ledger Account / ذمم العملاء المدينين'],
        ['1300', 'المخزون', 'Inventory', '1000', 'Asset', 'Debit', 'ILS', 0, 0, 'Inventory Valuation / حساب بضاعة المخازن'],
        
        ['2000', 'الالتزامات', 'Liabilities', null, 'Liability', 'Credit', 'ILS', 0, 0, 'Control Account / حساب رئيسي'],
        ['2100', 'ذمم الموردين', 'Supplier Payables', '2000', 'Liability', 'Credit', 'ILS', 0, 0, 'A/P Ledger Account / ذمم الموردين الدائنين'],
        
        ['3000', 'حقوق الملكية', 'Equity', null, 'Equity', 'Credit', 'ILS', 300000, 300000, 'Control Account / حساب رئيسي'],
        ['3001', 'رأس المال', 'Capital', '3000', 'Equity', 'Credit', 'ILS', 300000, 300000, 'Company Capital / رأس مال الشركة'],
        ['3002', 'مسحوبات المالك', 'Owner Withdrawals', '3000', 'Equity', 'Debit', 'ILS', 0, 0, 'Owner personal drawings / مسحوبات شخصية للمالك'],

        ['4000', 'الإيرادات', 'Revenue', null, 'Revenue', 'Credit', 'ILS', 0, 0, 'Control Account / حساب رئيسي'],
        ['4001', 'إيرادات المبيعات', 'Sales Revenue', '4000', 'Revenue', 'Credit', 'ILS', 0, 0, 'Operating Revenue / مبيعات البضائع'],
        ['4002', 'مردودات المبيعات', 'Sales Returns', '4000', 'Revenue', 'Debit', 'ILS', 0, 0, 'Sales returns / مرتجعات المبيعات'],

        ['5000', 'المشتريات وتكلفة البضاعة', 'Purchases & Cost of Sales', null, 'Expense', 'Debit', 'ILS', 0, 0, 'Control Account / حساب رئيسي'],
        ['5001', 'المشتريات', 'Purchases', '5000', 'Expense', 'Debit', 'ILS', 0, 0, 'Inventory purchases / تكلفة المشتريات'],
        ['5002', 'مردودات المشتريات', 'Purchase Returns', '5000', 'Expense', 'Credit', 'ILS', 0, 0, 'Purchase returns / مرتجعات المشتريات'],
        ['5003', 'تكلفة البضاعة المباعة', 'Cost of Goods Sold', '5000', 'Expense', 'Debit', 'ILS', 0, 0, 'COGS ledger account / تكلفة المبيعات'],

        ['5100', 'المصاريف التشغيلية', 'Operating Expenses', null, 'Expense', 'Debit', 'ILS', 0, 0, 'Control Account / حساب رئيسي'],
        ['5101', 'مصروف الإيجار', 'Rent Expense', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Office/Warehouse rent / مصاريف إيجار المقرات'],
        ['5102', 'الرواتب', 'Salaries', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Staff Salaries / مصاريف الرواتب والأجور'],
        ['5103', 'الكهرباء والمياه', 'Electricity & Water', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Utilities expense / مصاريف المياه والإنارة'],
        ['5104', 'النقل والشحن', 'Transportation', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Freight charges / شحن البضائع والنقل'],
        ['5105', 'الصيانة', 'Maintenance', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Equipment maintenance / مصاريف الصيانة والترميم'],
        ['5106', 'الإنترنت والاتصالات', 'Internet & Communications', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Comms expenses / مصاريف الاتصال والإنترنت'],
        ['5107', 'التغليف', 'Packaging', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Packing materials / مصاريف اللف والتعليب'],
        ['5108', 'مصاريف متنوعة', 'Miscellaneous Expenses', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'General other expenses / مصاريف إدارية عمومية متنوعة']
      ];

      for (const acc of defaultAccounts) {
        await dbService.execute(
          `INSERT INTO accounts (account_code, company_id, name_ar, name_en, parent_code, account_type, nature, currency, opening_balance, current_balance) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [acc[0], companyId, acc[1], acc[2], acc[3], acc[4], acc[5], acc[6], acc[7], acc[8]]
        );
      }
    }

    // 7. Seed Settings
    const existingSettings = await dbService.query<any>('SELECT name FROM settings LIMIT 1');
    if (existingSettings.length === 0) {
      const defaultSettings = [
        ['Store Name', 'مستودع البركة للمواد الغذائية بالجملة / Al-Barakah Foods'],
        ['Tax Rate', '0.16'], // Default Palestinian tax rate is 16%
        ['Auto-Backup on Close', 'Yes'],
        ['Prefix Sales Invoice', 'INV-'],
        ['Prefix Purchase Invoice', 'PINV-'],
        ['Prefix Receipt Voucher', 'REC-'],
        ['Prefix Payment Voucher', 'PAY-'],
        ['Prefix Journal Voucher', 'JV-'],
        ['Prefix Expense', 'EXP-']
      ];

      for (const [name, val] of defaultSettings) {
        await dbService.execute(
          `INSERT INTO settings (name, company_id, value, description) VALUES (?, ?, ?, ?);`,
          [name, companyId, val, 'Default Seeded Config Setting']
        );
      }
    }

    // 8. Seed a Default Customer & Supplier
    const existingSuppliers = await dbService.query<any>('SELECT id FROM suppliers LIMIT 1');
    if (existingSuppliers.length === 0) {
      await dbService.execute(
        `INSERT INTO suppliers (company_id, code, name, phone, address, tax_number, payment_terms, opening_balance, current_balance) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [companyId, 'S1001', 'مورّد الأغذية العالمي / Al-Watan Foods Co.', '059-888-222', 'Hebron, Palestine', '562134', 'Net 30', 0, 0]
      );
    }

    const existingCustomers = await dbService.query<any>('SELECT id FROM customers LIMIT 1');
    if (existingCustomers.length === 0) {
      await dbService.execute(
        `INSERT INTO customers (company_id, code, name, phone, address, tax_number, sales_rep, credit_limit, payment_terms, opening_balance, current_balance) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [companyId, 'C1001', 'زبون نقدي عام / Walking Cash Client', '0000000000', 'Nablus, Palestine', '000000', 'Hossam', 100000, 'COD', 0, 0]
      );
    }

    // 9. Seed Default Products
    const existingProducts = await dbService.query<any>('SELECT id FROM products LIMIT 1');
    if (existingProducts.length === 0) {
      const defaultProducts = [
        // Code, Barcode, Name AR, Name EN, Category, Brand, Base Unit, Purchase Unit, Sales Unit, Conversion Factor, Purchase Price, Retail Price, Wholesale Price, Stock, MinStock, Expiry
        ['P1001', '6221001234567', 'حليب كامل الدسم 1 لتر', 'Whole Milk 1L', 'ألبان / Dairy', 'الجنيدي / Juneidi', 'كرتونة / Box', 'كرتونة / Box', 'كرتونة / Box', 1.0, 48.0, 60.0, 55.0, 100.0, 10.0, 1],
        ['P1002', '6221009876543', 'أرز مصري ممتاز 5 كغم', 'Egyptian Rice 5kg', 'بقوليات / Grains', 'الشمس / Al-Shams', 'شوال / Bag', 'شوال / Bag', 'شوال / Bag', 1.0, 22.0, 30.0, 27.0, 50.0, 5.0, 0],
        ['P1003', '6223001122334', 'زيت نباتي سعة 3 لتر', 'Vegetable Oil 3L', 'زيوت / Oils', 'الصافي / Al-Safi', 'حبة / Bottle', 'كرتونة / Box', 'حبة / Bottle', 6.0, 120.0, 28.0, 25.0, 200.0, 15.0, 0]
      ];

      for (const p of defaultProducts) {
        await dbService.execute(
          `INSERT INTO products (company_id, code, barcode, name_ar, name_en, category, brand, base_unit, purchase_unit, sales_unit, conversion_factor, purchase_price, retail_price, wholesale_price, current_stock, min_stock_level, track_expiry) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [companyId, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], p[9], p[10], p[11], p[12], p[13], p[14], p[15]]
        );

        // Seed initial stock movement for the product to make it consistent with double-entry
        await dbService.execute(
          `INSERT INTO inventory_movements (company_id, product_id, movement_type, ref_no, movement_date, quantity, cost_price, sales_price, notes, created_by) 
           VALUES (?, (SELECT id FROM products WHERE code = ?), ?, ?, ?, ?, ?, ?, ?, ?);`,
          [companyId, p[0], 'Opening Stock', 'INIT', new Date().toISOString(), p[13], p[10], p[12], 'Initial Opening Seed Stock', 'System']
        );
      }
    }

    await dbService.commit();

    // -----------------------------------------------------------------------
    // SCHEMA MIGRATIONS: Patch existing databases that were created before
    // these columns/indexes were added. These are safe to run multiple times.
    // -----------------------------------------------------------------------
    await runSchemaMigrations();
  } catch (err) {
    await dbService.rollback();
    throw err;
  }
}

/**
 * Safe, idempotent schema migrations for databases that were initialized
 * before new columns or indexes were introduced. Each migration is wrapped
 * in its own try/catch so one failure does not block the others.
 */
async function runSchemaMigrations(): Promise<void> {
  await dbService.initialize();

  // 1. Add last_login column to users (if missing)
  try {
    await dbService.execute(`ALTER TABLE users ADD COLUMN last_login TIMESTAMP`);
  } catch {
    // Column already exists — ignore
  }

  // 2. Add force_password_change column to users (if missing)
  try {
    await dbService.execute(`ALTER TABLE users ADD COLUMN force_password_change INTEGER DEFAULT 0`);
  } catch {
    // Column already exists — ignore
  }

  // 3. Index: users.username  (speeds up every login)
  try {
    await dbService.execute(
      `CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)`
    );
  } catch { /* ignore */ }

  // 4. Index: products.barcode  (speeds up barcode scanner lookups)
  try {
    await dbService.execute(
      `CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode)`
    );
  } catch { /* ignore */ }

  // 5. Composite index: sales_invoices(company_id, invoice_date)  (speeds up all date-range reports)
  try {
    await dbService.execute(
      `CREATE INDEX IF NOT EXISTS idx_sales_invoices_company_date ON sales_invoices(company_id, invoice_date)`
    );
  } catch { /* ignore */ }

  // 6. Composite index: purchase_invoices(company_id, invoice_date)
  try {
    await dbService.execute(
      `CREATE INDEX IF NOT EXISTS idx_purchase_invoices_company_date ON purchase_invoices(company_id, invoice_date)`
    );
  } catch { /* ignore */ }

  // 7. Index: inventory_movements.product_id  (speeds up stock card & traceability)
  try {
    await dbService.execute(
      `CREATE INDEX IF NOT EXISTS idx_inventory_movements_product ON inventory_movements(product_id)`
    );
  } catch { /* ignore */ }

  // 8. Index: journal_entry_lines.account_code  (speeds up general ledger)
  try {
    await dbService.execute(
      `CREATE INDEX IF NOT EXISTS idx_jel_account_code ON journal_entry_lines(account_code)`
    );
  } catch { /* ignore */ }

  // 9. Index: audit_logs(company_id, created_at)  (speeds up log browsing)
  try {
    await dbService.execute(
      `CREATE INDEX IF NOT EXISTS idx_audit_logs_company_date ON audit_logs(company_id, created_at)`
    );
  } catch { /* ignore */ }


  // 10. Add new tables for manufacturing, restaurant tables, employee attendance & payments
  const erpNewTables = [
    `CREATE TABLE IF NOT EXISTS employee_attendance (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      employee_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      check_in TEXT,
      check_out TEXT,
      hours_worked REAL DEFAULT 0,
      status TEXT DEFAULT 'Present',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      notes TEXT,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(employee_id) REFERENCES employees(id)
    );`,
    `CREATE TABLE IF NOT EXISTS salary_payments (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      employee_id INTEGER NOT NULL,
      payment_date TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL,
      paid_from_account TEXT,
      notes TEXT,
      created_by TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(employee_id) REFERENCES employees(id)
    );`,
    `CREATE TABLE IF NOT EXISTS bom_formulas (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      finished_product_id INTEGER NOT NULL,
      production_quantity REAL DEFAULT 1.0,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(finished_product_id) REFERENCES products(id)
    );`,
    `CREATE TABLE IF NOT EXISTS bom_items (
      id SERIAL PRIMARY KEY,
      bom_formula_id INTEGER NOT NULL,
      raw_product_id INTEGER NOT NULL,
      quantity REAL NOT NULL,
      FOREIGN KEY(bom_formula_id) REFERENCES bom_formulas(id) ON DELETE CASCADE,
      FOREIGN KEY(raw_product_id) REFERENCES products(id)
    );`,
    `CREATE TABLE IF NOT EXISTS manufacturing_operations (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      bom_formula_id INTEGER NOT NULL,
      finished_product_id INTEGER NOT NULL,
      quantity_produced REAL NOT NULL,
      operation_date TEXT NOT NULL,
      notes TEXT,
      created_by TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id),
      FOREIGN KEY(bom_formula_id) REFERENCES bom_formulas(id),
      FOREIGN KEY(finished_product_id) REFERENCES products(id)
    );`,
    `CREATE TABLE IF NOT EXISTS restaurant_orders (
      id SERIAL PRIMARY KEY,
      company_id INTEGER NOT NULL,
      table_number INTEGER NOT NULL,
      waiter_name TEXT NOT NULL,
      status TEXT DEFAULT 'Occupied',
      subtotal REAL DEFAULT 0,
      discount REAL DEFAULT 0,
      tax REAL DEFAULT 0,
      grand_total REAL DEFAULT 0,
      payment_method TEXT,
      receipt_image_path TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,
    `CREATE TABLE IF NOT EXISTS restaurant_order_items (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity REAL NOT NULL,
      unit_price REAL NOT NULL,
      unit_used TEXT NOT NULL,
      subtotal REAL NOT NULL,
      FOREIGN KEY(order_id) REFERENCES restaurant_orders(id) ON DELETE CASCADE,
      FOREIGN KEY(product_id) REFERENCES products(id)
    );`
  ];

  for (const newTable of erpNewTables) {
    try {
      await dbService.execute(newTable);
    } catch (err) {
      console.error('Error creating new table:', err);
    }
  }

  // 11. Add new columns to existing tables
  try {
    await dbService.execute(`ALTER TABLE employees ADD COLUMN weekly_salary REAL DEFAULT 0;`);
  } catch {}
  try {
    await dbService.execute(`ALTER TABLE employees ADD COLUMN current_balance REAL DEFAULT 0;`);
  } catch {}

  try {
    await dbService.execute(`ALTER TABLE sales_invoices ADD COLUMN keep_change INTEGER DEFAULT 0;`);
  } catch {}
  try {
    await dbService.execute(`ALTER TABLE sales_invoices ADD COLUMN change_amount REAL DEFAULT 0;`);
  } catch {}
  try {
    await dbService.execute(`ALTER TABLE sales_invoices ADD COLUMN table_number INTEGER;`);
  } catch {}
  try {
    await dbService.execute(`ALTER TABLE sales_invoices ADD COLUMN waiter_name TEXT;`);
  } catch {}

  // 12. Seed Waiter Role & Default Permissions
  try {
    const existingWaiter = await dbService.query<any>('SELECT role FROM roles WHERE role = ?', ['Waiter']);
    if (existingWaiter.length === 0) {
      await dbService.execute(`INSERT INTO roles (role, description) VALUES (?, ?);`, ['Waiter', 'Default Waiter / Host Access / نادل/مضيف']);
    }

    const waiterPerms = [
      ['Waiter', 'Restaurant_Tables', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'No'],
      ['Waiter', 'Sales_Discount', 'No', 'No', 'No', 'No', 'No', 'No'],
      ['Waiter', 'Sales_Tax', 'No', 'No', 'No', 'No', 'No', 'No'],
      ['Waiter', 'Table_Pay', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'No'],
      ['Waiter', 'Table_Receipt', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'No'],
      ['Waiter', 'Manufacturing', 'No', 'No', 'No', 'No', 'No', 'No']
    ];

    for (const p of waiterPerms) {
      const existing = await dbService.query<any>(
        'SELECT id FROM permissions WHERE role = ? AND module_name = ?',
        [p[0], p[1]]
      );
      if (existing.length === 0) {
        await dbService.execute(
          `INSERT INTO permissions (role, module_name, can_view, can_add, can_edit, can_delete, can_print, can_export) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
          p
        );
      }
    }
  } catch (err) {
    console.error('Seeding Waiter role and permissions error:', err);
  }

  // 13. Seed default Settings
  try {
    const defaultSettings = [
      ['Tax Default Behavior', 'Enable', 'Default behavior for applying POS tax (Enable/Disable)'],
      ['Table Count', '10', 'Total number of tables in restaurant settings'],
      ['Receipt Upload Required', 'Yes', 'Requirement to upload receipt for bank transfers (Yes/No)']
    ];

    for (const [name, val, desc] of defaultSettings) {
      const existing = await dbService.query<any>('SELECT name FROM settings WHERE name = ?', [name]);
      if (existing.length === 0) {
        const companies = await dbService.query<any>('SELECT id FROM companies');
        for (const company of companies) {
          await dbService.execute(
            `INSERT INTO settings (name, company_id, value, description) VALUES (?, ?, ?, ?);`,
            [name, company.id, val, desc]
          );
        }
      }
    }
  } catch (err) {
    console.error('Seeding default settings error:', err);
  }

  // 14. Create Performance Indexes
  const performanceIndexes = [
    `CREATE INDEX IF NOT EXISTS idx_products_company_code ON products(company_id, code);`,
    `CREATE INDEX IF NOT EXISTS idx_products_company_barcode ON products(company_id, barcode);`,
    `CREATE INDEX IF NOT EXISTS idx_sales_invoices_company_date ON sales_invoices(company_id, invoice_date DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_purchase_invoices_company_date ON purchase_invoices(company_id, invoice_date DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_sales_invoice_items_invoice ON sales_invoice_items(invoice_no);`,
    `CREATE INDEX IF NOT EXISTS idx_purchase_invoice_items_invoice ON purchase_invoice_items(invoice_no);`,
    `CREATE INDEX IF NOT EXISTS idx_cashbox_tx_company_date ON cashbox_transactions(company_id, transaction_date DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_audit_logs_company_created ON audit_logs(company_id, created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_customers_company_code ON customers(company_id, code);`,
    `CREATE INDEX IF NOT EXISTS idx_suppliers_company_code ON suppliers(company_id, code);`
  ];

  for (const idxQuery of performanceIndexes) {
    try {
      await dbService.execute(idxQuery);
    } catch (err) {
      console.error('Error creating database performance index:', err);
    }
  }
}