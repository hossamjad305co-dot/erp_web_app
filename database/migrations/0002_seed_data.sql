-- 0002_seed_data.sql
-- Seed default data for Al-Barakah ERP on PostgreSQL

-- 1. Seed Company
INSERT INTO companies (id, name_ar, name_en, tax_number, phone, address) 
VALUES (1, 'شركة الرزاق الاستثمارية', 'Al-Razzaq Investment Company', '999-888-777', '+972-59-1234567', 'Gaza, Palestine')
ON CONFLICT (id) DO NOTHING;

-- Adjust company sequence just in case
SELECT setval(pg_get_serial_sequence('companies', 'id'), coalesce(max(id), 1)) FROM companies;

-- 2. Seed Roles
INSERT INTO roles (role, description) VALUES
('Administrator', 'Primary System Admin Access / مدير النظام'),
('Accountant', 'Default Accountant Access / محاسب'),
('Data Entry', 'Default Operations & Data Entry / مدخل بيانات'),
('Sales', 'Default Salesperson Access / مبيعات'),
('Warehouse', 'Default Warehouse Keeper Access / أمين مخزن'),
('Cashier', 'Default Cashbox Keeper Access / أمين صندوق'),
('Owner', 'Executive Dashboard & View Access / مالك الشركة'),
('Waiter', 'Default Waiter / Host Access / نادل/مضيف'),
('Kitchen', 'Default Kitchen Screen Access / طباخ/مطبخ'),
('Viewer', 'Default Read-Only Viewer / مستعرض')
ON CONFLICT (role) DO NOTHING;

-- 3. Seed Permissions Matrix
-- Format: role, module_name, view, add, edit, delete, print, export, approve, pay, apply_discount, toggle_tax
INSERT INTO permissions (role, module_name, can_view, can_add, can_edit, can_delete, can_print, can_export, can_approve, can_pay, can_apply_discount, can_toggle_tax) VALUES
-- Admin has '*' access
('Administrator', '*', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes'),

-- Accountant permissions
('Accountant', 'Chart_of_Accounts', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'Yes', 'Yes', 'No', 'No'),
('Accountant', 'Journal_Entries', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'Yes', 'Yes', 'No', 'No'),
('Accountant', 'Reports', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'No', 'No'),
('Accountant', 'Cashbox', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'Yes', 'Yes', 'No', 'No'),
('Accountant', 'Expenses', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'Yes', 'Yes', 'No', 'No'),
('Accountant', 'Customers', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'Yes', 'Yes', 'No', 'No'),
('Accountant', 'Suppliers', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'Yes', 'Yes', 'No', 'No'),
('Accountant', 'Payroll', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'Yes', 'Yes', 'No', 'No'),

-- Sales permissions
('Sales', 'Sales_Invoices', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'No', 'No', 'No', 'No'),
('Sales', 'Customers', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'No', 'No', 'No', 'No'),
('Sales', 'Cashbox', 'Yes', 'Yes', 'No', 'No', 'Yes', 'Yes', 'No', 'No', 'No', 'No'),

-- Warehouse permissions
('Warehouse', 'Products', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'No', 'No', 'No', 'No'),
('Warehouse', 'Purchase_Invoices', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'No', 'No', 'No', 'No'),
('Warehouse', 'Inventory', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'No', 'No', 'No', 'No'),

-- Cashier permissions
('Cashier', 'POS_Cashier', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'Yes'),
('Cashier', 'Cashbox', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'No', 'Yes', 'No', 'No'),
('Cashier', 'Expenses', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'No', 'Yes', 'No', 'No'),

-- Waiter permissions
('Waiter', 'Restaurant_Tables', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'No', 'No', 'No', 'No', 'No'),
('Waiter', 'Table_Pay', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'No', 'No', 'Yes', 'No', 'No'),
('Waiter', 'Table_Receipt', 'Yes', 'Yes', 'Yes', 'No', 'Yes', 'No', 'No', 'Yes', 'No', 'No'),

-- Kitchen permissions
('Kitchen', 'Kitchen', 'Yes', 'No', 'Yes', 'No', 'No', 'No', 'Yes', 'No', 'No', 'No'),

-- Owner & Viewer
('Owner', '*', 'Yes', 'No', 'No', 'No', 'Yes', 'Yes', 'No', 'No', 'No', 'No'),
('Viewer', '*', 'Yes', 'No', 'No', 'No', 'Yes', 'No', 'No', 'No', 'No', 'No')
ON CONFLICT DO NOTHING;

-- 4. Seed Currencies (ILS Base, USD Secondary)
INSERT INTO currencies (currency_code, company_id, name_ar, name_en, symbol, exchange_rate, is_base, status) VALUES
('ILS', 1, 'شيكل إسرائيلي', 'Israeli New Shekel', '₪', 1.0, 1, 'Active'),
('USD', 1, 'دولار أمريكي', 'US Dollar', '$', 3.7, 0, 'Active')
ON CONFLICT (currency_code) DO NOTHING;

-- 5. Seed Users (Default admin user, password is 'admin123')
INSERT INTO users (id, company_id, username, password_hash, fullname, role, status) VALUES
(1, 1, 'admin', '$2b$10$rCW3SuH1hP4zfigcFp/pNOO9KUE/l2RKKd5Up1wolFaVj3t1r.8Oy', 'مدير النظام / System Admin', 'Administrator', 'Active')
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('users', 'id'), coalesce(max(id), 1)) FROM users;

-- 6. Seed Default Chart of Accounts
INSERT INTO accounts (account_code, company_id, name_ar, name_en, parent_code, account_type, nature, currency, opening_balance, current_balance, status, notes) VALUES
('1000', 1, 'الأصول', 'Assets', NULL, 'Asset', 'Debit', 'ILS', 0, 0, 'Active', 'Control Account / حساب رئيسي'),
('1001', 1, 'الصندوق', 'Cashbox', '1000', 'Asset', 'Debit', 'ILS', 50000, 50000, 'Active', 'Cash Account / حساب النقدية بالصندوق'),
('1002', 1, 'البنك', 'Bank', '1000', 'Asset', 'Debit', 'ILS', 250000, 250000, 'Active', 'Bank Account / حساب البنك الرئيسي'),
('1200', 1, 'ذمم العملاء', 'Customer Receivables', '1000', 'Asset', 'Debit', 'ILS', 0, 0, 'Active', 'A/R Ledger Account / ذمم العملاء المدينين'),
('1201', 1, 'سلف الموظفين', 'Employee Advances', '1000', 'Asset', 'Debit', 'ILS', 0, 0, 'Active', 'Staff salary advances receivable'),
('1300', 1, 'المخزون', 'Inventory', '1000', 'Asset', 'Debit', 'ILS', 0, 0, 'Active', 'Inventory Valuation / حساب بضاعة المخازن'),
('1100', 1, 'أصول ثابتة', 'Fixed Assets', '1000', 'Asset', 'Debit', 'ILS', 0, 0, 'Active', 'Fixed assets capital assets account'),
('1101', 1, 'مجمع استهلاك متراكم', 'Accumulated Depreciation', '1000', 'Asset', 'Credit', 'ILS', 0, 0, 'Active', 'Contra-asset accumulated depreciation'),

('2000', 1, 'الالتزامات', 'Liabilities', NULL, 'Liability', 'Credit', 'ILS', 0, 0, 'Active', 'Control Account / حساب رئيسي'),
('2100', 1, 'ذمم الموردين', 'Supplier Payables', '2000', 'Liability', 'Credit', 'ILS', 0, 0, 'Active', 'A/P Ledger Account / ذمم الموردين الدائنين'),
('2101', 1, 'رواتب مستحقة الدفع', 'Employee Payables', '2000', 'Liability', 'Credit', 'ILS', 0, 0, 'Active', 'Employee net payables accrued liability'),
('2200', 1, 'أمانات ضريبة القيمة المضافة', 'VAT Tax Liability', '2000', 'Liability', 'Credit', 'ILS', 0, 0, 'Active', 'VAT Tax Liability accrued account'),

('3000', 1, 'حقوق الملكية', 'Equity', NULL, 'Equity', 'Credit', 'ILS', 300000, 300000, 'Active', 'Control Account / حساب رئيسي'),
('3001', 1, 'رأس المال', 'Capital', '3000', 'Equity', 'Credit', 'ILS', 300000, 300000, 'Active', 'Company Capital / رأس مال الشركة'),
('3002', 1, 'مسحوبات المالك', 'Owner Withdrawals', '3000', 'Equity', 'Debit', 'ILS', 0, 0, 'Active', 'Owner personal drawings'),

('4000', 1, 'الإيرادات', 'Revenue', NULL, 'Revenue', 'Credit', 'ILS', 0, 0, 'Active', 'Control Account / حساب رئيسي'),
('4001', 1, 'إيرادات المبيعات', 'Sales Revenue', '4000', 'Revenue', 'Credit', 'ILS', 0, 0, 'Active', 'Operating Revenue / مبيعات البضائع'),
('4002', 1, 'مردودات المبيعات', 'Sales Returns', '4000', 'Revenue', 'Debit', 'ILS', 0, 0, 'Active', 'Sales returns'),
('4003', 1, 'أرباح بيع أصول ثابتة', 'Gain on Fixed Asset Disposal', '4000', 'Revenue', 'Credit', 'ILS', 0, 0, 'Active', 'Gain on asset disposal'),

('5000', 1, 'المشتريات وتكلفة البضاعة', 'Purchases & Cost of Sales', NULL, 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Control Account / حساب رئيسي'),
('5001', 1, 'المشتريات', 'Purchases', '5000', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Inventory purchases / تكلفة المشتريات'),
('5002', 1, 'مردودات المشتريات', 'Purchase Returns', '5000', 'Expense', 'Credit', 'ILS', 0, 0, 'Active', 'Purchase returns / مرتجعات المشتريات'),
('5003', 1, 'تكلفة البضاعة المباعة', 'Cost of Goods Sold', '5000', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'COGS ledger account / تكلفة المبيعات'),

('5100', 1, 'المصاريف التشغيلية', 'Operating Expenses', NULL, 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Control Account / حساب رئيسي'),
('5101', 1, 'مصروف الإيجار', 'Rent Expense', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Office/Warehouse rent'),
('5102', 1, 'الرواتب', 'Salaries', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Staff Salaries / مصاريف الرواتب والأجور'),
('5103', 1, 'الكهرباء والمياه', 'Electricity & Water', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Utilities expense'),
('5104', 1, 'النقل والشحن', 'Transportation', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Freight charges / شحن البضائع والنقل'),
('5105', 1, 'الصيانة', 'Maintenance', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Equipment maintenance'),
('5106', 1, 'الإنترنت والاتصالات', 'Internet & Communications', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Comms expenses'),
('5107', 1, 'التغليف', 'Packaging', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Packing materials'),
('5108', 1, 'مصاريف متنوعة', 'Miscellaneous Expenses', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'General other expenses'),
('5109', 1, 'مصروف استهلاك أصول ثابتة', 'Depreciation Expense', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Depreciation expense'),
('5110', 1, 'خسائر وتلف المخزون', 'Inventory Loss Expense', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Inventory loss/waste expense'),
('5111', 1, 'خسائر بيع أصول ثابتة', 'Loss on Fixed Asset Disposal', '5100', 'Expense', 'Debit', 'ILS', 0, 0, 'Active', 'Loss on asset disposal')
ON CONFLICT (account_code) DO NOTHING;

-- 7. Seed Default Settings
INSERT INTO settings (name, company_id, value, description) VALUES
('Store Name', 1, 'مستودع البركة للمواد الغذائية بالجملة / Al-Barakah Foods', 'Name of the store displayed in invoices'),
('Tax Rate', 1, '0.16', 'Default VAT tax rate'),
('Auto-Backup on Close', 1, 'Yes', 'Automatically backup database on session close'),
('Prefix Sales Invoice', 1, 'INV-', 'Prefix for sales invoices'),
('Prefix Purchase Invoice', 1, 'PINV-', 'Prefix for purchase invoices'),
('Prefix Receipt Voucher', 1, 'REC-', 'Prefix for receipt vouchers'),
('Prefix Payment Voucher', 1, 'PAY-', 'Prefix for payment vouchers'),
('Prefix Journal Voucher', 1, 'JV-', 'Prefix for journal vouchers'),
('Prefix Expense', 1, 'EXP-', 'Prefix for expenses'),
('Tax Default Behavior', 1, 'Enable', 'Default status for tax toggle (Enable/Disable)'),
('Table Count', 1, '10', 'Number of saloon tables in restaurant'),
('Receipt Upload Required', 1, 'Yes', 'Is bank transfer receipt upload required')
ON CONFLICT (name) DO NOTHING;

-- 8. Seed Default Partners (Customer & Supplier)
INSERT INTO suppliers (id, company_id, code, name, phone, address, tax_number, payment_terms, opening_balance, current_balance, notes) VALUES
(1, 1, 'S1001', 'مورّد الأغذية العالمي / Al-Watan Foods Co.', '059-888-222', 'Hebron, Palestine', '562134', 'Net 30', 0, 0, 'Default seeded supplier')
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('suppliers', 'id'), coalesce(max(id), 1)) FROM suppliers;

INSERT INTO customers (id, company_id, code, name, phone, address, tax_number, sales_rep, credit_limit, payment_terms, opening_balance, current_balance, notes) VALUES
(1, 1, 'C1001', 'زبون نقدي عام / Walking Cash Client', '0000000000', 'Nablus, Palestine', '000000', 'Hossam', 100000, 'COD', 0, 0, 'Default general cash walk-in customer')
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('customers', 'id'), coalesce(max(id), 1)) FROM customers;

-- 9. Seed Default Products
INSERT INTO products (id, company_id, code, barcode, name_ar, name_en, category, brand, base_unit, purchase_unit, sales_unit, conversion_factor, purchase_price, retail_price, wholesale_price, current_stock, min_stock_level, track_expiry, purchase_carton_price, sale_carton_price, default_purchase_unit, default_sale_unit, notes) VALUES
(1, 1, 'P1001', '6221001234567', 'حليب كامل الدسم 1 لتر', 'Whole Milk 1L', 'ألبان / Dairy', 'الجنيدي / Juneidi', 'حبة / Pcs', 'كرتونة / Box', 'حبة / Pcs', 24.0, 2.0, 3.0, 2.5, 2400.0, 120.0, 1, 48.0, 70.0, 'carton', 'piece', 'Whole milk cartons'),
(2, 1, 'P1002', '6221009876543', 'أرز مصري ممتاز 5 كغم', 'Egyptian Rice 5kg', 'بقوليات / Grains', 'الشمس / Al-Shams', 'شوال / Bag', 'شوال / Bag', 'شوال / Bag', 1.0, 22.0, 30.0, 27.0, 50.0, 5.0, 0, 22.0, 30.0, 'piece', 'piece', 'Premium rice bags'),
(3, 1, 'P1003', '6223001122334', 'زيت نباتي سعة 3 لتر', 'Vegetable Oil 3L', 'زيوت / Oils', 'الصافي / Al-Safi', 'حبة / Bottle', 'كرتونة / Box', 'حبة / Bottle', 6.0, 20.0, 28.0, 24.0, 1200.0, 90.0, 0, 120.0, 160.0, 'carton', 'piece', 'Seeded veg oil bottles')
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('products', 'id'), coalesce(max(id), 1)) FROM products;

-- 10. Seed Initial Opening Stock Movements
INSERT INTO inventory_movements (company_id, product_id, movement_type, ref_no, movement_date, quantity, cost_price, sales_price, notes, created_by) VALUES
(1, 1, 'Opening Stock', 'INIT', CURRENT_TIMESTAMP, 2400.0, 2.0, 3.0, 'Initial Opening Seed Stock', 'System'),
(1, 2, 'Opening Stock', 'INIT', CURRENT_TIMESTAMP, 50.0, 22.0, 30.0, 'Initial Opening Seed Stock', 'System'),
(1, 3, 'Opening Stock', 'INIT', CURRENT_TIMESTAMP, 1200.0, 20.0, 28.0, 'Initial Opening Seed Stock', 'System')
ON CONFLICT DO NOTHING;
