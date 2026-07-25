// src/services/sales/sales-order-service.ts
import { Pool, PoolClient } from 'pg';

export class SalesOrderService {
  constructor(private pool: Pool) {}

  async convertOrderToInvoice(orderId: string, tenantId: string, userId: number, client?: PoolClient): Promise<any> {
    const db = client || await this.pool.connect();
    const isLocalClient = !client;
    try {
      if (isLocalClient) await db.query('BEGIN');

      const soRes = await db.query('SELECT * FROM sales_orders WHERE id = $1 AND tenant_id = $2 FOR UPDATE', [orderId, tenantId]);
      if (soRes.rows.length === 0) throw new Error(`Sales Order ${orderId} not found`);
      const order = soRes.rows[0];

      if (order.status === 'Fully Invoiced') {
        throw new Error(`Sales Order ${orderId} is already fully invoiced`);
      }

      const lcRes = await db.query('SELECT legacy_company_id FROM legal_companies WHERE id = $1', [order.legal_company_id]);
      const legacyCompanyId = lcRes.rows.length > 0 ? lcRes.rows[0].legacy_company_id : 1;

      const invoiceNo = `INV-SO-${Date.now().toString().slice(-6)}`;
      const invQuery = `
        INSERT INTO sales_invoices (
          tenant_id, legal_company_id, company_id, branch_id, sales_order_id, quote_id,
          invoice_no, invoice_date, customer_id, currency, exchange_rate,
          subtotal, discount, tax, grand_total, paid_amount, remaining_amount,
          payment_status, invoice_type, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_DATE, $8, $9, $10, $11, $12, $13, $14, 0.0000, $14, 'Unpaid', 'Standard', $15)
        RETURNING *
      `;
      const invParams = [
        tenantId, order.legal_company_id, legacyCompanyId, order.branch_id || null,
        orderId, order.quote_id || null, invoiceNo, order.customer_id,
        order.currency, order.exchange_rate, order.subtotal, order.discount_amount,
        order.tax_amount, order.total_amount, userId
      ];
      const invRes = await db.query(invQuery, invParams);
      const createdInvoice = invRes.rows[0];

      await db.query("UPDATE sales_orders SET status = 'Fully Invoiced', updated_at = CURRENT_TIMESTAMP WHERE id = $1", [orderId]);

      if (isLocalClient) await db.query('COMMIT');
      return createdInvoice;
    } catch (err) {
      if (isLocalClient) await db.query('ROLLBACK');
      throw err;
    } finally {
      if (isLocalClient) (db as PoolClient).release();
    }
  }
}
