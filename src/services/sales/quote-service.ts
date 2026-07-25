// src/services/sales/quote-service.ts
import { Pool, PoolClient } from 'pg';

export interface QuoteItemInput {
  line_number: number;
  product_id?: number;
  description: string;
  quantity: number;
  unit_price: number;
  discount_percent?: number;
  tax_rate?: number;
}

export interface QuoteInput {
  tenant_id: string;
  legal_company_id: number;
  branch_id?: number;
  quote_number: string;
  quote_date: string;
  valid_until: string;
  customer_id: number;
  opportunity_id?: string;
  salesperson_id?: number;
  currency?: string;
  exchange_rate?: number;
  deposit_required?: number;
  terms_conditions?: string;
  notes?: string;
  created_by?: number;
  items: QuoteItemInput[];
}

export class QuoteService {
  constructor(private pool: Pool) {}

  async createQuote(quote: QuoteInput, client?: PoolClient): Promise<any> {
    const db = client || await this.pool.connect();
    const isLocalClient = !client;
    try {
      if (isLocalClient) await db.query('BEGIN');

      let subtotal = 0;
      let totalDiscount = 0;
      let totalTax = 0;

      const processedItems = quote.items.map(item => {
        const qty = item.quantity;
        const price = item.unit_price;
        const lineSubtotal = qty * price;
        const discPct = item.discount_percent || 0;
        const discAmt = lineSubtotal * (discPct / 100);
        const taxable = lineSubtotal - discAmt;
        const taxRate = item.tax_rate || 0;
        const taxAmt = taxable * (taxRate / 100);
        const lineTotal = taxable + taxAmt;

        subtotal += lineSubtotal;
        totalDiscount += discAmt;
        totalTax += taxAmt;

        return { ...item, discAmt, taxAmt, lineTotal };
      });

      const grandTotal = subtotal - totalDiscount + totalTax;

      const qQuery = `
        INSERT INTO quotes (
          tenant_id, legal_company_id, branch_id, quote_number, quote_date, valid_until,
          customer_id, opportunity_id, salesperson_id, currency, exchange_rate,
          subtotal, discount_amount, tax_amount, total_amount, deposit_required,
          status, terms_conditions, notes, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, 'Draft', $17, $18, $19)
        RETURNING *
      `;
      const qParams = [
        quote.tenant_id, quote.legal_company_id, quote.branch_id || null, quote.quote_number,
        quote.quote_date, quote.valid_until, quote.customer_id, quote.opportunity_id || null,
        quote.salesperson_id || null, quote.currency || 'ILS', quote.exchange_rate || 1.0,
        subtotal, totalDiscount, totalTax, grandTotal, quote.deposit_required || 0.0,
        quote.terms_conditions || null, quote.notes || null, quote.created_by || null
      ];
      const qRes = await db.query(qQuery, qParams);
      const createdQuote = qRes.rows[0];

      for (const item of processedItems) {
        await db.query(`
          INSERT INTO quote_items (
            quote_id, tenant_id, line_number, product_id, description, quantity,
            unit_price, discount_percent, discount_amount, tax_rate, tax_amount, line_total
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        `, [
          createdQuote.id, quote.tenant_id, item.line_number, item.product_id || null,
          item.description, item.quantity, item.unit_price, item.discount_percent || 0,
          item.discAmt, item.tax_rate || 0, item.taxAmt, item.lineTotal
        ]);
      }

      if (isLocalClient) await db.query('COMMIT');
      return createdQuote;
    } catch (err) {
      if (isLocalClient) await db.query('ROLLBACK');
      throw err;
    } finally {
      if (isLocalClient) (db as PoolClient).release();
    }
  }

  async convertQuoteToSalesOrder(quoteId: string, tenantId: string, userId: number, client?: PoolClient): Promise<any> {
    const db = client || await this.pool.connect();
    const isLocalClient = !client;
    try {
      if (isLocalClient) await db.query('BEGIN');

      const qRes = await db.query('SELECT * FROM quotes WHERE id = $1 AND tenant_id = $2 FOR UPDATE', [quoteId, tenantId]);
      if (qRes.rows.length === 0) throw new Error(`Quote ${quoteId} not found`);
      const quote = qRes.rows[0];

      if (quote.status === 'Fully Converted') {
        throw new Error(`Quote ${quoteId} is already fully converted`);
      }

      const itemsRes = await db.query('SELECT * FROM quote_items WHERE quote_id = $1 ORDER BY line_number', [quoteId]);

      const orderNumber = `SO-${Date.now().toString().slice(-6)}`;
      const soQuery = `
        INSERT INTO sales_orders (
          tenant_id, legal_company_id, branch_id, order_number, order_date, customer_id,
          quote_id, opportunity_id, salesperson_id, currency, exchange_rate, subtotal,
          discount_amount, tax_amount, total_amount, status, notes, created_by
        ) VALUES ($1, $2, $3, $4, CURRENT_DATE, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'Approved', $15, $16)
        RETURNING *
      `;
      const soParams = [
        tenantId, quote.legal_company_id, quote.branch_id, orderNumber, quote.customer_id,
        quoteId, quote.opportunity_id, quote.salesperson_id, quote.currency, quote.exchange_rate,
        quote.subtotal, quote.discount_amount, quote.tax_amount, quote.total_amount,
        `Converted from Quote ${quote.quote_number}`, userId
      ];
      const soRes = await db.query(soQuery, soParams);
      const createdOrder = soRes.rows[0];

      for (const item of itemsRes.rows) {
        await db.query(`
          INSERT INTO sales_order_items (
            order_id, tenant_id, line_number, product_id, description, quantity,
            unit_price, discount_percent, discount_amount, tax_rate, tax_amount, line_total
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        `, [
          createdOrder.id, tenantId, item.line_number, item.product_id, item.description,
          item.quantity, item.unit_price, item.discount_percent, item.discount_amount,
          item.tax_rate, item.tax_amount, item.line_total
        ]);
      }

      await db.query("UPDATE quotes SET status = 'Fully Converted', updated_at = CURRENT_TIMESTAMP WHERE id = $1", [quoteId]);

      if (isLocalClient) await db.query('COMMIT');
      return createdOrder;
    } catch (err) {
      if (isLocalClient) await db.query('ROLLBACK');
      throw err;
    } finally {
      if (isLocalClient) (db as PoolClient).release();
    }
  }
}
