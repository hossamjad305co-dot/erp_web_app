// src/services/ap/vendor-refund-service.ts
// Phase 13 Vendor Refunds, Payment Reversals & Bounced Checks Engine

import { getDb } from '../db';
import { JournalPostingService } from '../journal-posting-service';
import { AccountMappingService } from './account-mapping-service';
import { VendorAllocationEngine } from './vendor-allocation-engine';

export interface RefundInput {
  tenantId: string;
  legalCompanyId: number;
  branchId?: number;
  vendorId: number;
  paymentId?: number;
  refundNumber: string;
  refundDate?: string;
  amount: number;
  currency?: string;
  paymentMethod: 'Cash' | 'Bank' | 'Check';
  reason?: string;
  createdBy?: string;
}

export interface BouncedCheckInput {
  tenantId: string;
  legalCompanyId: number;
  paymentId: number;
  bounceDate?: string;
  penaltyFee?: number;
  reason?: string;
  createdBy?: string;
}

export class VendorRefundService {
  static async createVendorRefund(input: RefundInput) {
    const db = await getDb();
    const { tenantId, legalCompanyId, vendorId, amount } = input;

    if (amount <= 0) {
      throw new Error('INVALID_REFUND_AMOUNT: Refund amount must be greater than zero.');
    }

    // Resolve accounts
    const payAccKey = input.paymentMethod === 'Cash' ? 'CASHBOX' : (input.paymentMethod === 'Check' ? 'CHECKS_PAYABLE' : 'BANK');
    const cashBankAcc = await AccountMappingService.getAccountMapping({ tenantId, legalCompanyId, mappingKey: payAccKey });
    const apAcc = await AccountMappingService.getAccountMapping({ tenantId, legalCompanyId, mappingKey: 'ACCOUNTS_PAYABLE_CONTROL' });

    // 1. Insert vendor refund record
    const refundRes = await db.query(
      `INSERT INTO vendor_refunds (
        tenant_id, legal_company_id, branch_id, vendor_id, payment_id, refund_number,
        refund_date, amount, currency, payment_method, reason, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, NOW()), ?, ?, ?, ?, 'POSTED', ?)
      RETURNING id, refund_number, amount`,
      [
        tenantId,
        legalCompanyId,
        input.branchId || 1,
        vendorId,
        input.paymentId || null,
        input.refundNumber,
        input.refundDate || null,
        amount,
        input.currency || 'ILS',
        input.paymentMethod,
        input.reason || null,
        input.createdBy || 'system'
      ]
    );

    const refund = refundRes[0] as any;

    // 2. Post GL Entry for Vendor Refund:
    // Debit Cash/Bank (receipt of funds)
    // Credit Accounts Payable
    await JournalPostingService.postJournal({
      tenantId,
      legalCompanyId,
      fiscalYearId: 1,
      entryDate: input.refundDate ? input.refundDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
      refType: 'VendorRefund',
      refNo: String(refund.id),
      description: `Vendor Refund ${refund.refund_number}`,
      lines: [
        { accountId: cashBankAcc.accountId, accountCode: cashBankAcc.accountCode, debit: amount, credit: 0, notes: `Vendor Refund Receipt - ${refund.refund_number}` },
        { accountId: apAcc.accountId, accountCode: apAcc.accountCode, debit: 0, credit: amount, notes: `AP Restore Vendor Refund - ${refund.refund_number}` }
      ],
      userId: 1,
      username: input.createdBy || 'system'
    });

    // 3. Update vendor current balance
    await db.execute(
      `UPDATE suppliers SET current_balance = COALESCE(current_balance, 0) + ? WHERE id = ? AND tenant_id = ?`,
      [amount, vendorId, tenantId]
    );

    return refund;
  }

  static async reverseVendorPayment(paymentId: number, tenantId: string, reversedBy: string, reason?: string) {
    const db = await getDb();

    // 1. Fetch Payment Voucher
    const payments = await db.query(
      `SELECT id, voucher_no, amount, status, beneficiary_name, legal_company_id, tenant_id FROM payment_vouchers WHERE id = ? AND tenant_id = ?`,
      [paymentId, tenantId]
    );

    if (!payments || payments.length === 0) {
      throw new Error(`PAYMENT_NOT_FOUND: Payment voucher ${paymentId} not found or tenant unauthorized.`);
    }

    const pay = payments[0] as any;
    if (pay.status === 'VOID' || pay.status === 'REVERSED') {
      throw new Error(`PAYMENT_ALREADY_REVERSED: Payment voucher ${paymentId} is already reversed or voided.`);
    }

    // 2. Reverse active allocations
    const allocs = (await db.query(
      `SELECT id FROM vendor_payment_allocations WHERE payment_id = ? AND tenant_id = ? AND reversal_id IS NULL`,
      [paymentId, tenantId]
    )) as any[];

    for (const a of allocs) {
      await VendorAllocationEngine.reverseAllocation(a.id, tenantId, reversedBy);
    }

    // 3. Reverse GL Entry
    const jEntries = (await db.query(
      `SELECT id FROM journal_entries WHERE ref_type = 'PaymentVoucher' AND ref_no = ? AND tenant_id = ?`,
      [String(paymentId), tenantId]
    )) as any[];

    if (jEntries && jEntries.length > 0) {
      for (const je of jEntries) {
        await JournalPostingService.reverseJournal(
          tenantId,
          pay.legal_company_id || 1,
          je.id,
          1,
          reversedBy,
          new Date().toISOString()
        );
      }
    }

    // 4. Update Payment Status to VOID / REVERSED
    await db.execute(
      `UPDATE payment_vouchers SET status = 'REVERSED', notes = COALESCE(notes, '') || ? WHERE id = ?`,
      [` [REVERSED by ${reversedBy}: ${reason || 'Reversal'}]`, paymentId]
    );

    return { success: true, paymentId, status: 'REVERSED' };
  }

  static async handleBouncedCheck(input: BouncedCheckInput) {
    const db = await getDb();
    const { tenantId, legalCompanyId, paymentId, penaltyFee = 0 } = input;

    // 1. Reverse the payment voucher and its bill allocations
    await VendorRefundService.reverseVendorPayment(paymentId, tenantId, input.createdBy || 'system', `Bounced Check: ${input.reason || ''}`);

    // 2. Insert Bounced Check Record
    const bRes = await db.query(
      `INSERT INTO bounced_vendor_checks (
        tenant_id, legal_company_id, payment_id, bounce_date, penalty_fee, reason, created_by
      ) VALUES (?, ?, ?, COALESCE(?, NOW()), ?, ?, ?)
      RETURNING id`,
      [
        tenantId,
        legalCompanyId,
        paymentId,
        input.bounceDate || null,
        penaltyFee,
        input.reason || null,
        input.createdBy || 'system'
      ]
    );

    const bouncedId = (bRes as any[])[0].id;

    // 3. Post Bank Penalty Fee GL Entry if applicable
    if (penaltyFee > 0) {
      const bankFeeAcc = await AccountMappingService.getAccountMapping({ tenantId, legalCompanyId, mappingKey: 'BANK_CHARGES_EXPENSE' });
      const bankAcc = await AccountMappingService.getAccountMapping({ tenantId, legalCompanyId, mappingKey: 'BANK' });

      await JournalPostingService.postJournal({
        tenantId,
        legalCompanyId,
        fiscalYearId: 1,
        entryDate: new Date().toISOString().slice(0, 10),
        refType: 'BouncedCheckFee',
        refNo: String(bouncedId),
        description: `Bounced Check Bank Charge`,
        lines: [
          { accountId: bankFeeAcc.accountId, accountCode: bankFeeAcc.accountCode, debit: penaltyFee, credit: 0, notes: `Bank Penalty Fee for Bounced Check` },
          { accountId: bankAcc.accountId, accountCode: bankAcc.accountCode, debit: 0, credit: penaltyFee, notes: `Bank Fee Payment` }
        ],
        userId: 1,
        username: input.createdBy || 'system'
      });
    }

    return { success: true, bouncedCheckId: bouncedId };
  }
}
