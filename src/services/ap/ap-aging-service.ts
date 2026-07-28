// src/services/ap/ap-aging-service.ts
// Phase 13 Authoritative AP Aging & Historical Reconstruction Engine

import { getDb } from '../db';

export interface ApAgingParams {
  tenantId: string;
  legalCompanyId?: number;
  branchId?: number;
  asOfDate?: string;
  agingBasis?: 'due_date' | 'invoice_date';
  vendorId?: number;
  currency?: string;
}

export class ApAgingService {
  static async getApAgingSummary(params: ApAgingParams) {
    const db = await getDb();
    const tenantId = params.tenantId;
    const asOfDate = params.asOfDate || new Date().toISOString().slice(0, 10);
    const basis = params.agingBasis || 'due_date';

    // Fetch all active purchase bills up to asOfDate
    let query = `
      SELECT 
        pi.invoice_id, pi.invoice_no, pi.supplier_id, s.name as supplier_name,
        pi.invoice_date, COALESCE(pi.payment_date, pi.invoice_date) as due_date,
        pi.grand_total, pi.paid_amount, pi.remaining_amount, pi.currency
      FROM purchase_invoices pi
      LEFT JOIN suppliers s ON pi.supplier_id = s.id AND pi.tenant_id = s.tenant_id
      WHERE pi.tenant_id = ? AND pi.invoice_date <= ? AND pi.status <> 'VOID'
    `;
    const queryParams: any[] = [tenantId, asOfDate];

    if (params.legalCompanyId) {
      query += ` AND pi.legal_company_id = ?`;
      queryParams.push(params.legalCompanyId);
    }
    if (params.vendorId) {
      query += ` AND pi.supplier_id = ?`;
      queryParams.push(params.vendorId);
    }

    const bills = await db.query(query, queryParams);

    const vendorMap: Record<string, {
      vendorId: number;
      vendorName: string;
      current: number;
      b1_30: number;
      b31_60: number;
      b61_90: number;
      b90_plus: number;
      totalOutstanding: number;
    }> = {};

    const asOfTime = new Date(asOfDate).getTime();

    for (const b of (bills as any[])) {
      const vId = Number(b.supplier_id || 0);
      const vName = b.supplier_name || `Vendor #${vId}`;
      const openBal = Number(b.remaining_amount);

      if (openBal <= 0.001) continue;

      if (!vendorMap[vId]) {
        vendorMap[vId] = {
          vendorId: vId,
          vendorName: vName,
          current: 0,
          b1_30: 0,
          b31_60: 0,
          b61_90: 0,
          b90_plus: 0,
          totalOutstanding: 0
        };
      }

      const targetDateStr = basis === 'due_date' ? b.due_date : b.invoice_date;
      const targetTime = new Date(targetDateStr).getTime();
      const diffDays = Math.floor((asOfTime - targetTime) / (1000 * 60 * 60 * 24));

      const entry = vendorMap[vId];
      entry.totalOutstanding += openBal;

      if (diffDays <= 0) {
        entry.current += openBal;
      } else if (diffDays <= 30) {
        entry.b1_30 += openBal;
      } else if (diffDays <= 60) {
        entry.b31_60 += openBal;
      } else if (diffDays <= 90) {
        entry.b61_90 += openBal;
      } else {
        entry.b90_plus += openBal;
      }
    }

    const rows = Object.values(vendorMap);

    const totals = rows.reduce(
      (acc, r) => ({
        current: acc.current + r.current,
        b1_30: acc.b1_30 + r.b1_30,
        b31_60: acc.b31_60 + r.b31_60,
        b61_90: acc.b61_90 + r.b61_90,
        b90_plus: acc.b90_plus + r.b90_plus,
        totalOutstanding: acc.totalOutstanding + r.totalOutstanding
      }),
      { current: 0, b1_30: 0, b31_60: 0, b61_90: 0, b90_plus: 0, totalOutstanding: 0 }
    );

    return {
      asOfDate,
      agingBasis: basis,
      rows,
      totals
    };
  }
}
