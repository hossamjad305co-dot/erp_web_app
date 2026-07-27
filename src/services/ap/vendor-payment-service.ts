// src/services/ap/vendor-payment-service.ts
// Phase 12 Accounts Payable — Vendor Payment & Disbursement Service

import { getDb } from '../db';
import { JournalPostingService } from '../journal-posting-service';

export interface VendorPaymentInput {
  voucher_no: string;
  supplier_id: number;
  payment_date?: string;
  payment_mode: 'Cash' | 'Bank' | 'Check';
  amount: number;
  discount_amount?: number;
  currency?: string;
  exchange_rate?: number;
  allocated_bill_ids?: number[];
  reference_no?: string;
  notes?: string;
  tenant_id?: string;
  legal_company_id?: number;
  branch_id?: number;
  fiscal_year_id?: number;
  created_by?: string;
}

export class VendorPaymentService {
  static async createVendorPayment(input: VendorPaymentInput) {
    const db = await getDb();
    const tenant_id = input.tenant_id || '00000000-0000-0000-0000-000000000001';
    const legal_company_id = input.legal_company_id || 1;
    const branch_id = input.branch_id || 1;
    const fiscal_year_id = input.fiscal_year_id || 1;

    const discountAmount = input.discount_amount || 0;
    const totalApRelief = Number(input.amount) + discountAmount;
    const cashAccountId = input.payment_mode === 'Cash' ? 1010 : 1020;

    const voucherRes = await db.query(
      `INSERT INTO payment_vouchers (voucher_no, company_id, voucher_date, payment_type, beneficiary_name, amount, payment_mode, reference_no, status, notes, created_by, tenant_id, legal_company_id, branch_id, fiscal_year_id)
       VALUES (?, 1, ?, 'SupplierPayment', (SELECT name FROM suppliers WHERE id = ?), ?, ?, ?, 'Approved', ?, ?, ?, ?, ?, ?)
       RETURNING id, voucher_no, amount`,
      [
        input.voucher_no,
        input.payment_date || new Date().toISOString(),
        input.supplier_id,
        input.amount,
        input.payment_mode,
        input.reference_no || null,
        input.notes || null,
        input.created_by || 'system',
        tenant_id,
        legal_company_id,
        branch_id,
        fiscal_year_id
      ]
    );

    const voucher = voucherRes[0];

    // Allocate payment against open bills if provided
    let remainingToAllocate = totalApRelief;
    if (input.allocated_bill_ids && input.allocated_bill_ids.length > 0) {
      for (const billId of input.allocated_bill_ids) {
        if (remainingToAllocate <= 0) break;
        const bills = await db.query(
          `SELECT invoice_id, grand_total, paid_amount, remaining_amount FROM purchase_invoices WHERE invoice_id = ? AND tenant_id = ?`,
          [billId, tenant_id]
        );
        if (bills.length > 0) {
          const b = bills[0] as any;
          const openBal = Number(b.remaining_amount);
          const alloc = Math.min(openBal, remainingToAllocate);
          const newPaid = Number(b.paid_amount) + alloc;
          const newRemaining = openBal - alloc;
          const newStatus = newRemaining <= 0.001 ? 'Paid' : 'Partially Paid';

          await db.execute(
            `UPDATE purchase_invoices SET paid_amount = ?, remaining_amount = ?, payment_status = ?, updated_at = CURRENT_TIMESTAMP WHERE invoice_id = ?`,
            [newPaid, newRemaining, newStatus, billId]
          );
          remainingToAllocate -= alloc;
        }
      }
    }

    const v = voucher as any;

    // Post GL Journal Entry for Vendor Payment:
    // Debit Accounts Payable (2101), Credit Cash/Bank (1010/1020), Credit Purchase Discount (5102)
    const lines = [
      { accountId: 2101, accountCode: '2101', debit: totalApRelief, credit: 0, notes: `Accounts Payable Settlement - ${v.voucher_no}` },
      { accountId: cashAccountId, accountCode: String(cashAccountId), debit: 0, credit: Number(input.amount), notes: `Vendor Disbursement ${input.payment_mode} - ${v.voucher_no}` },
      ...(discountAmount > 0 ? [{ accountId: 5102, accountCode: '5102', debit: 0, credit: discountAmount, notes: `Purchase Discount Earned - ${v.voucher_no}` }] : [])
    ];

    await JournalPostingService.postJournal({
      tenantId: tenant_id,
      legalCompanyId: legal_company_id,
      fiscalYearId: fiscal_year_id,
      entryDate: input.payment_date ? input.payment_date.slice(0, 10) : new Date().toISOString().slice(0, 10),
      refType: 'PaymentVoucher',
      refNo: String(v.id || 1),
      description: `Vendor Disbursement ${v.voucher_no}`,
      lines,
      userId: 1,
      username: input.created_by || 'system'
    });

    // Update supplier current balance
    await db.execute(
      `UPDATE suppliers SET current_balance = COALESCE(current_balance, 0) - ? WHERE id = ? AND tenant_id = ?`,
      [totalApRelief, input.supplier_id, tenant_id]
    );

    return voucher;
  }
}
