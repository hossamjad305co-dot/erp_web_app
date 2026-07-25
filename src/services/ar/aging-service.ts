// src/services/ar/aging-service.ts
// Authoritative AR Aging Calculation Engine with Historical As-Of Date Support

import { dbService } from '../db/index';

export interface AuthContext {
  tenantId: string;
  companyId: number;
}

export interface AgingParams {
  asOfDate?: string; // YYYY-MM-DD
  agingBy?: 'dueDate' | 'invoiceDate';
  customerId?: number;
}

export interface CustomerAgingSummary {
  customerId: number;
  customerCode: string;
  customerName: string;
  currentNotDue: number;
  days1To30: number;
  days31To60: number;
  days61To90: number;
  daysOver90: number;
  totalDebt: number;
}

export class ARAgingService {
  static async getARAging(ctx: AuthContext, params: AgingParams): Promise<CustomerAgingSummary[]> {
    const tenantId = ctx.tenantId;
    const asOf = params.asOfDate || new Date().toISOString().split('T')[0];
    const agingBy = params.agingBy || 'dueDate';

    let sql = `
      SELECT 
        c.id as customer_id,
        c.code as customer_code,
        c.name as customer_name,
        s.invoice_id,
        s.invoice_no,
        s.invoice_date,
        COALESCE(s.due_date, s.invoice_date) as due_date,
        s.grand_total,
        (
          s.grand_total - COALESCE(
            (
              SELECT SUM(ra.applied_amount)
              FROM receipt_allocations ra
              WHERE ra.tenant_id = s.tenant_id 
                AND ra.invoice_id = s.invoice_id 
                AND ra.status = 'active'
                AND ra.allocation_date <= $2
            ), 0.00
          )
        ) as open_balance
      FROM sales_invoices s
      JOIN customers c ON s.customer_id = c.id
      WHERE s.tenant_id = $1 
        AND s.invoice_date <= $2
        AND s.deleted_at IS NULL
    `;

    const queryParams: any[] = [tenantId, asOf];
    if (params.customerId) {
      queryParams.push(params.customerId);
      sql += ` AND s.customer_id = $${queryParams.length}`;
    }

    sql += ` ORDER BY c.id, s.invoice_date ASC`;

    const rows = await dbService.query<any>(sql, queryParams);

    const summaryMap = new Map<number, CustomerAgingSummary>();

    const asOfMs = new Date(asOf).getTime();

    for (const r of rows) {
      const openBal = Number(r.open_balance);
      if (openBal <= 0.001) continue; // fully paid as of this date

      const refDate = agingBy === 'dueDate' ? r.due_date : r.invoice_date;
      const refMs = new Date(refDate).getTime();
      const diffDays = Math.floor((asOfMs - refMs) / (1000 * 60 * 60 * 24));

      if (!summaryMap.has(r.customer_id)) {
        summaryMap.set(r.customer_id, {
          customerId: Number(r.customer_id),
          customerCode: r.customer_code,
          customerName: r.customer_name,
          currentNotDue: 0,
          days1To30: 0,
          days31To60: 0,
          days61To90: 0,
          daysOver90: 0,
          totalDebt: 0
        });
      }

      const item = summaryMap.get(r.customer_id)!;

      if (diffDays <= 0) {
        item.currentNotDue = Number((item.currentNotDue + openBal).toFixed(2));
      } else if (diffDays <= 30) {
        item.days1To30 = Number((item.days1To30 + openBal).toFixed(2));
      } else if (diffDays <= 60) {
        item.days31To60 = Number((item.days31To60 + openBal).toFixed(2));
      } else if (diffDays <= 90) {
        item.days61To90 = Number((item.days61To90 + openBal).toFixed(2));
      } else {
        item.daysOver90 = Number((item.daysOver90 + openBal).toFixed(2));
      }

      item.totalDebt = Number((item.totalDebt + openBal).toFixed(2));
    }

    return Array.from(summaryMap.values());
  }
}
