// src/services/sales/deposit-service.ts
import { Pool, PoolClient } from 'pg';

export interface CustomerDepositInput {
  tenant_id: string;
  legal_company_id: number;
  branch_id?: number;
  deposit_number: string;
  deposit_date: string;
  customer_id: number;
  quote_id?: string;
  sales_order_id?: string;
  amount: number;
  currency?: string;
  payment_method?: string;
  reference_number?: string;
}

export class DepositService {
  constructor(private pool: Pool) {}

  async createDeposit(input: CustomerDepositInput, client?: PoolClient): Promise<any> {
    const executor = client || this.pool;
    const query = `
      INSERT INTO customer_deposits (
        tenant_id, legal_company_id, branch_id, deposit_number, deposit_date,
        customer_id, quote_id, sales_order_id, amount, applied_amount, currency,
        payment_method, reference_number, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0.0000, $10, $11, $12, 'Posted')
      RETURNING *
    `;
    const params = [
      input.tenant_id, input.legal_company_id, input.branch_id || null,
      input.deposit_number, input.deposit_date, input.customer_id,
      input.quote_id || null, input.sales_order_id || null, input.amount,
      input.currency || 'ILS', input.payment_method || 'Bank Transfer',
      input.reference_number || null
    ];
    const res = await executor.query(query, params);
    return res.rows[0];
  }

  async applyDeposit(depositId: string, invoiceId: number, applyAmount: number, tenantId: string, client?: PoolClient): Promise<any> {
    const db = client || await this.pool.connect();
    const isLocalClient = !client;
    try {
      if (isLocalClient) await db.query('BEGIN');

      const depRes = await db.query('SELECT * FROM customer_deposits WHERE id = $1 AND tenant_id = $2 FOR UPDATE', [depositId, tenantId]);
      if (depRes.rows.length === 0) throw new Error(`Deposit ${depositId} not found`);
      const deposit = depRes.rows[0];

      const remainingDeposit = parseFloat(deposit.amount) - parseFloat(deposit.applied_amount);
      if (applyAmount > remainingDeposit) {
        throw new Error(`Deposit over-application rejected: Requested ${applyAmount}, remaining ${remainingDeposit}`);
      }

      const appRes = await db.query(`
        INSERT INTO deposit_applications (tenant_id, deposit_id, invoice_id, applied_amount, applied_date)
        VALUES ($1, $2, $3, $4, CURRENT_DATE)
        RETURNING *
      `, [tenantId, depositId, invoiceId, applyAmount]);

      const newApplied = parseFloat(deposit.applied_amount) + applyAmount;
      const newStatus = newApplied >= parseFloat(deposit.amount) ? 'Fully Applied' : 'Partially Applied';

      await db.query(
        'UPDATE customer_deposits SET applied_amount = $1, status = $2 WHERE id = $3',
        [newApplied, newStatus, depositId]
      );

      if (isLocalClient) await db.query('COMMIT');
      return appRes.rows[0];
    } catch (err) {
      if (isLocalClient) await db.query('ROLLBACK');
      throw err;
    } finally {
      if (isLocalClient) (db as PoolClient).release();
    }
  }
}
