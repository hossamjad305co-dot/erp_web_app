-- database/migrations/0004_add_performance_indexes.sql

-- 1. Index on journal_entry_lines(journal_id)
CREATE INDEX IF NOT EXISTS idx_jel_journal_id 
ON journal_entry_lines(journal_id);

-- 2. Index on sales_invoice_items(invoice_no)
CREATE INDEX IF NOT EXISTS idx_sales_invoice_items_invoice_no 
ON sales_invoice_items(invoice_no);

-- 3. Index on purchase_invoice_items(invoice_no)
CREATE INDEX IF NOT EXISTS idx_purchase_invoice_items_invoice_no 
ON purchase_invoice_items(invoice_no);

-- 4. Index on inventory_movements(company_id, movement_date)
CREATE INDEX IF NOT EXISTS idx_inventory_movements_company_date 
ON inventory_movements(company_id, movement_date);
