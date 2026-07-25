-- database/migrations/0027_crm_contacts_sales_extension.sql
-- Phase 10 Append-Only Extension: Multi-Contact Support, Contact Roles, and Sales Links.

CREATE TABLE IF NOT EXISTS crm_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  legal_company_id INTEGER REFERENCES legal_companies(id) ON DELETE CASCADE,
  customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE,
  lead_id UUID REFERENCES crm_leads(id) ON DELETE CASCADE,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100),
  email VARCHAR(255),
  phone VARCHAR(50),
  mobile VARCHAR(50),
  role_title VARCHAR(100) DEFAULT 'Contact Person',
  is_primary BOOLEAN DEFAULT FALSE NOT NULL,
  is_billing_contact BOOLEAN DEFAULT FALSE NOT NULL,
  is_shipping_contact BOOLEAN DEFAULT FALSE NOT NULL,
  communication_preferences JSONB DEFAULT '{"email": true, "sms": false, "phone": true}'::jsonb,
  consent_metadata JSONB DEFAULT '{"opt_in": true, "timestamp": null}'::jsonb,
  status VARCHAR(20) DEFAULT 'Active' CHECK (status IN ('Active', 'Archived')),
  source_system VARCHAR(50) DEFAULT 'ALBARAKA',
  twenty_contact_id VARCHAR(100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_crm_contacts_email UNIQUE (tenant_id, email)
);

ALTER TABLE crm_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_contacts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_contacts_select ON crm_contacts;
CREATE POLICY crm_contacts_select ON crm_contacts FOR SELECT USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);
DROP POLICY IF EXISTS crm_contacts_all ON crm_contacts;
CREATE POLICY crm_contacts_all ON crm_contacts FOR ALL USING (
  tenant_id = current_tenant_id() OR COALESCE(current_setting('app.bypass_rls', true), 'false') = 'true'
);

-- Safely extend sales_orders and sales_invoices with contact references
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS billing_contact_id UUID REFERENCES crm_contacts(id);
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS shipping_contact_id UUID REFERENCES crm_contacts(id);
ALTER TABLE sales_invoices ADD COLUMN IF NOT EXISTS billing_contact_id UUID REFERENCES crm_contacts(id);
ALTER TABLE sales_invoices ADD COLUMN IF NOT EXISTS shipping_contact_id UUID REFERENCES crm_contacts(id);
