// src/services/ar/time-to-get-paid-service.ts
// Weighted Average Days to Payment & Collection Latency Analytics

import { dbService } from '../db/index';

export interface AuthContext {
  tenantId: string;
  companyId: number;
}

export interface TimeToGetPaidMetrics {
  totalInvoicesPaid: number;
  totalPaidAmount: number;
  averageCollectionDays: number;
  weightedAverageCollectionDays: number;
  invoiceBreakdown: Array<{
    invoiceId: number;
    invoiceNo: string;
    customerName: string;
    invoiceDate: string;
    firstPaymentDate: string;
    paidAmount: number;
    daysToPay: number;
  }>;
}

export class TimeToGetPaidService {
  /**
   * Calculates weighted average collection days and DSO latency metrics.
   * Formula:
   *   Weighted Average Days = SUM(Payment_Amount * Days_To_Pay) / SUM(Payment_Amount)
   */
  static async calculateCollectionDays(ctx: AuthContext, customerId?: number): Promise<TimeToGetPaidMetrics> {
    const tenantId = ctx.tenantId;

    let sql = `
      SELECT 
        s.invoice_id,
        s.invoice_no,
        c.name as customer_name,
        s.invoice_date,
        MIN(ra.allocation_date) as first_payment_date,
        SUM(ra.applied_amount) as paid_amount,
        EXTRACT(DAY FROM (MIN(ra.allocation_date) - s.invoice_date::timestamp)) as days_to_pay
      FROM sales_invoices s
      JOIN customers c ON s.customer_id = c.id
      JOIN receipt_allocations ra ON ra.invoice_id = s.invoice_id AND ra.tenant_id = s.tenant_id AND ra.status = 'active'
      WHERE s.tenant_id = $1 AND s.deleted_at IS NULL
    `;

    const params: any[] = [tenantId];
    if (customerId) {
      params.push(customerId);
      sql += ` AND s.customer_id = $${params.length}`;
    }

    sql += ` GROUP BY s.invoice_id, s.invoice_no, c.name, s.invoice_date ORDER BY s.invoice_date DESC`;

    const rows = await dbService.query<any>(sql, params);

    let totalPaidAmount = 0;
    let sumWeightedDays = 0;
    let sumSimpleDays = 0;

    const breakdown = rows.map((r: any) => {
      const paidAmt = Number(r.paid_amount || 0);
      const days = Math.max(0, Math.floor(Number(r.days_to_pay || 0)));

      totalPaidAmount += paidAmt;
      sumWeightedDays += paidAmt * days;
      sumSimpleDays += days;

      return {
        invoiceId: Number(r.invoice_id),
        invoiceNo: r.invoice_no,
        customerName: r.customer_name,
        invoiceDate: r.invoice_date ? new Date(r.invoice_date).toISOString().split('T')[0] : '',
        firstPaymentDate: r.first_payment_date ? new Date(r.first_payment_date).toISOString().split('T')[0] : '',
        paidAmount: paidAmt,
        daysToPay: days
      };
    });

    const averageCollectionDays = breakdown.length > 0 ? Number((sumSimpleDays / breakdown.length).toFixed(1)) : 0;
    const weightedAverageCollectionDays = totalPaidAmount > 0 ? Number((sumWeightedDays / totalPaidAmount).toFixed(1)) : 0;

    return {
      totalInvoicesPaid: breakdown.length,
      totalPaidAmount: Number(totalPaidAmount.toFixed(2)),
      averageCollectionDays,
      weightedAverageCollectionDays,
      invoiceBreakdown: breakdown
    };
  }
}
