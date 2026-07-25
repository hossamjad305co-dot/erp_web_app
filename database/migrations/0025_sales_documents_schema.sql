-- database/migrations/0025_sales_documents_schema.sql
-- Phase 10 Sales Documents Schema: Price Lists, Quotes, Sales Orders, Deposits, Recurring Invoices, and Extensions.

-- 1. Safely Extend customers table
ALTER TABLE customers ADD COLUMN IF NOT EXISTS credit_limit NUMERIC(18,4) DEFAULT 0.0000;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS payment_terms_days INTEGER DEFAULT 30;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS salesperson_id INTEGER REFERENCES users(id);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS source_system VARCHAR(50) DEFAULT 'ALBARAKA';
ALTER TABLE customers ADD COLUMN IF NOT EXISTS external_crm_id VARCHAR(100);

-- 2. Safely Extend products table
ALTER TABLE products ADD COLUMN IF NOT EXISTS item_type VARCHAR(20) DEFAULT 'Product' CHECK (item_type IN ('Product', 'Service'));
ALTER TABLE products ADD COLUMN IF NOT EXISTS barcode VARCHAR(100);
ALTER TABLE products ADD COLUMN IF NOT EXISTS is_sales_eligible BOOLEAN DEFAULT TRUE;
ALTER TABLE products ADD COLUMN IF NOT EXISTS revenue_account_id INTEGER;
ALTER TABLE products ADD COLUMN IF NOT EXISTS cost_account_id INTEGER;

-- 3. Price Lists
CREATE TABLE IF NOT EXISTS price_lists (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  legal_company_id INTEGER REFERENCES legal_companies(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL,
  name_ar VARCHAR(150) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  currency VARCHAR(3) DEFAULT 'ILS' NOT NULL,
  is_default BOOLEAN DEFAULT FALSE NOT NULL,
  is_active BOOLEAN DEFAULT TRUE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_price_lists_code UNIQUE (tenant_id, code)
);

ALTER TABLE price_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_lists FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS price_lists_all ON price_lists;
CREATE POLICY price_lists_all ON price_lists FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

CREATE TABLE IF NOT EXISTS price_list_items (
  id SERIAL PRIMARY KEY,
  price_list_id INTEGER NOT NULL REFERENCES price_lists(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  unit_price NUMERIC(18,4) NOT NULL CHECK (unit_price >= 0),
  min_quantity NUMERIC(18,4) DEFAULT 1.0000 NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_price_list_items UNIQUE (price_list_id, product_id, min_quantity)
);

ALTER TABLE price_list_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_list_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS price_list_items_all ON price_list_items;
CREATE POLICY price_list_items_all ON price_list_items FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

-- 4. Quotes / Estimates
CREATE TABLE IF NOT EXISTS quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id) ON DELETE CASCADE,
  branch_id INTEGER REFERENCES branches(id),
  quote_number VARCHAR(50) NOT NULL,
  quote_date DATE NOT NULL,
  valid_until DATE NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  opportunity_id UUID REFERENCES crm_opportunities(id),
  salesperson_id INTEGER REFERENCES users(id),
  currency VARCHAR(3) DEFAULT 'ILS' NOT NULL,
  exchange_rate NUMERIC(18,6) DEFAULT 1.000000 NOT NULL,
  subtotal NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  discount_amount NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  tax_amount NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  total_amount NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  deposit_required NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  status VARCHAR(50) DEFAULT 'Draft' NOT NULL CHECK (status IN ('Draft', 'Submitted', 'Approved', 'Rejected', 'Expired', 'Accepted', 'Partially Converted', 'Fully Converted', 'Canceled')),
  terms_conditions TEXT,
  notes TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_quotes_number UNIQUE (tenant_id, legal_company_id, quote_number)
);

ALTER TABLE quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE quotes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS quotes_all ON quotes;
CREATE POLICY quotes_all ON quotes FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

CREATE TABLE IF NOT EXISTS quote_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id UUID NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  line_number INTEGER NOT NULL,
  product_id INTEGER REFERENCES products(id),
  description TEXT NOT NULL,
  quantity NUMERIC(18,4) NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(18,4) NOT NULL CHECK (unit_price >= 0),
  discount_percent NUMERIC(5,2) DEFAULT 0.00 NOT NULL,
  discount_amount NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  tax_rate NUMERIC(5,2) DEFAULT 0.00 NOT NULL,
  tax_amount NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  line_total NUMERIC(18,4) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE quote_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE quote_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS quote_items_all ON quote_items;
CREATE POLICY quote_items_all ON quote_items FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

-- 5. Sales Orders
CREATE TABLE IF NOT EXISTS sales_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id) ON DELETE CASCADE,
  branch_id INTEGER REFERENCES branches(id),
  warehouse_id INTEGER REFERENCES warehouses(id),
  order_number VARCHAR(50) NOT NULL,
  order_date DATE NOT NULL,
  expected_delivery_date DATE,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  quote_id UUID REFERENCES quotes(id),
  opportunity_id UUID REFERENCES crm_opportunities(id),
  salesperson_id INTEGER REFERENCES users(id),
  currency VARCHAR(3) DEFAULT 'ILS' NOT NULL,
  exchange_rate NUMERIC(18,6) DEFAULT 1.000000 NOT NULL,
  subtotal NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  discount_amount NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  tax_amount NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  total_amount NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  status VARCHAR(50) DEFAULT 'Draft' NOT NULL CHECK (status IN ('Draft', 'Submitted', 'Approved', 'Partially Fulfilled', 'Fulfilled', 'Partially Invoiced', 'Fully Invoiced', 'Canceled')),
  notes TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_sales_orders_number UNIQUE (tenant_id, legal_company_id, order_number)
);

ALTER TABLE sales_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_orders FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sales_orders_all ON sales_orders;
CREATE POLICY sales_orders_all ON sales_orders FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

CREATE TABLE IF NOT EXISTS sales_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  line_number INTEGER NOT NULL,
  product_id INTEGER REFERENCES products(id),
  description TEXT NOT NULL,
  quantity NUMERIC(18,4) NOT NULL CHECK (quantity > 0),
  invoiced_quantity NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  unit_price NUMERIC(18,4) NOT NULL CHECK (unit_price >= 0),
  discount_percent NUMERIC(5,2) DEFAULT 0.00 NOT NULL,
  discount_amount NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  tax_rate NUMERIC(5,2) DEFAULT 0.00 NOT NULL,
  tax_amount NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  line_total NUMERIC(18,4) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE sales_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_order_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sales_order_items_all ON sales_order_items;
CREATE POLICY sales_order_items_all ON sales_order_items FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

-- Safely extend sales_invoices
ALTER TABLE sales_invoices ADD COLUMN IF NOT EXISTS sales_order_id UUID REFERENCES sales_orders(id);
ALTER TABLE sales_invoices ADD COLUMN IF NOT EXISTS quote_id UUID REFERENCES quotes(id);
ALTER TABLE sales_invoices ADD COLUMN IF NOT EXISTS salesperson_id INTEGER REFERENCES users(id);

-- 6. Customer Deposits
CREATE TABLE IF NOT EXISTS customer_deposits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id) ON DELETE CASCADE,
  branch_id INTEGER REFERENCES branches(id),
  deposit_number VARCHAR(50) NOT NULL,
  deposit_date DATE NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  quote_id UUID REFERENCES quotes(id),
  sales_order_id UUID REFERENCES sales_orders(id),
  amount NUMERIC(18,4) NOT NULL CHECK (amount > 0),
  applied_amount NUMERIC(18,4) DEFAULT 0.0000 NOT NULL,
  currency VARCHAR(3) DEFAULT 'ILS' NOT NULL,
  payment_method VARCHAR(50) DEFAULT 'Bank Transfer',
  reference_number VARCHAR(100),
  journal_entry_id INTEGER REFERENCES journal_entries(entry_id),
  status VARCHAR(50) DEFAULT 'Posted' NOT NULL CHECK (status IN ('Draft', 'Posted', 'Partially Applied', 'Fully Applied', 'Canceled')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_customer_deposits_number UNIQUE (tenant_id, legal_company_id, deposit_number)
);

ALTER TABLE customer_deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_deposits FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS customer_deposits_all ON customer_deposits;
CREATE POLICY customer_deposits_all ON customer_deposits FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

CREATE TABLE IF NOT EXISTS deposit_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  deposit_id UUID NOT NULL REFERENCES customer_deposits(id) ON DELETE CASCADE,
  invoice_id INTEGER NOT NULL,
  applied_amount NUMERIC(18,4) NOT NULL CHECK (applied_amount > 0),
  applied_date DATE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE deposit_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE deposit_applications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deposit_applications_all ON deposit_applications;
CREATE POLICY deposit_applications_all ON deposit_applications FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

-- 7. Recurring Invoice Foundation
CREATE TABLE IF NOT EXISTS recurring_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  profile_name VARCHAR(150) NOT NULL,
  frequency VARCHAR(20) NOT NULL CHECK (frequency IN ('Weekly', 'Monthly', 'Quarterly', 'Annual')),
  start_date DATE NOT NULL,
  end_date DATE,
  next_issue_date DATE NOT NULL,
  template_invoice_data JSONB NOT NULL,
  is_active BOOLEAN DEFAULT TRUE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE recurring_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE recurring_invoices FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS recurring_invoices_all ON recurring_invoices;
CREATE POLICY recurring_invoices_all ON recurring_invoices FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);
