-- 0001_init_schema.sql
-- PostgreSQL initial database schema migration for Al-Barakah ERP

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Companies
CREATE TABLE IF NOT EXISTS companies (
  id SERIAL PRIMARY KEY,
  name_ar VARCHAR(255) NOT NULL,
  name_en VARCHAR(255) NOT NULL,
  tax_number VARCHAR(100),
  phone VARCHAR(50),
  address TEXT,
  logo_path TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 2. Roles
CREATE TABLE IF NOT EXISTS roles (
  role VARCHAR(100) PRIMARY KEY,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 3. Users
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  username VARCHAR(100) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  fullname VARCHAR(255) NOT NULL,
  role VARCHAR(100) NOT NULL REFERENCES roles(role),
  status VARCHAR(50) DEFAULT 'Active',
  phone VARCHAR(50),
  email VARCHAR(150),
  notes TEXT,
  last_login TIMESTAMP,
  force_password_change INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 4. Permissions
CREATE TABLE IF NOT EXISTS permissions (
  id SERIAL PRIMARY KEY,
  role VARCHAR(100) NOT NULL REFERENCES roles(role) ON DELETE CASCADE,
  module_name VARCHAR(150) NOT NULL,
  can_view VARCHAR(10) DEFAULT 'No',
  can_add VARCHAR(10) DEFAULT 'No',
  can_edit VARCHAR(10) DEFAULT 'No',
  can_delete VARCHAR(10) DEFAULT 'No',
  can_print VARCHAR(10) DEFAULT 'No',
  can_export VARCHAR(10) DEFAULT 'No',
  can_approve VARCHAR(10) DEFAULT 'No',
  can_pay VARCHAR(10) DEFAULT 'No',
  can_apply_discount VARCHAR(10) DEFAULT 'No',
  can_toggle_tax VARCHAR(10) DEFAULT 'No',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 5. Currencies
CREATE TABLE IF NOT EXISTS currencies (
  currency_code VARCHAR(10) PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  name_ar VARCHAR(100) NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  symbol VARCHAR(20) NOT NULL,
  exchange_rate DOUBLE PRECISION DEFAULT 1.0,
  is_base INTEGER DEFAULT 0,
  status VARCHAR(50) DEFAULT 'Active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 6. Accounts (Chart of Accounts)
CREATE TABLE IF NOT EXISTS accounts (
  account_code VARCHAR(100) PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  name_ar VARCHAR(255) NOT NULL,
  name_en VARCHAR(255) NOT NULL,
  parent_code VARCHAR(100),
  account_type VARCHAR(100) NOT NULL,
  nature VARCHAR(50) NOT NULL, -- Debit, Credit
  currency VARCHAR(10) NOT NULL,
  opening_balance DOUBLE PRECISION DEFAULT 0,
  current_balance DOUBLE PRECISION DEFAULT 0,
  status VARCHAR(50) DEFAULT 'Active',
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 7. Products
CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  code VARCHAR(100) UNIQUE NOT NULL,
  barcode VARCHAR(100),
  name_ar VARCHAR(255) NOT NULL,
  name_en VARCHAR(255) NOT NULL,
  category VARCHAR(150),
  brand VARCHAR(150),
  base_unit VARCHAR(50) NOT NULL,
  purchase_unit VARCHAR(50) NOT NULL,
  sales_unit VARCHAR(50) NOT NULL,
  conversion_factor DOUBLE PRECISION DEFAULT 1.0,
  purchase_price DOUBLE PRECISION DEFAULT 0,
  retail_price DOUBLE PRECISION DEFAULT 0,
  wholesale_price DOUBLE PRECISION DEFAULT 0,
  current_stock DOUBLE PRECISION DEFAULT 0,
  min_stock_level DOUBLE PRECISION DEFAULT 0,
  track_batch INTEGER DEFAULT 0,
  track_expiry INTEGER DEFAULT 0,
  preferred_supplier VARCHAR(255),
  purchase_carton_price DOUBLE PRECISION DEFAULT 0,
  sale_carton_price DOUBLE PRECISION DEFAULT 0,
  default_purchase_unit VARCHAR(50) DEFAULT 'piece',
  default_sale_unit VARCHAR(50) DEFAULT 'piece',
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 8. Customers
CREATE TABLE IF NOT EXISTS customers (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  code VARCHAR(100) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(50),
  address TEXT,
  tax_number VARCHAR(100),
  sales_rep VARCHAR(255),
  credit_limit DOUBLE PRECISION DEFAULT 0,
  payment_terms VARCHAR(100),
  opening_balance DOUBLE PRECISION DEFAULT 0,
  current_balance DOUBLE PRECISION DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 9. Suppliers
CREATE TABLE IF NOT EXISTS suppliers (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  code VARCHAR(100) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(50),
  address TEXT,
  tax_number VARCHAR(100),
  payment_terms VARCHAR(100),
  opening_balance DOUBLE PRECISION DEFAULT 0,
  current_balance DOUBLE PRECISION DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 10. Sales Invoices
CREATE TABLE IF NOT EXISTS sales_invoices (
  invoice_no VARCHAR(100) PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  invoice_date TIMESTAMP NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  payment_type VARCHAR(50) NOT NULL,
  payment_status VARCHAR(50) DEFAULT 'Unpaid',
  currency VARCHAR(10) NOT NULL,
  exchange_rate DOUBLE PRECISION DEFAULT 1.0,
  subtotal DOUBLE PRECISION DEFAULT 0,
  discount DOUBLE PRECISION DEFAULT 0,
  tax DOUBLE PRECISION DEFAULT 0,
  tax_rate DOUBLE PRECISION DEFAULT 0.16,
  grand_total DOUBLE PRECISION DEFAULT 0,
  paid_amount DOUBLE PRECISION DEFAULT 0,
  remaining_amount DOUBLE PRECISION DEFAULT 0,
  payment_account VARCHAR(100) REFERENCES accounts(account_code),
  payment_date TIMESTAMP,
  linked_receipt_voucher_id VARCHAR(100),
  payment_notes TEXT,
  notes TEXT,
  invoice_type VARCHAR(50) DEFAULT 'SAL',
  keep_change INTEGER DEFAULT 0,
  change_amount DOUBLE PRECISION DEFAULT 0,
  table_number INTEGER,
  waiter_name VARCHAR(255),
  created_by VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by_user VARCHAR(100), -- alias field if needed
  updated_by_user VARCHAR(100)
);

-- 11. Sales Invoice Items
CREATE TABLE IF NOT EXISTS sales_invoice_items (
  id SERIAL PRIMARY KEY,
  invoice_no VARCHAR(100) NOT NULL REFERENCES sales_invoices(invoice_no) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity DOUBLE PRECISION NOT NULL,
  unit_price DOUBLE PRECISION NOT NULL,
  unit_used VARCHAR(50) NOT NULL,
  subtotal DOUBLE PRECISION NOT NULL,
  cost_price DOUBLE PRECISION NOT NULL,
  profit DOUBLE PRECISION NOT NULL,
  batch_no VARCHAR(100),
  expiry_date VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 12. Purchase Invoices
CREATE TABLE IF NOT EXISTS purchase_invoices (
  invoice_no VARCHAR(100) PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  invoice_date TIMESTAMP NOT NULL,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  payment_type VARCHAR(50) NOT NULL,
  payment_status VARCHAR(50) DEFAULT 'Unpaid',
  currency VARCHAR(10) NOT NULL,
  exchange_rate DOUBLE PRECISION DEFAULT 1.0,
  subtotal DOUBLE PRECISION DEFAULT 0,
  discount DOUBLE PRECISION DEFAULT 0,
  tax DOUBLE PRECISION DEFAULT 0,
  tax_rate DOUBLE PRECISION DEFAULT 0.16,
  grand_total DOUBLE PRECISION DEFAULT 0,
  paid_amount DOUBLE PRECISION DEFAULT 0,
  remaining_amount DOUBLE PRECISION DEFAULT 0,
  payment_account VARCHAR(100) REFERENCES accounts(account_code),
  payment_date TIMESTAMP,
  linked_payment_voucher_id VARCHAR(100),
  payment_notes TEXT,
  notes TEXT,
  created_by VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  updated_by VARCHAR(100)
);

-- 13. Purchase Invoice Items
CREATE TABLE IF NOT EXISTS purchase_invoice_items (
  id SERIAL PRIMARY KEY,
  invoice_no VARCHAR(100) NOT NULL REFERENCES purchase_invoices(invoice_no) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity DOUBLE PRECISION NOT NULL,
  unit_price DOUBLE PRECISION NOT NULL,
  unit_used VARCHAR(50) NOT NULL,
  subtotal DOUBLE PRECISION NOT NULL,
  batch_no VARCHAR(100),
  expiry_date VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 14. Inventory Movements
CREATE TABLE IF NOT EXISTS inventory_movements (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  movement_type VARCHAR(50) NOT NULL,
  ref_no VARCHAR(100) NOT NULL,
  movement_date TIMESTAMP NOT NULL,
  quantity DOUBLE PRECISION NOT NULL,
  cost_price DOUBLE PRECISION DEFAULT 0,
  sales_price DOUBLE PRECISION DEFAULT 0,
  notes TEXT,
  batch_no VARCHAR(100),
  expiry_date VARCHAR(50),
  created_by VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  updated_by VARCHAR(100)
);

-- 15. Cashbox Transactions
CREATE TABLE IF NOT EXISTS cashbox_transactions (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  ref_no VARCHAR(100) NOT NULL,
  transaction_date TIMESTAMP NOT NULL,
  account_code VARCHAR(100) NOT NULL REFERENCES accounts(account_code),
  party_type VARCHAR(50),
  party_id INTEGER,
  amount DOUBLE PRECISION NOT NULL,
  transaction_type VARCHAR(50) NOT NULL,
  source_type VARCHAR(100),
  source_id VARCHAR(100),
  invoice_no VARCHAR(100),
  notes TEXT,
  currency VARCHAR(10) NOT NULL,
  exchange_rate DOUBLE PRECISION DEFAULT 1.0,
  created_by VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  updated_by VARCHAR(100)
);

-- 16. Expenses
CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  voucher_no VARCHAR(100) UNIQUE NOT NULL,
  expense_date TIMESTAMP NOT NULL,
  account_code VARCHAR(100) NOT NULL REFERENCES accounts(account_code),
  amount DOUBLE PRECISION NOT NULL,
  notes TEXT,
  paid_from VARCHAR(100) NOT NULL REFERENCES accounts(account_code),
  created_by VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  updated_by VARCHAR(100)
);

-- 17. Journal Entries
CREATE TABLE IF NOT EXISTS journal_entries (
  journal_id VARCHAR(100) PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  entry_date TIMESTAMP NOT NULL,
  ref_type VARCHAR(100),
  ref_no VARCHAR(100),
  description TEXT,
  authorized_operator VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 18. Journal Entry Lines
CREATE TABLE IF NOT EXISTS journal_entry_lines (
  id SERIAL PRIMARY KEY,
  journal_id VARCHAR(100) NOT NULL REFERENCES journal_entries(journal_id) ON DELETE CASCADE,
  account_code VARCHAR(100) NOT NULL REFERENCES accounts(account_code),
  debit DOUBLE PRECISION DEFAULT 0,
  credit DOUBLE PRECISION DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 19. Settings
CREATE TABLE IF NOT EXISTS settings (
  name VARCHAR(150) PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  value TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 20. Attachments
CREATE TABLE IF NOT EXISTS attachments (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  entity_type VARCHAR(100) NOT NULL,
  entity_id VARCHAR(100) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_path TEXT NOT NULL,
  upload_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 21. User Dashboard Settings
CREATE TABLE IF NOT EXISTS user_dashboard_settings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  company_id INTEGER NOT NULL REFERENCES companies(id),
  card_id VARCHAR(100) NOT NULL,
  is_visible INTEGER DEFAULT 1,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 22. Sales Returns
CREATE TABLE IF NOT EXISTS sales_returns (
  return_no VARCHAR(100) PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  return_date TIMESTAMP NOT NULL,
  original_invoice_no VARCHAR(100),
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  payment_type VARCHAR(100) NOT NULL,
  currency VARCHAR(10) NOT NULL,
  exchange_rate DOUBLE PRECISION DEFAULT 1.0,
  subtotal DOUBLE PRECISION DEFAULT 0,
  discount DOUBLE PRECISION DEFAULT 0,
  tax DOUBLE PRECISION DEFAULT 0,
  tax_rate DOUBLE PRECISION DEFAULT 0.16,
  grand_total DOUBLE PRECISION DEFAULT 0,
  refund_method VARCHAR(100) NOT NULL,
  reason TEXT,
  notes TEXT,
  created_by VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  updated_by VARCHAR(100)
);

-- 23. Sales Return Items
CREATE TABLE IF NOT EXISTS sales_return_items (
  id SERIAL PRIMARY KEY,
  return_no VARCHAR(100) NOT NULL REFERENCES sales_returns(return_no) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity DOUBLE PRECISION NOT NULL,
  unit_price DOUBLE PRECISION NOT NULL,
  unit_used VARCHAR(50) NOT NULL,
  subtotal DOUBLE PRECISION NOT NULL,
  cost_price DOUBLE PRECISION NOT NULL,
  profit DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 24. Purchase Returns
CREATE TABLE IF NOT EXISTS purchase_returns (
  return_no VARCHAR(100) PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  return_date TIMESTAMP NOT NULL,
  original_invoice_no VARCHAR(100),
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  payment_type VARCHAR(100) NOT NULL,
  currency VARCHAR(10) NOT NULL,
  exchange_rate DOUBLE PRECISION DEFAULT 1.0,
  subtotal DOUBLE PRECISION DEFAULT 0,
  discount DOUBLE PRECISION DEFAULT 0,
  tax DOUBLE PRECISION DEFAULT 0,
  tax_rate DOUBLE PRECISION DEFAULT 0.16,
  grand_total DOUBLE PRECISION DEFAULT 0,
  refund_method VARCHAR(100) NOT NULL,
  reason TEXT,
  notes TEXT,
  created_by VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  updated_by VARCHAR(100)
);

-- 25. Purchase Return Items
CREATE TABLE IF NOT EXISTS purchase_return_items (
  id SERIAL PRIMARY KEY,
  return_no VARCHAR(100) NOT NULL REFERENCES purchase_returns(return_no) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity DOUBLE PRECISION NOT NULL,
  unit_price DOUBLE PRECISION NOT NULL,
  unit_used VARCHAR(50) NOT NULL,
  subtotal DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 26. Audit Logs (Legacy system tracker)
CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  operator VARCHAR(100) NOT NULL,
  action_type VARCHAR(150) NOT NULL,
  details TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 27. Print Logs
CREATE TABLE IF NOT EXISTS print_logs (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  document_type VARCHAR(100) NOT NULL,
  document_number VARCHAR(100) NOT NULL,
  operator VARCHAR(100) NOT NULL,
  action_type VARCHAR(100) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 28. Waste Transactions
CREATE TABLE IF NOT EXISTS waste_transactions (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  batch_no VARCHAR(100),
  quantity DOUBLE PRECISION NOT NULL,
  unit VARCHAR(50) NOT NULL,
  reason TEXT NOT NULL,
  transaction_date TIMESTAMP NOT NULL,
  notes TEXT,
  approved_by VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 29. Draft Invoices
CREATE TABLE IF NOT EXISTS draft_invoices (
  invoice_no VARCHAR(100) PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  invoice_date TIMESTAMP NOT NULL,
  customer_id INTEGER REFERENCES customers(id),
  supplier_id INTEGER REFERENCES suppliers(id),
  payment_type VARCHAR(50) NOT NULL,
  currency VARCHAR(10) NOT NULL,
  exchange_rate DOUBLE PRECISION DEFAULT 1.0,
  subtotal DOUBLE PRECISION DEFAULT 0,
  discount DOUBLE PRECISION DEFAULT 0,
  tax DOUBLE PRECISION DEFAULT 0,
  grand_total DOUBLE PRECISION DEFAULT 0,
  paid_amount DOUBLE PRECISION DEFAULT 0,
  remaining_amount DOUBLE PRECISION DEFAULT 0,
  notes TEXT,
  invoice_type VARCHAR(50) NOT NULL,
  created_by VARCHAR(100),
  status VARCHAR(50) DEFAULT 'Draft',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  updated_by VARCHAR(100)
);

-- 30. Draft Invoice Items
CREATE TABLE IF NOT EXISTS draft_invoice_items (
  id SERIAL PRIMARY KEY,
  invoice_no VARCHAR(100) NOT NULL REFERENCES draft_invoices(invoice_no) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity DOUBLE PRECISION NOT NULL,
  unit_price DOUBLE PRECISION NOT NULL,
  unit_used VARCHAR(50) NOT NULL,
  subtotal DOUBLE PRECISION NOT NULL,
  cost_price DOUBLE PRECISION DEFAULT 0,
  profit DOUBLE PRECISION DEFAULT 0,
  batch_no VARCHAR(100),
  expiry_date VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 31. Expense Categories
CREATE TABLE IF NOT EXISTS expense_categories (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  name_ar VARCHAR(150) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 32. Recurring Expenses
CREATE TABLE IF NOT EXISTS recurring_expenses (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  category_id INTEGER NOT NULL REFERENCES expense_categories(id),
  account_code VARCHAR(100) NOT NULL REFERENCES accounts(account_code),
  amount DOUBLE PRECISION NOT NULL,
  frequency VARCHAR(100) NOT NULL,
  last_posted VARCHAR(100),
  status VARCHAR(50) DEFAULT 'Active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 33. Employees
CREATE TABLE IF NOT EXISTS employees (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  code VARCHAR(100) UNIQUE NOT NULL,
  name_ar VARCHAR(255) NOT NULL,
  name_en VARCHAR(255) NOT NULL,
  national_id VARCHAR(100),
  phone VARCHAR(50),
  address TEXT,
  position VARCHAR(150),
  department VARCHAR(150),
  hire_date VARCHAR(100),
  salary_type VARCHAR(100) NOT NULL,
  basic_salary DOUBLE PRECISION DEFAULT 0,
  allowances DOUBLE PRECISION DEFAULT 0,
  deductions DOUBLE PRECISION DEFAULT 0,
  weekly_salary DOUBLE PRECISION DEFAULT 0,
  current_balance DOUBLE PRECISION DEFAULT 0,
  status VARCHAR(50) DEFAULT 'Active',
  photo_path TEXT,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 34. Employee Advances
CREATE TABLE IF NOT EXISTS employee_advances (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  employee_id INTEGER NOT NULL REFERENCES employees(id),
  advance_date VARCHAR(100) NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  settled_amount DOUBLE PRECISION DEFAULT 0,
  status VARCHAR(50) DEFAULT 'Pending',
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 35. Payroll Runs
CREATE TABLE IF NOT EXISTS payroll_runs (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  period_name VARCHAR(150) NOT NULL,
  run_date VARCHAR(100) NOT NULL,
  total_basic DOUBLE PRECISION DEFAULT 0,
  total_allowances DOUBLE PRECISION DEFAULT 0,
  total_deductions DOUBLE PRECISION DEFAULT 0,
  total_net DOUBLE PRECISION DEFAULT 0,
  status VARCHAR(50) DEFAULT 'Draft',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 36. Payroll Items
CREATE TABLE IF NOT EXISTS payroll_items (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  payroll_run_id INTEGER NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
  employee_id INTEGER NOT NULL REFERENCES employees(id),
  basic_salary DOUBLE PRECISION NOT NULL,
  allowances DOUBLE PRECISION DEFAULT 0,
  overtime DOUBLE PRECISION DEFAULT 0,
  bonuses DOUBLE PRECISION DEFAULT 0,
  advances_deducted DOUBLE PRECISION DEFAULT 0,
  other_deductions DOUBLE PRECISION DEFAULT 0,
  net_salary DOUBLE PRECISION NOT NULL,
  payment_method VARCHAR(100),
  paid_from_account VARCHAR(100) REFERENCES accounts(account_code),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 37. Fixed Assets
CREATE TABLE IF NOT EXISTS fixed_assets (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  code VARCHAR(100) UNIQUE NOT NULL,
  name_ar VARCHAR(255) NOT NULL,
  name_en VARCHAR(255) NOT NULL,
  category VARCHAR(150),
  purchase_date VARCHAR(100) NOT NULL,
  purchase_cost DOUBLE PRECISION NOT NULL,
  currency VARCHAR(10) DEFAULT 'ILS',
  useful_life_months INTEGER NOT NULL,
  depreciation_method VARCHAR(100) NOT NULL,
  depreciation_rate DOUBLE PRECISION DEFAULT 0,
  accumulated_depreciation DOUBLE PRECISION DEFAULT 0,
  net_book_value DOUBLE PRECISION NOT NULL,
  asset_account VARCHAR(100) NOT NULL REFERENCES accounts(account_code),
  accum_deprec_account VARCHAR(100) NOT NULL REFERENCES accounts(account_code),
  deprec_expense_account VARCHAR(100) NOT NULL REFERENCES accounts(account_code),
  status VARCHAR(50) DEFAULT 'Active',
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 38. Asset Depreciation Schedule
CREATE TABLE IF NOT EXISTS asset_depreciation_schedule (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  asset_id INTEGER NOT NULL REFERENCES fixed_assets(id) ON DELETE CASCADE,
  period_name VARCHAR(150) NOT NULL,
  depreciation_amount DOUBLE PRECISION NOT NULL,
  status VARCHAR(50) DEFAULT 'Planned',
  posted_date VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 39. Asset Transactions
CREATE TABLE IF NOT EXISTS asset_transactions (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  asset_id INTEGER NOT NULL REFERENCES fixed_assets(id) ON DELETE CASCADE,
  transaction_type VARCHAR(100) NOT NULL,
  transaction_date VARCHAR(100) NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  journal_id VARCHAR(100) REFERENCES journal_entries(journal_id),
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 40. Deleted Records (Recycle Bin)
CREATE TABLE IF NOT EXISTS deleted_records (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  record_type VARCHAR(100) NOT NULL,
  source_table VARCHAR(150) NOT NULL,
  source_id VARCHAR(100) NOT NULL,
  record_number VARCHAR(100) NOT NULL,
  description TEXT,
  deleted_by VARCHAR(100) NOT NULL,
  deleted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  delete_reason TEXT,
  restore_deadline TIMESTAMP NOT NULL,
  original_module VARCHAR(150) NOT NULL,
  json_snapshot TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 41. Backups Log
CREATE TABLE IF NOT EXISTS backups (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  backup_name VARCHAR(255) NOT NULL,
  backup_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  file_path TEXT NOT NULL,
  file_size BIGINT DEFAULT 0,
  status VARCHAR(100) NOT NULL,
  created_by VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  restored_at TIMESTAMP,
  restored_by VARCHAR(100),
  notes TEXT,
  updated_by VARCHAR(100)
);

-- 42. Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(100) PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  type VARCHAR(100) NOT NULL,
  title_ar VARCHAR(255) NOT NULL,
  title_en VARCHAR(255) NOT NULL,
  message_ar TEXT NOT NULL,
  message_en TEXT NOT NULL,
  target_module VARCHAR(150) NOT NULL,
  target_id VARCHAR(100),
  target_url TEXT,
  severity VARCHAR(50) DEFAULT 'Info',
  is_read INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 43. Employee Attendance
CREATE TABLE IF NOT EXISTS employee_attendance (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  employee_id INTEGER NOT NULL REFERENCES employees(id),
  date VARCHAR(100) NOT NULL,
  check_in VARCHAR(100),
  check_out VARCHAR(100),
  hours_worked DOUBLE PRECISION DEFAULT 0,
  status VARCHAR(100) DEFAULT 'Present',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  notes TEXT,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 44. Salary Payments
CREATE TABLE IF NOT EXISTS salary_payments (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  employee_id INTEGER NOT NULL REFERENCES employees(id),
  payment_date VARCHAR(100) NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  payment_method VARCHAR(100) NOT NULL,
  paid_from_account VARCHAR(100) REFERENCES accounts(account_code),
  notes TEXT,
  created_by VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  updated_by VARCHAR(100)
);

-- 45. BOM Formulas
CREATE TABLE IF NOT EXISTS bom_formulas (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  finished_product_id INTEGER NOT NULL REFERENCES products(id),
  production_quantity DOUBLE PRECISION DEFAULT 1.0,
  name_ar VARCHAR(255) NOT NULL,
  name_en VARCHAR(255) NOT NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 46. BOM Items
CREATE TABLE IF NOT EXISTS bom_items (
  id SERIAL PRIMARY KEY,
  bom_formula_id INTEGER NOT NULL REFERENCES bom_formulas(id) ON DELETE CASCADE,
  raw_product_id INTEGER NOT NULL REFERENCES products(id),
  quantity DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 47. Manufacturing Operations
CREATE TABLE IF NOT EXISTS manufacturing_operations (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  bom_formula_id INTEGER NOT NULL REFERENCES bom_formulas(id),
  finished_product_id INTEGER NOT NULL REFERENCES products(id),
  quantity_produced DOUBLE PRECISION NOT NULL,
  operation_date VARCHAR(100) NOT NULL,
  notes TEXT,
  created_by VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  updated_by VARCHAR(100)
);

-- 48. Restaurant Orders
CREATE TABLE IF NOT EXISTS restaurant_orders (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  table_number INTEGER NOT NULL,
  waiter_name VARCHAR(255) NOT NULL,
  status VARCHAR(100) DEFAULT 'Occupied',
  subtotal DOUBLE PRECISION DEFAULT 0,
  discount DOUBLE PRECISION DEFAULT 0,
  tax DOUBLE PRECISION DEFAULT 0,
  grand_total DOUBLE PRECISION DEFAULT 0,
  payment_method VARCHAR(100),
  receipt_image_path TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 49. Restaurant Order Items
CREATE TABLE IF NOT EXISTS restaurant_order_items (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES restaurant_orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity DOUBLE PRECISION NOT NULL,
  unit_price DOUBLE PRECISION NOT NULL,
  unit_used VARCHAR(50) NOT NULL,
  subtotal DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP DEFAULT NULL,
  created_by VARCHAR(100),
  updated_by VARCHAR(100)
);

-- 50. Central Audit Trail Logs
CREATE TABLE IF NOT EXISTS audit_trail_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id INTEGER NOT NULL REFERENCES companies(id),
  operator VARCHAR(100) NOT NULL,
  action_type VARCHAR(150) NOT NULL,
  old_values JSONB,
  new_values JSONB,
  ip_address VARCHAR(50),
  device_info TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indices for performance (1 million+ records ready)
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_products_code ON products(code) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_sales_invoices_company_date ON sales_invoices(company_id, invoice_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_purchase_invoices_company_date ON purchase_invoices(company_id, invoice_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_inventory_movements_product ON inventory_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_jel_account_code ON journal_entry_lines(account_code) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_audit_trail_company_date ON audit_trail_logs(company_id, created_at);
CREATE INDEX IF NOT EXISTS idx_cashbox_transactions_party ON cashbox_transactions(party_type, party_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_restaurant_orders_table ON restaurant_orders(table_number) WHERE deleted_at IS NULL;
