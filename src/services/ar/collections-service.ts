// src/services/ar/collections-service.ts
// Collection Workspace, Collector Assignment & Promise-to-Pay Workflow Service

import { dbService } from '../db/index';

export interface AuthContext {
  tenantId: string;
  companyId: number;
  userId?: string | number;
  username?: string;
}

export class CollectionWorkspaceService {
  /**
   * Retrieves collection queue items sorted by priority and risk score.
   */
  static async getCollectionQueue(ctx: AuthContext, filters: { collectorId?: number; status?: string }) {
    const tenantId = ctx.tenantId;

    let sql = `
      SELECT 
        cr.*,
        c.code as customer_code,
        c.name as customer_name,
        c.phone as customer_phone,
        c.current_balance as current_balance,
        u.username as collector_username
      FROM collection_records cr
      JOIN customers c ON cr.customer_id = c.id
      LEFT JOIN users u ON cr.assigned_collector_id = u.id
      WHERE cr.tenant_id = $1
    `;
    const params: any[] = [tenantId];

    if (filters.collectorId) {
      params.push(filters.collectorId);
      sql += ` AND cr.assigned_collector_id = $${params.length}`;
    }
    if (filters.status) {
      params.push(filters.status);
      sql += ` AND cr.recovery_status = $${params.length}`;
    }

    sql += ' ORDER BY cr.priority DESC, c.current_balance DESC';

    const rows = await dbService.query<any>(sql, params);
    return rows;
  }

  /**
   * Assigns a collector to a customer collection record.
   */
  static async assignCollector(ctx: AuthContext, customerId: number, collectorId: number) {
    const tenantId = ctx.tenantId;
    const res = await dbService.query<any>(
      `UPDATE collection_records 
       SET assigned_collector_id = $1, updated_at = CURRENT_TIMESTAMP 
       WHERE tenant_id = $2 AND customer_id = $3
       RETURNING *`,
      [collectorId, tenantId, customerId]
    );
    return res[0] || null;
  }

  /**
   * Records a Promise to Pay for a customer.
   */
  static async recordPromiseToPay(ctx: AuthContext, params: {
    customerId: number;
    invoiceId?: number;
    promisedAmount: number;
    promisedDate: string;
    notes?: string;
  }) {
    const tenantId = ctx.tenantId;
    const companyId = ctx.companyId || 1;

    const res = await dbService.query<any>(
      `INSERT INTO promises_to_pay (
        tenant_id, company_id, customer_id, invoice_id, promised_amount,
        promised_date, status, notes, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7, $8)
      RETURNING *`,
      [
        tenantId,
        companyId,
        params.customerId,
        params.invoiceId || null,
        params.promisedAmount,
        params.promisedDate,
        params.notes || null,
        ctx.username || 'system'
      ]
    );

    // Update next follow-up date on collection_records
    await dbService.execute(
      `UPDATE collection_records 
       SET next_follow_up_date = $1, updated_at = CURRENT_TIMESTAMP 
       WHERE tenant_id = $2 AND customer_id = $3`,
      [params.promisedDate, tenantId, params.customerId]
    );

    return res[0];
  }

  /**
   * Adds a collection note / log.
   */
  static async addCollectionNote(ctx: AuthContext, params: {
    customerId: number;
    noteType: 'call' | 'email' | 'meeting' | 'letter' | 'legal';
    summary: string;
    details?: string;
    nextFollowUpDate?: string;
  }) {
    const tenantId = ctx.tenantId;
    const companyId = ctx.companyId || 1;

    const res = await dbService.query<any>(
      `INSERT INTO collection_notes (
        tenant_id, company_id, customer_id, note_type, summary, details,
        next_follow_up_date, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        tenantId,
        companyId,
        params.customerId,
        params.noteType,
        params.summary,
        params.details || null,
        params.nextFollowUpDate || null,
        ctx.username || 'system'
      ]
    );

    if (params.nextFollowUpDate) {
      await dbService.execute(
        `UPDATE collection_records 
         SET next_follow_up_date = $1, updated_at = CURRENT_TIMESTAMP 
         WHERE tenant_id = $2 AND customer_id = $3`,
        [params.nextFollowUpDate, tenantId, params.customerId]
      );
    }

    return res[0];
  }

  /**
   * Customer 360 overview for collections.
   */
  static async getCustomer360(ctx: AuthContext, customerId: number) {
    const tenantId = ctx.tenantId;

    const customerRes = await dbService.query<any>(
      'SELECT * FROM customers WHERE tenant_id = $1 AND id = $2',
      [tenantId, customerId]
    );
    const invoicesRes = await dbService.query<any>(
      'SELECT * FROM sales_invoices WHERE tenant_id = $1 AND customer_id = $2 ORDER BY invoice_date DESC LIMIT 10',
      [tenantId, customerId]
    );
    const receiptsRes = await dbService.query<any>(
      'SELECT * FROM customer_receipts WHERE tenant_id = $1 AND customer_id = $2 ORDER BY receipt_date DESC LIMIT 10',
      [tenantId, customerId]
    );
    const promisesRes = await dbService.query<any>(
      'SELECT * FROM promises_to_pay WHERE tenant_id = $1 AND customer_id = $2 ORDER BY promised_date DESC LIMIT 10',
      [tenantId, customerId]
    );

    return {
      customer: customerRes[0] || null,
      invoices: invoicesRes,
      receipts: receiptsRes,
      promises: promisesRes
    };
  }
}
