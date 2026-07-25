// src/services/ar/customer-statement-service.ts
// Running Balance Customer Statement Service

import { dbService } from '../db/index';

export interface AuthContext {
  tenantId: string;
  companyId: number;
}

export interface StatementParams {
  customerId: number;
  startDate?: string;
  endDate?: string;
}

export interface StatementLine {
  date: string;
  type: 'invoice' | 'receipt' | 'refund' | 'credit_note';
  referenceNo: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export class CustomerStatementService {
  static async getCustomerStatement(ctx: AuthContext, params: StatementParams) {
    const tenantId = ctx.tenantId;
    const customerId = params.customerId;
    const startDate = params.startDate || '1970-01-01';
    const endDate = params.endDate || new Date().toISOString().split('T')[0];

    // Fetch customer profile
    const custRes = await dbService.query<any>(
      'SELECT id, code, name, phone, email, address, tax_number FROM customers WHERE tenant_id = $1 AND id = $2',
      [tenantId, customerId]
    );

    if (custRes.length === 0) {
      throw new Error(`Customer #${customerId} not found.`);
    }

    const customer = custRes[0];

    // Calculate Opening Balance prior to startDate
    const priorInvoices = await dbService.query<any>(
      "SELECT COALESCE(SUM(grand_total), 0) AS total FROM sales_invoices WHERE tenant_id = $1 AND customer_id = $2 AND invoice_date < $3 AND deleted_at IS NULL",
      [tenantId, customerId, startDate]
    );
    const priorReceipts = await dbService.query<any>(
      "SELECT COALESCE(SUM(base_amount), 0) AS total FROM customer_receipts WHERE tenant_id = $1 AND customer_id = $2 AND receipt_date < $3 AND status = 'posted'",
      [tenantId, customerId, startDate]
    );
    const priorRefunds = await dbService.query<any>(
      "SELECT COALESCE(SUM(base_amount), 0) AS total FROM customer_refunds WHERE tenant_id = $1 AND customer_id = $2 AND refund_date < $3 AND status = 'posted'",
      [tenantId, customerId, startDate]
    );

    const openingBalance = Number(priorInvoices[0]?.total || 0) - Number(priorReceipts[0]?.total || 0) + Number(priorRefunds[0]?.total || 0);

    // Fetch transactions within date range
    const invoices = await dbService.query<any>(
      `SELECT invoice_date as tx_date, 'invoice' as tx_type, invoice_no as ref_no, 
              'Sales Invoice' as description, grand_total as debit, 0.00 as credit
       FROM sales_invoices
       WHERE tenant_id = $1 AND customer_id = $2 AND invoice_date >= $3 AND invoice_date <= $4 AND deleted_at IS NULL`,
      [tenantId, customerId, startDate, endDate]
    );

    const receipts = await dbService.query<any>(
      `SELECT receipt_date as tx_date, 'receipt' as tx_type, receipt_no as ref_no, 
              ('Customer Receipt - ' || payment_method) as description, 0.00 as debit, base_amount as credit
       FROM customer_receipts
       WHERE tenant_id = $1 AND customer_id = $2 AND receipt_date >= $3 AND receipt_date <= $4 AND status = 'posted'`,
      [tenantId, customerId, startDate, endDate]
    );

    const refunds = await dbService.query<any>(
      `SELECT refund_date as tx_date, 'refund' as tx_type, refund_no as ref_no, 
              'Customer Refund' as description, base_amount as debit, 0.00 as credit
       FROM customer_refunds
       WHERE tenant_id = $1 AND customer_id = $2 AND refund_date >= $3 AND refund_date <= $4 AND status = 'posted'`,
      [tenantId, customerId, startDate, endDate]
    );

    // Combine and sort by date ASC
    const rawTx = [...invoices, ...receipts, ...refunds];
    rawTx.sort((a, b) => new Date(a.tx_date).getTime() - new Date(b.tx_date).getTime());

    let runningBalance = openingBalance;
    const lines: StatementLine[] = [];

    for (const r of rawTx) {
      const debit = Number(r.debit);
      const credit = Number(r.credit);
      runningBalance = Number((runningBalance + debit - credit).toFixed(2));

      lines.push({
        date: r.tx_date ? new Date(r.tx_date).toISOString().split('T')[0] : '',
        type: r.tx_type,
        referenceNo: r.ref_no,
        description: r.description,
        debit,
        credit,
        runningBalance
      });
    }

    return {
      customer: {
        id: customer.id,
        code: customer.code,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        address: customer.address
      },
      startDate,
      endDate,
      openingBalance: Number(openingBalance.toFixed(2)),
      closingBalance: Number(runningBalance.toFixed(2)),
      totalDebit: Number(lines.reduce((s, l) => s + l.debit, 0).toFixed(2)),
      totalCredit: Number(lines.reduce((s, l) => s + l.credit, 0).toFixed(2)),
      lines
    };
  }
}
