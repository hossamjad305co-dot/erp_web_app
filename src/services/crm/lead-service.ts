// src/services/crm/lead-service.ts
import { Pool, PoolClient } from 'pg';

export interface CRMLead {
  id?: string;
  tenant_id: string;
  legal_company_id?: number;
  lead_code: string;
  first_name?: string;
  last_name?: string;
  company_name: string;
  email?: string;
  phone?: string;
  mobile?: string;
  source_id?: number;
  owner_id?: number;
  status: 'New' | 'Contacted' | 'Qualified' | 'Unqualified' | 'Converted';
  unqualified_reason?: string;
  notes?: string;
  custom_fields?: Record<string, any>;
}

export class LeadService {
  constructor(private pool: Pool) {}

  async createLead(lead: CRMLead, client?: PoolClient): Promise<CRMLead> {
    const executor = client || this.pool;
    const query = `
      INSERT INTO crm_leads (
        tenant_id, legal_company_id, lead_code, first_name, last_name,
        company_name, email, phone, mobile, source_id, owner_id, status, notes, custom_fields
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING *
    `;
    const params = [
      lead.tenant_id, lead.legal_company_id || null, lead.lead_code,
      lead.first_name || null, lead.last_name || null, lead.company_name,
      lead.email || null, lead.phone || null, lead.mobile || null,
      lead.source_id || null, lead.owner_id || null, lead.status || 'New',
      lead.notes || null, JSON.stringify(lead.custom_fields || {})
    ];
    const res = await executor.query(query, params);
    return res.rows[0];
  }

  async convertLeadToCustomer(leadId: string, tenantId: string, userId: number, client?: PoolClient): Promise<{ customerId: number; opportunityId?: string }> {
    const db = client || await this.pool.connect();
    const isLocalClient = !client;
    try {
      if (isLocalClient) await db.query('BEGIN');

      const leadRes = await db.query('SELECT * FROM crm_leads WHERE id = $1 AND tenant_id = $2 FOR UPDATE', [leadId, tenantId]);
      if (leadRes.rows.length === 0) {
        throw new Error(`Lead ${leadId} not found`);
      }
      const lead = leadRes.rows[0];

      if (lead.status === 'Converted') {
        return { customerId: lead.converted_customer_id, opportunityId: lead.converted_opportunity_id };
      }

      const lcRes = await db.query('SELECT legacy_company_id FROM legal_companies WHERE id = $1', [lead.legal_company_id]);
      const legacyCompanyId = lcRes.rows.length > 0 ? lcRes.rows[0].legacy_company_id : 1;

      // 1. Create Customer
      const custCode = `CUST-${Date.now().toString().slice(-6)}`;
      const custQuery = `
        INSERT INTO customers (
          tenant_id, legal_company_id, company_id, code, name, phone, notes, payment_terms, credit_limit, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING id
      `;
      const custParams = [
        tenantId, lead.legal_company_id || null, legacyCompanyId, custCode, lead.company_name,
        lead.phone || lead.mobile || null, `Converted from lead ${lead.lead_code}`, 30, 0.0000, userId
      ];
      const custRes = await db.query(custQuery, custParams);
      const customerId = custRes.rows[0].id;

      // 2. Update Lead Status
      await db.query(
        'UPDATE crm_leads SET status = $1, converted_at = CURRENT_TIMESTAMP, converted_customer_id = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
        ['Converted', customerId, leadId]
      );

      if (isLocalClient) await db.query('COMMIT');
      return { customerId };
    } catch (err) {
      if (isLocalClient) await db.query('ROLLBACK');
      throw err;
    } finally {
      if (isLocalClient) (db as PoolClient).release();
    }
  }
}
