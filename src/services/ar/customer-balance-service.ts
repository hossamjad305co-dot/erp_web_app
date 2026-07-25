// src/services/ar/customer-balance-service.ts
// Authoritative Customer Balance Calculator & GL Control Account Reconciliation Service

import { dbService } from '../db/index';

export interface AuthContext {
  tenantId: string;
  companyId: number;
}

export interface CustomerBalanceRow {
  customerId: number;
  customerCode: string;
  customerName: string;
  creditLimit: number;
  totalInvoiced: number;
  totalPaid: number;
  openInvoiceBalance: number;
  unappliedReceiptBalance: number;
  netCustomerBalance: number;
}

export interface BalanceReconciliationSummary {
  customers: CustomerBalanceRow[];
  subledgerTotal: number;
  glControlBalance: number;
  variance: number;
  isReconciled: boolean;
}

export class CustomerBalanceService {
  static async getCustomerBalances(ctx: AuthContext, customerId?: number): Promise<BalanceReconciliationSummary> {
    const tenantId = ctx.tenantId;

    let sql = `
      SELECT 
        c.id as customer_id,
        c.code as customer_code,
        c.name as customer_name,
        c.credit_limit as credit_limit,
        COALESCE(SUM(s.grand_total), 0) as total_invoiced,
        COALESCE(SUM(s.paid_amount), 0) as total_paid,
        COALESCE(SUM(s.remaining_amount), 0) as open_invoice_balance,
        COALESCE(
          (SELECT SUM(r.unapplied_amount) 
           FROM customer_receipts r 
           WHERE r.tenant_id = c.tenant_id AND r.customer_id = c.id AND r.status = 'posted'), 0
        ) as unapplied_receipt_balance,
        (COALESCE(SUM(s.remaining_amount), 0) - COALESCE(
          (SELECT SUM(r.unapplied_amount) 
           FROM customer_receipts r 
           WHERE r.tenant_id = c.tenant_id AND r.customer_id = c.id AND r.status = 'posted'), 0
        )) as net_customer_balance
      FROM customers c
      LEFT JOIN sales_invoices s ON s.customer_id = c.id AND s.tenant_id = c.tenant_id AND s.deleted_at IS NULL
      WHERE c.tenant_id = $1
    `;

    const params: any[] = [tenantId];
    if (customerId) {
      params.push(customerId);
      sql += ` AND c.id = $${params.length}`;
    }

    sql += ` GROUP BY c.id, c.code, c.name, c.credit_limit, c.tenant_id ORDER BY c.code ASC`;

    const res = await dbService.query<any>(sql, params);
    const rows = res.map((r: any) => ({
      customerId: Number(r.customer_id),
      customerCode: r.customer_code,
      customerName: r.customer_name,
      creditLimit: Number(r.credit_limit || 0),
      totalInvoiced: Number(r.total_invoiced),
      totalPaid: Number(r.total_paid),
      openInvoiceBalance: Number(r.open_invoice_balance),
      unappliedReceiptBalance: Number(r.unapplied_receipt_balance),
      netCustomerBalance: Number(r.net_customer_balance)
    }));

    // Calculate AR Subledger Total
    const subledgerTotal = rows.reduce((sum: number, r: CustomerBalanceRow) => sum + r.netCustomerBalance, 0);

    // Fetch GL Control Account 1101 balance from General Ledger
    const glRes = await dbService.query<any>(
      `SELECT COALESCE(SUM(g.debit - g.credit), 0) AS gl_balance 
       FROM general_ledger_lines_v2 g
       JOIN accounts a ON g.account_id = a.account_id
       WHERE g.tenant_id = $1 AND a.account_code = '1101'`,
      [tenantId]
    );

    const glBalance = Number(glRes[0]?.gl_balance || 0);

    return {
      customers: rows,
      subledgerTotal: Number(subledgerTotal.toFixed(2)),
      glControlBalance: Number(glBalance.toFixed(2)),
      variance: Number((subledgerTotal - glBalance).toFixed(2)),
      isReconciled: Math.abs(subledgerTotal - glBalance) < 0.01
    };
  }
}
