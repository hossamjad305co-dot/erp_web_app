// src/services/crm/contact-service.ts
import { Pool, PoolClient } from 'pg';

export interface CRMContact {
  id?: string;
  tenant_id: string;
  legal_company_id?: number;
  customer_id?: number;
  lead_id?: string;
  first_name: string;
  last_name?: string;
  email?: string;
  phone?: string;
  mobile?: string;
  role_title?: string;
  is_primary?: boolean;
  is_billing_contact?: boolean;
  is_shipping_contact?: boolean;
  status?: 'Active' | 'Archived';
  twenty_contact_id?: string;
}

export class ContactService {
  constructor(private pool: Pool) {}

  async createContact(contact: CRMContact, client?: PoolClient): Promise<CRMContact> {
    const executor = client || this.pool;

    if (contact.email) {
      const dup = await executor.query(
        'SELECT id FROM crm_contacts WHERE tenant_id = $1 AND email = $2',
        [contact.tenant_id, contact.email]
      );
      if (dup.rows.length > 0) {
        throw new Error(`Contact with email ${contact.email} already exists`);
      }
    }

    const query = `
      INSERT INTO crm_contacts (
        tenant_id, legal_company_id, customer_id, lead_id, first_name, last_name,
        email, phone, mobile, role_title, is_primary, is_billing_contact, is_shipping_contact,
        status, twenty_contact_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      RETURNING *
    `;
    const params = [
      contact.tenant_id, contact.legal_company_id || null, contact.customer_id || null,
      contact.lead_id || null, contact.first_name, contact.last_name || null,
      contact.email || null, contact.phone || null, contact.mobile || null,
      contact.role_title || 'Contact Person', contact.is_primary || false,
      contact.is_billing_contact || false, contact.is_shipping_contact || false,
      contact.status || 'Active', contact.twenty_contact_id || null
    ];
    const res = await executor.query(query, params);
    return res.rows[0];
  }

  async getContactsByCustomer(customerId: number, tenantId: string): Promise<CRMContact[]> {
    const res = await this.pool.query(
      'SELECT * FROM crm_contacts WHERE customer_id = $1 AND tenant_id = $2 AND status = \'Active\' ORDER BY is_primary DESC, first_name ASC',
      [customerId, tenantId]
    );
    return res.rows;
  }
}
