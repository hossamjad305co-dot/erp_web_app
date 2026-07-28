// src/services/ap/vendor-payment-service.ts
// Phase 13 Accounts Payable — Vendor Payment Engine

import { getDb } from '../db';
import { JournalPostingService } from '../journal-posting-service';
import { AccountMappingService } from './account-mapping-service';
import { VendorAllocationEngine } from './vendor-allocation-engine';

export interface VendorPaymentInput {
  voucher_no: string;
  supplier_id: number;
  payment_date?: string;
  payment_mode: 'Cash' | 'Bank' | 'Check' | 'Transfer';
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
  is_advance?: boolean;
}

export class VendorPaymentService {
  static async createVendorPayment(input: VendorPaymentInput) {
    const db = await getDb();
    const tenant_id = input.tenant_id || '00000000-0000-0000-0000-000000000001';
    const legal_company_id = input.legal_company_id || 1;
    const branch_id = input.branch_id || 1;
    const fiscal_year_id = input.fiscal_year_id || 1;

    if (input.amount <= 0) {
      throw new Error('INVALID_PAYMENT_AMOUNT: Vendor payment amount must be greater than zero.');
    }

    // Verify Vendor exists
    const vendors = (await db.query(
      `SELECT id, name FROM suppliers WHERE id = ? AND tenant_id = ?`,
      [input.supplier_id, tenant_id]
    )) as any[];
    if (!vendors || vendors.length === 0) {
      throw new Error(`VENDOR_NOT_FOUND: Supplier ${input.supplier_id} not found or tenant unauthorized.`);
    }
    const vendorName = vendors[0].name;

    const discountAmount = input.discount_amount || 0;
    const totalApRelief = Number(input.amount) + discountAmount;

    // Resolve Account Mappings
    let paymentMappingKey = 'CASHBOX';
    if (input.payment_mode === 'Bank' || input.payment_mode === 'Transfer') {
      paymentMappingKey = 'BANK';
    } else if (input.payment_mode === 'Check') {
      paymentMappingKey = 'CHECKS_PAYABLE';
    }

    const payAcc = await AccountMappingService.getAccountMapping({
      tenantId: tenant_id,
      legalCompanyId: legal_company_id,
      mappingKey: paymentMappingKey
    });

    const apAccKey = input.is_advance ? 'VENDOR_ADVANCES' : 'ACCOUNTS_PAYABLE_CONTROL';
    const apAcc = await AccountMappingService.getAccountMapping({
      tenantId: tenant_id,
      legalCompanyId: legal_company_id,
      mappingKey: apAccKey
    });

    // 1. Create Payment Voucher Record
    const voucherRes = await db.query(
      `INSERT INTO payment_vouchers (
        voucher_no, company_id, voucher_date, payment_type, beneficiary_name, amount,
        payment_mode, reference_no, status, notes, created_by, tenant_id, legal_company_id, branch_id, fiscal_year_id
      ) VALUES (?, 1, ?, 'SupplierPayment', ?, ?, ?, ?, 'Approved', ?, ?, ?, ?, ?, ?)
      RETURNING id, voucher_no, amount`,
      [
        input.voucher_no,
        input.payment_date || new Date().toISOString(),
        vendorName,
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

    const voucher = voucherRes[0] as any;

    // 2. Perform Allocations if bills provided
    let unappliedAmount = totalApRelief;
    if (input.allocated_bill_ids && input.allocated_bill_ids.length > 0) {
      for (const billId of input.allocated_bill_ids) {
        if (unappliedAmount <= 0) break;
        const bills = (await db.query(
          `SELECT invoice_id, remaining_amount FROM purchase_invoices WHERE invoice_id = ? AND tenant_id = ?`,
          [billId, tenant_id]
        )) as any[];
        if (bills && bills.length > 0) {
          const openBal = Number(bills[0].remaining_amount);
          const allocAmount = Math.min(openBal, unappliedAmount);
          if (allocAmount > 0) {
            await VendorAllocationEngine.allocatePaymentToBill({
              tenantId: tenant_id,
              legalCompanyId: legal_company_id,
              branchId: branch_id,
              paymentId: voucher.id,
              billId: billId,
              amountApplied: allocAmount,
              allocationDate: input.payment_date,
              createdBy: input.created_by
            });
            unappliedAmount -= allocAmount;
          }
        }
      }
    }

    // 3. Post Authoritative GL Journal Entry
    // Debit AP Control / Vendor Advance (apAcc)
    // Credit Cash / Bank / Checks Payable (payAcc)
    // Credit Purchase Discount if applicable
    const lines = [
      {
        accountId: apAcc.accountId,
        accountCode: apAcc.accountCode,
        debit: totalApRelief,
        credit: 0,
        notes: `${input.is_advance ? 'Vendor Advance' : 'Accounts Payable Settlement'} - ${voucher.voucher_no}`
      },
      {
        accountId: payAcc.accountId,
        accountCode: payAcc.accountCode,
        debit: 0,
        credit: Number(input.amount),
        notes: `Vendor Disbursement ${input.payment_mode} - ${voucher.voucher_no}`
      },
      ...(discountAmount > 0 ? [{
        accountId: 5102,
        accountCode: '5102',
        debit: 0,
        credit: discountAmount,
        notes: `Purchase Discount Earned - ${voucher.voucher_no}`
      }] : [])
    ];

    await JournalPostingService.postJournal({
      tenantId: tenant_id,
      legalCompanyId: legal_company_id,
      fiscalYearId: fiscal_year_id,
      entryDate: input.payment_date ? input.payment_date.slice(0, 10) : new Date().toISOString().slice(0, 10),
      refType: 'PaymentVoucher',
      refNo: String(voucher.id),
      description: `Vendor Disbursement ${voucher.voucher_no} (${vendorName})`,
      lines,
      userId: 1,
      username: input.created_by || 'system'
    });

    // 4. Update supplier current balance
    await db.execute(
      `UPDATE suppliers SET current_balance = COALESCE(current_balance, 0) - ? WHERE id = ? AND tenant_id = ?`,
      [totalApRelief, input.supplier_id, tenant_id]
    );

    return voucher;
  }
}
