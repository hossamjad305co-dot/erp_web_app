// src/services/crm/opportunity-service.ts
import { Pool, PoolClient } from 'pg';

export interface CRMOpportunity {
  id?: string;
  tenant_id: string;
  legal_company_id?: number;
  opportunity_code: string;
  title: string;
  customer_id?: number;
  lead_id?: string;
  pipeline_id: string;
  stage_id: string;
  expected_amount: number;
  currency?: string;
  probability?: number;
  expected_close_date?: string;
  owner_id?: number;
  status?: 'Open' | 'Won' | 'Lost' | 'Canceled';
}

export class OpportunityService {
  constructor(private pool: Pool) {}

  async createOpportunity(opp: CRMOpportunity, client?: PoolClient): Promise<CRMOpportunity> {
    const executor = client || this.pool;
    const query = `
      INSERT INTO crm_opportunities (
        tenant_id, legal_company_id, opportunity_code, title, customer_id, lead_id,
        pipeline_id, stage_id, expected_amount, currency, probability, expected_close_date, owner_id, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING *
    `;
    const params = [
      opp.tenant_id, opp.legal_company_id || null, opp.opportunity_code, opp.title,
      opp.customer_id || null, opp.lead_id || null, opp.pipeline_id, opp.stage_id,
      opp.expected_amount || 0, opp.currency || 'ILS', opp.probability || 0,
      opp.expected_close_date || null, opp.owner_id || null, opp.status || 'Open'
    ];
    const res = await executor.query(query, params);
    const created = res.rows[0];

    // Log initial stage history
    await executor.query(
      'INSERT INTO crm_stage_history (opportunity_id, tenant_id, to_stage_id, changed_by_user_id, reason) VALUES ($1, $2, $3, $4, $5)',
      [created.id, opp.tenant_id, opp.stage_id, opp.owner_id || null, 'Initial Opportunity Creation']
    );

    return created;
  }

  async changeStage(oppId: string, tenantId: string, toStageId: string, userId: number, reason?: string, client?: PoolClient): Promise<void> {
    const db = client || await this.pool.connect();
    const isLocalClient = !client;
    try {
      if (isLocalClient) await db.query('BEGIN');

      const oppRes = await db.query('SELECT stage_id FROM crm_opportunities WHERE id = $1 AND tenant_id = $2 FOR UPDATE', [oppId, tenantId]);
      if (oppRes.rows.length === 0) throw new Error(`Opportunity ${oppId} not found`);

      const fromStageId = oppRes.rows[0].stage_id;
      if (fromStageId === toStageId) return;

      // Update stage
      await db.query('UPDATE crm_opportunities SET stage_id = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [toStageId, oppId]);

      // Record immutable stage history
      await db.query(
        'INSERT INTO crm_stage_history (opportunity_id, tenant_id, from_stage_id, to_stage_id, changed_by_user_id, reason) VALUES ($1, $2, $3, $4, $5, $6)',
        [oppId, tenantId, fromStageId, toStageId, userId, reason || 'Stage updated']
      );

      if (isLocalClient) await db.query('COMMIT');
    } catch (err) {
      if (isLocalClient) await db.query('ROLLBACK');
      throw err;
    } finally {
      if (isLocalClient) (db as PoolClient).release();
    }
  }
}
