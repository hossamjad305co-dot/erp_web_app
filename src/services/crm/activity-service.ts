// src/services/crm/activity-service.ts
import { Pool, PoolClient } from 'pg';

export interface CRMActivity {
  id?: string;
  tenant_id: string;
  activity_type: 'Call' | 'Meeting' | 'Email' | 'Note' | 'Task' | 'Other';
  subject: string;
  description?: string;
  lead_id?: string;
  opportunity_id?: string;
  customer_id?: number;
  user_id: number;
}

export class ActivityService {
  constructor(private pool: Pool) {}

  async createActivity(act: CRMActivity, client?: PoolClient): Promise<CRMActivity> {
    const executor = client || this.pool;
    const query = `
      INSERT INTO crm_activities (
        tenant_id, activity_type, subject, description, lead_id, opportunity_id, customer_id, user_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `;
    const params = [
      act.tenant_id, act.activity_type, act.subject, act.description || null,
      act.lead_id || null, act.opportunity_id || null, act.customer_id || null, act.user_id
    ];
    const res = await executor.query(query, params);
    return res.rows[0];
  }
}
