// src/services/ap/ap-aging-service.ts
// Phase 12 Accounts Payable — AP Aging & Vendor Statement Engine

import { getDb } from '../db';

export interface APAgingParams {
  tenant_id: string;
  legal_company_id: number;
  asOfDate?: string;
  supplier_id?: number;
}

export class APAgingService {
  static async getAPAgingSummary(params: APAgingParams) {
    const db = await getDb();
    const asOf = params.asOfDate ? new Date(params.asOfDate) : new Date();
    const asOfStr = asOf.toISOString().slice(0, 10);

    let sql = `
      SELECT s.id as supplier_id, s.code as supplier_code, s.name as supplier_name,
             pi.invoice_id, pi.invoice_no, pi.invoice_date, pi.grand_total, pi.paid_amount, pi.remaining_amount
      FROM purchase_invoices pi
      JOIN suppliers s ON pi.supplier_id = s.id
      WHERE pi.tenant_id = ? AND pi.legal_company_id = ? AND pi.invoice_date <= ? AND pi.deleted_at IS NULL
    `;
    const args: any[] = [params.tenant_id, params.legal_company_id, `${asOfStr} 23:59:59`];

    if (params.supplier_id) {
      sql += ` AND pi.supplier_id = ?`;
      args.push(params.supplier_id);
    }

    const bills = (await db.query(sql, args)) as any[];

    const summaryMap: Record<number, any> = {};

    for (const b of bills) {
      const sId = b.supplier_id;
      if (!summaryMap[sId]) {
        summaryMap[sId] = {
          supplier_id: sId,
          supplier_code: b.supplier_code,
          supplier_name: b.supplier_name,
          current: 0,
          days_1_30: 0,
          days_31_60: 0,
          days_61_90: 0,
          days_90_plus: 0,
          total_due: 0
        };
      }

      const invDate = new Date(b.invoice_date);
      const diffMs = asOf.getTime() - invDate.getTime();
      const ageDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      const openBal = Number(b.remaining_amount || 0);

      if (openBal <= 0) continue;

      summaryMap[sId].total_due += openBal;

      if (ageDays <= 0) {
        summaryMap[sId].current += openBal;
      } else if (ageDays <= 30) {
        summaryMap[sId].days_1_30 += openBal;
      } else if (ageDays <= 60) {
        summaryMap[sId].days_31_60 += openBal;
      } else if (ageDays <= 90) {
        summaryMap[sId].days_61_90 += openBal;
      } else {
        summaryMap[sId].days_90_plus += openBal;
      }
    }

    return Object.values(summaryMap);
  }

  static async getVendorStatement(params: {
    tenant_id: string;
    legal_company_id: number;
    supplier_id: number;
    startDate?: string;
    endDate?: string;
  }) {
    const db = await getDb();
    const supplier = await db.query(
      `SELECT id, code, name, opening_balance FROM suppliers WHERE id = ? AND tenant_id = ?`,
      [params.supplier_id, params.tenant_id]
    );
    if (!supplier.length) throw new Error(`Supplier ${params.supplier_id} not found.`);

    const sup = supplier[0] as any;
    let runningBalance = Number(sup.opening_balance || 0);

    const bills = (await db.query(
      `SELECT 'Bill' as doc_type, invoice_no as doc_no, invoice_date as doc_date, grand_total as debit, 0 as credit
       FROM purchase_invoices
       WHERE supplier_id = ? AND tenant_id = ? AND deleted_at IS NULL
       ORDER BY invoice_date ASC`,
      [params.supplier_id, params.tenant_id]
    )) as any[];

    const credits = (await db.query(
      `SELECT 'VendorCredit' as doc_type, return_no as doc_no, return_date as doc_date, 0 as debit, grand_total as credit
       FROM purchase_returns
       WHERE supplier_id = ? AND tenant_id = ? AND deleted_at IS NULL
       ORDER BY return_date ASC`,
      [params.supplier_id, params.tenant_id]
    )) as any[];

    const transactions = ([...bills, ...credits] as any[]).sort((a: any, b: any) => new Date(a.doc_date).getTime() - new Date(b.doc_date).getTime());

    const statementLines = transactions.map((t: any) => {
      const debit = Number(t.debit || 0);
      const credit = Number(t.credit || 0);
      runningBalance += (debit - credit);
      return {
        doc_type: t.doc_type,
        doc_no: t.doc_no,
        doc_date: t.doc_date,
        debit,
        credit,
        running_balance: runningBalance
      };
    });

    return {
      supplier: sup,
      opening_balance: Number(sup.opening_balance || 0),
      closing_balance: runningBalance,
      transactions: statementLines
    };
  }
}
