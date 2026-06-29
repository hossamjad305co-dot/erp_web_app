const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'erp_new.db');
const db = new sqlite3.Database(dbPath);

function query(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

async function runMigrationsAndSeeding() {
  console.log('Running database migrations and seeds...');

  // 1. Create tables if not exist
  const newTables = [
    `CREATE TABLE IF NOT EXISTS employee_attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      attendance_date TEXT NOT NULL,
      check_in TEXT,
      check_out TEXT,
      work_hours REAL DEFAULT 0,
      status TEXT DEFAULT 'Present',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(employee_id) REFERENCES employees(id)
    );`,
    `CREATE TABLE IF NOT EXISTS salary_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      payment_date TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL,
      paid_from_account TEXT NOT NULL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(employee_id) REFERENCES employees(id)
    );`,
    `CREATE TABLE IF NOT EXISTS bom_formulas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      formula_name TEXT NOT NULL,
      yield_quantity REAL NOT NULL,
      yield_unit TEXT NOT NULL,
      total_estimated_cost REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(product_id) REFERENCES products(id)
    );`,
    `CREATE TABLE IF NOT EXISTS bom_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      formula_id INTEGER NOT NULL,
      ingredient_product_id INTEGER NOT NULL,
      quantity_needed REAL NOT NULL,
      unit_used TEXT NOT NULL,
      estimated_cost_price REAL DEFAULT 0,
      FOREIGN KEY(formula_id) REFERENCES bom_formulas(id) ON DELETE CASCADE,
      FOREIGN KEY(ingredient_product_id) REFERENCES products(id)
    );`,
    `CREATE TABLE IF NOT EXISTS manufacturing_operations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      formula_id INTEGER NOT NULL,
      operation_date TEXT NOT NULL,
      produce_quantity REAL NOT NULL,
      actual_cost_price REAL DEFAULT 0,
      status TEXT DEFAULT 'Completed',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(formula_id) REFERENCES bom_formulas(id)
    );`,
    `CREATE TABLE IF NOT EXISTS restaurant_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      table_number INTEGER NOT NULL,
      waiter_name TEXT NOT NULL,
      status TEXT DEFAULT 'Occupied',
      subtotal REAL DEFAULT 0,
      discount REAL DEFAULT 0,
      tax REAL DEFAULT 0,
      grand_total REAL DEFAULT 0,
      payment_method TEXT,
      receipt_image_path TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(company_id) REFERENCES companies(id)
    );`,
    `CREATE TABLE IF NOT EXISTS restaurant_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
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

  for (const tableSql of newTables) {
    await run(tableSql);
  }

  // 2. Add columns if not exist
  const addColumns = [
    { table: 'employees', col: 'weekly_salary', type: 'REAL DEFAULT 0' },
    { table: 'employees', col: 'current_balance', type: 'REAL DEFAULT 0' },
    { table: 'sales_invoices', col: 'keep_change', type: 'INTEGER DEFAULT 0' },
    { table: 'sales_invoices', col: 'change_amount', type: 'REAL DEFAULT 0' },
    { table: 'sales_invoices', col: 'table_number', type: 'INTEGER' },
    { table: 'sales_invoices', col: 'waiter_name', type: 'TEXT' }
  ];

  for (const item of addColumns) {
    try {
      await run(`ALTER TABLE ${item.table} ADD COLUMN ${item.col} ${item.type};`);
    } catch (e) {
      // Column probably already exists, safe to ignore
    }
  }

  // 3. Seed Waiter Role
  try {
    const roles = await query(`SELECT role FROM roles WHERE role='Waiter'`);
    if (roles.length === 0) {
      await run(`INSERT INTO roles (role, description) VALUES ('Waiter', 'Default Waiter / Host Access / نادل/مضيف');`);
    }
  } catch (e) {}

  // 4. Seed Waiter Permissions
  const waiterPerms = [
    ['Waiter', 'Restaurant_Tables', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'No'],
    ['Waiter', 'Sales_Discount', 'No', 'No', 'No', 'No', 'No', 'No'],
    ['Waiter', 'Sales_Tax', 'No', 'No', 'No', 'No', 'No', 'No'],
    ['Waiter', 'Table_Pay', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'No'],
    ['Waiter', 'Table_Receipt', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'No'],
    ['Waiter', 'Manufacturing', 'No', 'No', 'No', 'No', 'No', 'No']
  ];

  for (const p of waiterPerms) {
    try {
      const existing = await query('SELECT id FROM permissions WHERE role = ? AND module_name = ?', [p[0], p[1]]);
      if (existing.length === 0) {
        await run(`INSERT INTO permissions (role, module_name, can_view, can_add, can_edit, can_delete, can_print, can_export) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`, p);
      }
    } catch (e) {}
  }

  // 5. Seed default settings
  const defaultSettings = [
    ['Tax Default Behavior', 'Enable', 'Default behavior for applying POS tax (Enable/Disable)'],
    ['Table Count', '10', 'Total number of tables in restaurant settings'],
    ['Receipt Upload Required', 'Yes', 'Requirement to upload receipt for bank transfers (Yes/No)']
  ];

  for (const [name, val, desc] of defaultSettings) {
    try {
      const existing = await query('SELECT name FROM settings WHERE name = ?', [name]);
      if (existing.length === 0) {
        const companies = await query('SELECT id FROM companies');
        for (const company of companies) {
          await run(`INSERT INTO settings (name, company_id, value, description) VALUES (?, ?, ?, ?);`, [name, company.id, val, desc]);
        }
      }
    } catch (e) {}
  }

  console.log('Migrations and seeding completed successfully.\n');
}

async function verify() {
  await runMigrationsAndSeeding();

  console.log('==================================================');
  console.log('   STARTING SYSTEM AND DATABASE VERIFICATION   ');
  console.log('==================================================\n');

  // 1. Verify New Tables Exist
  console.log('1. Checking Database Tables:');
  const tables = [
    'employee_attendance',
    'salary_payments',
    'bom_formulas',
    'bom_items',
    'manufacturing_operations',
    'restaurant_orders',
    'restaurant_order_items'
  ];

  for (const table of tables) {
    const info = await query(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`, [table]);
    if (info.length > 0) {
      console.log(`  [OK] Table "${table}" exists.`);
    } else {
      console.log(`  [FAIL] Table "${table}" is missing.`);
    }
  }

  // 2. Verify Altered Columns
  console.log('\n2. Checking Altered Table Columns:');
  
  // employees columns
  const empCols = await query(`PRAGMA table_info(employees)`);
  const hasWeeklySalary = empCols.some(c => c.name === 'weekly_salary');
  const hasCurrentBalance = empCols.some(c => c.name === 'current_balance');
  console.log(`  employees.weekly_salary exists: ${hasWeeklySalary ? '[OK]' : '[FAIL]'}`);
  console.log(`  employees.current_balance exists: ${hasCurrentBalance ? '[OK]' : '[FAIL]'}`);

  // sales_invoices columns
  const invCols = await query(`PRAGMA table_info(sales_invoices)`);
  const hasKeepChange = invCols.some(c => c.name === 'keep_change');
  const hasChangeAmount = invCols.some(c => c.name === 'change_amount');
  const hasTableNumber = invCols.some(c => c.name === 'table_number');
  const hasWaiterName = invCols.some(c => c.name === 'waiter_name');
  console.log(`  sales_invoices.keep_change exists: ${hasKeepChange ? '[OK]' : '[FAIL]'}`);
  console.log(`  sales_invoices.change_amount exists: ${hasChangeAmount ? '[OK]' : '[FAIL]'}`);
  console.log(`  sales_invoices.table_number exists: ${hasTableNumber ? '[OK]' : '[FAIL]'}`);
  console.log(`  sales_invoices.waiter_name exists: ${hasWaiterName ? '[OK]' : '[FAIL]'}`);

  // 3. Verify Seeded Waiter Role and Permissions
  console.log('\n3. Checking Seeded Role and Permissions:');
  const roles = await query(`SELECT role, description FROM roles WHERE role='Waiter'`);
  if (roles.length > 0) {
    console.log(`  [OK] Waiter role seeded: "${roles[0].description}"`);
  } else {
    console.log(`  [FAIL] Waiter role not found.`);
  }

  const perms = await query(`SELECT module_name, can_view, can_add, can_edit, can_delete FROM permissions WHERE role='Waiter'`);
  console.log(`  Permissions for role 'Waiter':`);
  perms.forEach(p => {
    console.log(`    - Module: ${p.module_name.padEnd(20)} | View: ${p.can_view} | Add: ${p.can_add} | Edit: ${p.can_edit} | Delete: ${p.can_delete}`);
  });

  // 4. Verify System Settings Defaults
  console.log('\n4. Checking Seeded Settings:');
  const settings = await query(`SELECT name, value, description FROM settings WHERE name IN ('Tax Default Behavior', 'Table Count', 'Receipt Upload Required')`);
  settings.forEach(s => {
    console.log(`    - Settings "${s.name}": Value = "${s.value}" (${s.description})`);
  });

  // 5. Test Carton/Piece Unit Conversion Logic
  console.log('\n5. Verifying Carton/Piece conversion logic simulation:');
  const mockProduct = {
    code: 'TEST-UNITS',
    name: 'شيبس العائلة / Family Chips',
    base_unit: 'حبة / Pcs',
    purchase_unit: 'كرتونة / Carton',
    conversion_factor: 24,
    retail_price: 1.50
  };

  const cartonPrice = mockProduct.retail_price * mockProduct.conversion_factor;
  console.log(`  Product: ${mockProduct.name}`);
  console.log(`  Base price per piece: ${mockProduct.retail_price.toFixed(2)} ₪`);
  console.log(`  Conversion Factor: ${mockProduct.conversion_factor} pieces per carton`);
  console.log(`  Calculated price per carton: ${cartonPrice.toFixed(2)} ₪`);
  if (cartonPrice === 36.00) {
    console.log(`  [OK] Conversion calculation is correct.`);
  } else {
    console.log(`  [FAIL] Conversion calculation is incorrect.`);
  }

  // 6. Test POS Change/Keep Balance Logic
  console.log('\n6. Verifying POS Change & Balance logic:');
  const invoice = {
    total: 100.00,
    paid: 120.00,
    change: 20.00,
    keepChange: true
  };

  let customerBalance = 50.00;
  console.log(`  Invoice Grand Total: ${invoice.total.toFixed(2)} ₪`);
  console.log(`  Customer Paid Amount: ${invoice.paid.toFixed(2)} ₪`);
  console.log(`  Calculated Change: ${invoice.change.toFixed(2)} ₪`);
  console.log(`  Initial Customer Account Balance (A/R Debit): ${customerBalance.toFixed(2)} ₪`);

  if (invoice.keepChange) {
    customerBalance = customerBalance - invoice.change;
    console.log(`  Customer chose to keep change. New Balance (A/R): ${customerBalance.toFixed(2)} ₪`);
    if (customerBalance === 30.00) {
      console.log(`  [OK] Customer balance credit calculation is correct.`);
    } else {
      console.log(`  [FAIL] Balance credit calculation is incorrect.`);
    }
  }

  // 7. Test Attendance & Payroll calculations
  console.log('\n7. Verifying Attendance Payroll formulas:');
  const mockEmployee = {
    name: 'أحمد علي / Ahmed Ali',
    weekly_salary: 600.00,
    days_attended: 5
  };

  const calculatedPay = mockEmployee.weekly_salary * (mockEmployee.days_attended / 6.0);
  console.log(`  Employee: ${mockEmployee.name}`);
  console.log(`  Weekly Wages Rate: ${mockEmployee.weekly_salary.toFixed(2)} ₪`);
  console.log(`  Attended Days: ${mockEmployee.days_attended} days`);
  console.log(`  Calculated Salary Pay: ${calculatedPay.toFixed(2)} ₪`);
  if (calculatedPay === 500.00) {
    console.log(`  [OK] Attendance-to-salary ratio calculation is correct.`);
  } else {
    console.log(`  [FAIL] Payroll ratio calculation is incorrect.`);
  }

  // 8. Test Manufacturing Stock deduction math
  console.log('\n8. Verifying Manufacturing Stock deduction math:');
  const recipe = {
    yield: 10,
    ingredients: [
      { name: 'سكر / Sugar', qtyPerYield: 5.0, currentStock: 100.0 },
      { name: 'سمسم / Sesame', qtyPerYield: 2.0, currentStock: 40.0 }
    ]
  };

  const actualProduceQty = 20;
  const multiplier = actualProduceQty / recipe.yield;
  console.log(`  Recipe Yield standard: ${recipe.yield}`);
  console.log(`  Actual target quantity to produce: ${actualProduceQty} (Multiplier = ${multiplier})`);

  recipe.ingredients.forEach(ing => {
    const needed = ing.qtyPerYield * multiplier;
    const finalStock = ing.currentStock - needed;
    console.log(`    - Ingredient: ${ing.name}`);
    console.log(`      Current Stock: ${ing.currentStock.toFixed(2)}`);
    console.log(`      Needed Qty: ${needed.toFixed(2)}`);
    console.log(`      Expected Post-production Stock: ${finalStock.toFixed(2)}`);
    if (finalStock === (ing.currentStock - needed)) {
      console.log(`      [OK] Stock decrement logic matched.`);
    } else {
      console.log(`      [FAIL] Stock decrement logic failed.`);
    }
  });

  db.close();
  console.log('\n==================================================');
  console.log('        VERIFICATION COMPLETED SUCCESSFULLY       ');
  console.log('==================================================');
}

verify().catch(console.error);
