// src/services/ap/vendor-statement-service.ts
// Phase 13 Vendor Statement & Subledger Reconciliation Service

import { getDb } from '../db';

export interface VendorStatementParams {
  tenantId: string;
  vendorId: number;
  startDate?: string;
  endDate?: string;
  legalCompanyId?: number;
}

export class VendorStatementService {
  static async getVendorStatement(params: VendorStatementParams) {
    const db = await getDb();
    const { tenantId, vendorId } = params;
    const startDate = params.startDate || '2000-01-01';
    const endDate = params.endDate || new Date().toISOString().slice(0, 10);

    // Fetch vendor info
    const vendors = (await db.query(`SELECT id, name, tax_number, phone, email, current_balance FROM suppliers WHERE id = ? AND tenant_id = ?`, [vendorId, tenantId])) as any[];
    if (!vendors || vendors.length === 0) throw new Error(`VENDOR_NOT_FOUND: Supplier ${vendorId} not found.`);
    const vendor = vendors[0] as any;

    // Fetch all transaction events prior to startDate for Opening Balance
    const priorBills = (await db.query(
      `SELECT SUM(grand_total) as total_bills FROM purchase_invoices WHERE supplier_id = ? AND tenant_id = ? AND invoice_date < ? AND status <> 'VOID'`,
      [vendorId, tenantId, startDate]
    )) as any[];

    const priorPayments = (await db.query(
      `SELECT SUM(pv.amount) as total_payments 
       FROM payment_vouchers pv 
       JOIN suppliers s ON pv.beneficiary_name = s.name AND pv.tenant_id = s.tenant_id 
       WHERE s.id = ? AND pv.tenant_id = ? AND pv.voucher_date < ? AND pv.status <> 'REVERSED' AND pv.status <> 'VOID'`,
      [vendorId, tenantId, startDate]
    )) as any[];

    const openingBalance = (Number(priorBills[0]?.total_bills || 0)) - (Number(priorPayments[0]?.total_payments || 0));

    // Fetch period transactions
    const bills = (await db.query(
      `SELECT 'Bill' as type, invoice_no as ref_no, invoice_date as tx_date, grand_total as amount, 0 as payment_amount, notes
       FROM purchase_invoices 
       WHERE supplier_id = ? AND tenant_id = ? AND invoice_date >= ? AND invoice_date <= ? AND status <> 'VOID'`,
      [vendorId, tenantId, startDate, endDate]
    )) as any[];

    const payments = (await db.query(
      `SELECT 'Payment' as type, pv.voucher_no as ref_no, pv.voucher_date as tx_date, 0 as amount, pv.amount as payment_amount, pv.notes
       FROM payment_vouchers pv
       JOIN suppliers s ON pv.beneficiary_name = s.name AND pv.tenant_id = s.tenant_id
       WHERE s.id = ? AND pv.tenant_id = ? AND pv.voucher_date >= ? AND pv.voucher_date <= ? AND pv.status <> 'REVERSED' AND pv.status <> 'VOID'`,
      [vendorId, tenantId, startDate, endDate]
    )) as any[];

    const refunds = (await db.query(
      `SELECT 'Refund' as type, refund_number as ref_no, refund_date as tx_date, amount as amount, 0 as payment_amount, reason as notes
       FROM vendor_refunds
       WHERE vendor_id = ? AND tenant_id = ? AND refund_date >= ? AND refund_date <= ? AND status <> 'VOID'`,
      [vendorId, tenantId, startDate, endDate]
    )) as any[];

    // Combine and sort chronologically
    const allTx = [...bills, ...payments, ...refunds].sort(
      (a: any, b: any) => new Date(a.tx_date).getTime() - new Date(b.tx_date).getTime()
    );

    let runningBal = openingBalance;
    const items = allTx.map((tx: any) => {
      const billAmt = Number(tx.amount || 0);
      const payAmt = Number(tx.payment_amount || 0);
      runningBal = runningBal + billAmt - payAmt;
      return {
        type: tx.type,
        refNo: tx.ref_no,
        date: tx.tx_date ? new Date(tx.tx_date).toISOString().slice(0, 10) : '',
        billAmount: billAmt,
        paymentAmount: payAmt,
        runningBalance: runningBal,
        notes: tx.notes || ''
      };
    });

    return {
      vendor: {
        id: vendor.id,
        name: vendor.name,
        taxNumber: vendor.tax_number || '',
        phone: vendor.phone || '',
        email: vendor.email || '',
        currentBalance: Number(vendor.current_balance || 0)
      },
      startDate,
      endDate,
      openingBalance,
      closingBalance: runningBal,
      transactions: items
    };
  }
}
