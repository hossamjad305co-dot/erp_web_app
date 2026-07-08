-- database/migrations/0005_multi_warehouse.sql
-- Idempotent schema migration for multi-warehouse and items management system.

-- 1. Create warehouses table
CREATE TABLE IF NOT EXISTS warehouses (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  warehouse_code VARCHAR(100) NOT NULL,
  warehouse_name_ar VARCHAR(255) NOT NULL,
  warehouse_name_en VARCHAR(255) NOT NULL,
  location TEXT,
  manager_name VARCHAR(255),
  phone VARCHAR(50),
  is_default INTEGER DEFAULT 0,
  is_active INTEGER DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create unique index to ensure one warehouse code per company
CREATE UNIQUE INDEX IF NOT EXISTS ux_warehouses_company_code ON warehouses(company_id, warehouse_code);

-- 2. Create product_warehouse_stock table
CREATE TABLE IF NOT EXISTS product_warehouse_stock (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  quantity_on_hand NUMERIC(18,6) DEFAULT 0,
  quantity_reserved NUMERIC(18,6) DEFAULT 0,
  average_cost NUMERIC(18,4) DEFAULT 0,
  inventory_value NUMERIC(18,4) DEFAULT 0,
  last_movement_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create unique index to prevent duplicate stock records per product per warehouse
CREATE UNIQUE INDEX IF NOT EXISTS ux_pws_company_product_warehouse ON product_warehouse_stock(company_id, product_id, warehouse_id);

-- 3. Alter item and movement tables to support warehouse association
ALTER TABLE sales_invoice_items ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id);
ALTER TABLE purchase_invoice_items ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id);
ALTER TABLE sales_return_items ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id);
ALTER TABLE purchase_return_items ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id);
ALTER TABLE waste_transactions ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id);
ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id);

-- Create indexes for performance on foreign keys
CREATE INDEX IF NOT EXISTS idx_sales_invoice_items_wh ON sales_invoice_items(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_purchase_invoice_items_wh ON purchase_invoice_items(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_sales_return_items_wh ON sales_return_items(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_purchase_return_items_wh ON purchase_return_items(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_waste_transactions_wh ON waste_transactions(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_wh ON inventory_movements(warehouse_id);

-- 4. Seed default warehouse for each company if none exists
INSERT INTO warehouses (company_id, warehouse_code, warehouse_name_ar, warehouse_name_en, is_default, is_active)
SELECT id, 'WH-01', 'المستودع الرئيسي', 'Main Warehouse', 1, 1 FROM companies
ON CONFLICT (company_id, warehouse_code) DO NOTHING;

-- 5. Backfill warehouse_id for existing transaction items & movements to default warehouse
-- Backfill sales_invoice_items
UPDATE sales_invoice_items sii
SET warehouse_id = w.id
FROM sales_invoices si
JOIN warehouses w ON w.company_id = si.company_id AND w.is_default = 1
WHERE sii.invoice_no = si.invoice_no AND sii.warehouse_id IS NULL;

-- Backfill purchase_invoice_items
UPDATE purchase_invoice_items pii
SET warehouse_id = w.id
FROM purchase_invoices pi
JOIN warehouses w ON w.company_id = pi.company_id AND w.is_default = 1
WHERE pii.invoice_no = pi.invoice_no AND pii.warehouse_id IS NULL;

-- Backfill sales_return_items
UPDATE sales_return_items sri
SET warehouse_id = w.id
FROM sales_returns sr
JOIN warehouses w ON w.company_id = sr.company_id AND w.is_default = 1
WHERE sri.return_no = sr.return_no AND sri.warehouse_id IS NULL;

-- Backfill purchase_return_items
UPDATE purchase_return_items pri
SET warehouse_id = w.id
FROM purchase_returns pr
JOIN warehouses w ON w.company_id = pr.company_id AND w.is_default = 1
WHERE pri.return_no = pr.return_no AND pri.warehouse_id IS NULL;

-- Backfill waste_transactions
UPDATE waste_transactions wt
SET warehouse_id = w.id
FROM warehouses w
WHERE w.company_id = wt.company_id AND w.is_default = 1 AND wt.warehouse_id IS NULL;

-- Backfill inventory_movements
UPDATE inventory_movements im
SET warehouse_id = w.id
FROM warehouses w
WHERE w.company_id = im.company_id AND w.is_default = 1 AND im.warehouse_id IS NULL;

-- 6. Initialize product_warehouse_stock rows for existing products
INSERT INTO product_warehouse_stock (company_id, product_id, warehouse_id, quantity_on_hand, average_cost, inventory_value, last_movement_at)
SELECT p.company_id, p.id, w.id, p.current_stock, p.purchase_price, (p.current_stock * p.purchase_price), CURRENT_TIMESTAMP
FROM products p
JOIN warehouses w ON w.company_id = p.company_id AND w.is_default = 1
ON CONFLICT (company_id, product_id, warehouse_id) DO NOTHING;
