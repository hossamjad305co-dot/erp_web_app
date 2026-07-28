// src/services/ap/vendor-allocation-engine.ts
// Phase 13 Vendor Payment Allocation Engine

import { getDb } from '../db';
import { AccountMappingService } from './account-mapping-service';

export interface AllocationInput {
  tenantId: string;
  legalCompanyId: number;
  branchId?: number;
  paymentId: number;
  billId: number;
  amountApplied: number;
  allocationDate?: string;
  correlationId?: string;
  createdBy?: string;
}

export class VendorAllocationEngine {
  static async allocatePaymentToBill(input: AllocationInput) {
    const db = await getDb();
    const { tenantId, legalCompanyId, paymentId, billId, amountApplied } = input;

    if (amountApplied <= 0) {
      throw new Error('INVALID_ALLOCATION_AMOUNT: Allocation amount must be greater than zero.');
    }

    // 1. Verify Payment Voucher existence and scope
    const payments = await db.query(
      `SELECT id, amount, voucher_no, payment_type, beneficiary_name FROM payment_vouchers WHERE id = ? AND tenant_id = ?`,
      [paymentId, tenantId]
    );
    if (!payments || payments.length === 0) {
      throw new Error(`PAYMENT_NOT_FOUND: Vendor payment voucher ${paymentId} not found or tenant unauthorized.`);
    }

    // 2. Lock Purchase Invoice row and check remaining balance
    const bills = await db.query(
      `SELECT invoice_id, grand_total, paid_amount, remaining_amount, payment_status, currency FROM purchase_invoices WHERE invoice_id = ? AND tenant_id = ? FOR UPDATE`,
      [billId, tenantId]
    );
    if (!bills || bills.length === 0) {
      throw new Error(`BILL_NOT_FOUND: Purchase bill ${billId} not found or tenant unauthorized.`);
    }

    const bill = bills[0] as any;
    const remainingBal = Number(bill.remaining_amount);

    if (amountApplied > remainingBal + 0.0001) {
      throw new Error(`OVER_ALLOCATION_REJECTED: Amount applied (${amountApplied}) exceeds bill remaining balance (${remainingBal}).`);
    }

    // 3. Create Allocation Record
    const allocRes = await db.query(
      `INSERT INTO vendor_payment_allocations (
        tenant_id, legal_company_id, branch_id, payment_id, bill_id, amount_applied,
        transaction_currency_amount, base_currency_amount, exchange_rate, allocation_date, correlation_id, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1.0, COALESCE(?, NOW()), ?, ?)
      RETURNING id, payment_id, bill_id, amount_applied`,
      [
        tenantId,
        legalCompanyId,
        input.branchId || 1,
        paymentId,
        billId,
        amountApplied,
        amountApplied,
        amountApplied,
        input.allocationDate || null,
        input.correlationId || `ALLOC-${Date.now()}`,
        input.createdBy || 'system'
      ]
    );

    // 4. Update Bill paid_amount, remaining_amount, and payment_status
    const newPaid = Number(bill.paid_amount) + amountApplied;
    const newRemaining = Math.max(0, remainingBal - amountApplied);
    const newStatus = newRemaining <= 0.001 ? 'Paid' : 'Partially Paid';

    await db.execute(
      `UPDATE purchase_invoices SET paid_amount = ?, remaining_amount = ?, payment_status = ?, updated_at = CURRENT_TIMESTAMP WHERE invoice_id = ?`,
      [newPaid, newRemaining, newStatus, billId]
    );

    return allocRes[0];
  }

  static async reverseAllocation(allocationId: string, tenantId: string, reversedBy: string) {
    const db = await getDb();

    const allocs = await db.query(
      `SELECT id, payment_id, bill_id, amount_applied, reversal_id FROM vendor_payment_allocations WHERE id = ? AND tenant_id = ?`,
      [allocationId, tenantId]
    );

    if (!allocs || allocs.length === 0) {
      throw new Error(`ALLOCATION_NOT_FOUND: Allocation ${allocationId} not found or tenant unauthorized.`);
    }

    const alloc = allocs[0] as any;
    if (alloc.reversal_id) {
      throw new Error(`ALLOCATION_ALREADY_REVERSED: Allocation ${allocationId} has already been reversed.`);
    }

    // Lock bill row
    const bills = await db.query(
      `SELECT invoice_id, grand_total, paid_amount, remaining_amount FROM purchase_invoices WHERE invoice_id = ? AND tenant_id = ? FOR UPDATE`,
      [alloc.bill_id, tenantId]
    );

    if (bills && bills.length > 0) {
      const bill = bills[0] as any;
      const amountToRestore = Number(alloc.amount_applied);
      const newPaid = Math.max(0, Number(bill.paid_amount) - amountToRestore);
      const newRemaining = Number(bill.remaining_amount) + amountToRestore;
      const newStatus = newPaid <= 0.001 ? 'Unpaid' : 'Partially Paid';

      await db.execute(
        `UPDATE purchase_invoices SET paid_amount = ?, remaining_amount = ?, payment_status = ?, updated_at = CURRENT_TIMESTAMP WHERE invoice_id = ?`,
        [newPaid, newRemaining, newStatus, alloc.bill_id]
      );
    }

    // Mark allocation reversed
    const reversalUuid = '00000000-0000-0000-0000-' + String(Date.now()).slice(-12);
    await db.execute(
      `UPDATE vendor_payment_allocations SET reversal_id = ? WHERE id = ?`,
      [reversalUuid, allocationId]
    );

    return { success: true, allocationId, reversedBy };
  }
}
