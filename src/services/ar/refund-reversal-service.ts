// src/services/ar/refund-reversal-service.ts
// Authoritative Customer Refund, Receipt Reversal & Bounced Payment Service

import { dbService } from '../db/index';

export interface AuthContext {
  tenantId: string;
  companyId: number;
  userId?: string | number;
  username?: string;
}

export class RefundReversalService {
  /**
   * Reverses a posted receipt using the Phase 8 sp_reverse_journal_entry procedure.
   */
  static async reverseReceipt(ctx: AuthContext, receiptId: number, reason: string) {
    return await dbService.runInTransaction(async (client: any) => {
      const tenantId = ctx.tenantId;

      // Lock receipt FOR UPDATE
      const receiptRes = await client.query(
        'SELECT * FROM customer_receipts WHERE tenant_id = $1 AND receipt_id = $2 FOR UPDATE',
        [tenantId, receiptId]
      );

      if (receiptRes.rows.length === 0) {
        throw new Error(`Receipt #${receiptId} not found.`);
      }

      const receipt = receiptRes.rows[0];
      if (receipt.status === 'reversed') {
        throw new Error(`Receipt #${receiptId} is already reversed.`);
      }

      // Reverse all active allocations first
      const allocsRes = await client.query(
        'SELECT allocation_id, invoice_id, applied_amount FROM receipt_allocations WHERE tenant_id = $1 AND receipt_id = $2 AND status = \'active\' FOR UPDATE',
        [tenantId, receiptId]
      );

      for (const alloc of allocsRes.rows) {
        const appliedAmt = Number(alloc.applied_amount);
        // Lock invoice and restore balance
        const invRes = await client.query(
          'SELECT paid_amount, remaining_amount FROM sales_invoices WHERE tenant_id = $1 AND invoice_id = $2 FOR UPDATE',
          [tenantId, alloc.invoice_id]
        );
        if (invRes.rows.length > 0) {
          const inv = invRes.rows[0];
          const newPaid = Math.max(0, Number((Number(inv.paid_amount) - appliedAmt).toFixed(2)));
          const newRemaining = Number((Number(inv.remaining_amount) + appliedAmt).toFixed(2));
          const newStatus = newPaid <= 0.001 ? 'Unpaid' : 'Partially Paid';

          await client.query(
            `UPDATE sales_invoices 
             SET paid_amount = $1, remaining_amount = $2, payment_status = $3, updated_at = CURRENT_TIMESTAMP 
             WHERE tenant_id = $4 AND invoice_id = $5`,
            [newPaid, newRemaining, newStatus, tenantId, alloc.invoice_id]
          );
        }

        await client.query(
          `UPDATE receipt_allocations 
           SET status = 'reversed', updated_at = CURRENT_TIMESTAMP 
           WHERE tenant_id = $1 AND allocation_id = $2`,
          [tenantId, alloc.allocation_id]
        );
      }

      // Reverse Journal Entry using Phase 8 sp_reverse_journal_entry
      let reversalJournalId = null;
      if (receipt.journal_entry_id) {
        const revJournalRes = await client.query(
          `SELECT sp_reverse_journal_entry($1, $2, $3, $4) AS entry_id`,
          [
            tenantId,
            receipt.journal_entry_id,
            new Date().toISOString().split('T')[0],
            `Reversal of Receipt ${receipt.receipt_no}: ${reason}`
          ]
        );
        reversalJournalId = revJournalRes.rows[0]?.entry_id;
      }

      // Update customer_receipts status
      await client.query(
        `UPDATE customer_receipts 
         SET status = 'reversed', applied_amount = 0.00, unapplied_amount = 0.00,
             reversal_journal_entry_id = $1, notes = COALESCE(notes, '') || $2, updated_at = CURRENT_TIMESTAMP 
         WHERE tenant_id = $3 AND receipt_id = $4`,
        [reversalJournalId, ` [Reversed: ${reason}]`, tenantId, receiptId]
      );

      // Restore customer current balance
      await client.query(
        `UPDATE customers 
         SET current_balance = COALESCE(current_balance, 0) + $1 
         WHERE tenant_id = $2 AND id = $3`,
        [Number(receipt.base_amount), tenantId, receipt.customer_id]
      );

      // Record Audit
      await client.query(
        `INSERT INTO audit_events (tenant_id, event_type, entity_type, entity_id, payload, created_by)
         VALUES ($1, 'RECEIPT_REVERSED', 'customer_receipts', $2, $3, $4)`,
        [tenantId, String(receiptId), JSON.stringify({ receiptId, reason, reversalJournalId }), ctx.username || 'system']
      );

      return { receiptId, status: 'reversed', reversalJournalId };
    });
  }

  /**
   * Processes a customer refund against unapplied receipt or customer credit.
   */
  static async processCustomerRefund(ctx: AuthContext, params: {
    receiptId?: number;
    customerId: number;
    amount: number;
    paymentMethod: 'cash' | 'bank' | 'transfer' | 'check';
    accountId?: number;
    reason?: string;
  }) {
    return await dbService.runInTransaction(async (client: any) => {
      const tenantId = ctx.tenantId;
      const companyId = ctx.companyId || 1;

      if (!params.amount || params.amount <= 0) {
        throw new Error('Refund amount must be greater than zero.');
      }

      // If receiptId provided, verify unapplied balance
      let receipt = null;
      if (params.receiptId) {
        const receiptRes = await client.query(
          'SELECT * FROM customer_receipts WHERE tenant_id = $1 AND receipt_id = $2 FOR UPDATE',
          [tenantId, params.receiptId]
        );
        if (receiptRes.rows.length === 0) {
          throw new Error(`Receipt #${params.receiptId} not found.`);
        }
        receipt = receiptRes.rows[0];
        if (Number(receipt.unapplied_amount) < params.amount - 0.001) {
          throw new Error(`Refund amount (${params.amount}) exceeds unapplied receipt balance (${receipt.unapplied_amount}).`);
        }
      }

      // Resolve GL Account IDs
      const creditAccountId = params.accountId || (params.paymentMethod === 'cash' ? 1001 : 1002);
      const arAcc = await client.query("SELECT account_id FROM accounts WHERE tenant_id = $1 AND (account_code IN ('1101', '1100') OR LOWER(account_type) LIKE '%receivable%') ORDER BY account_id ASC LIMIT 1", [tenantId]);
      const debitAccountId = arAcc.rows[0]?.account_id || 1101;

      // Generate refund number RF-{year}-{seq}
      const year = new Date().getFullYear();
      const seqRes = await client.query(
        "SELECT COALESCE(MAX(refund_id), 0) + 1 AS next_seq FROM customer_refunds WHERE tenant_id = $1",
        [tenantId]
      );
      const nextSeq = seqRes.rows[0].next_seq;
      const refundNo = `RF-${year}-${String(nextSeq).padStart(5, '0')}`;

      // Post Journal Entry via sp_post_journal_entry (Debit AR 1101, Credit Cash/Bank)
      const journalRes = await client.query(
        `SELECT sp_post_journal_entry($1, $2, $3, $4, $5, $6, $7, $8) AS entry_id`,
        [
          tenantId,
          companyId,
          new Date().toISOString().split('T')[0],
          `Customer Refund ${refundNo}`,
          'ILS',
          1.0,
          JSON.stringify([
            {
              account_id: debitAccountId,
              debit: params.amount,
              credit: 0,
              description: `Customer Refund ${refundNo} - Customer #${params.customerId}`
            },
            {
              account_id: creditAccountId,
              debit: 0,
              credit: params.amount,
              description: `Refund payout ${refundNo} - ${params.paymentMethod}`
            }
          ]),
          `RF-${refundNo}`
        ]
      );
      const journalEntryId = journalRes.rows[0].entry_id;

      // Insert customer_refunds record
      const refundRes = await client.query(
        `INSERT INTO customer_refunds (
          tenant_id, company_id, receipt_id, customer_id, refund_no, refund_date,
          payment_method, account_id, currency, exchange_rate, amount, base_amount,
          reason, status, journal_entry_id, created_by
        ) VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP, $6, $7, 'ILS', 1.0, $8, $8, $9, 'posted', $10, $11)
        RETURNING *`,
        [
          tenantId,
          companyId,
          params.receiptId || null,
          params.customerId,
          refundNo,
          params.paymentMethod,
          creditAccountId,
          params.amount,
          params.reason || 'Customer Refund',
          journalEntryId,
          ctx.username || 'system'
        ]
      );

      // Update receipt unapplied balance if applicable
      if (receipt) {
        const newUnapplied = Number((Number(receipt.unapplied_amount) - params.amount).toFixed(2));
        await client.query(
          `UPDATE customer_receipts 
           SET unapplied_amount = $1, status = (CASE WHEN $1 <= 0 THEN 'refunded' ELSE status END), updated_at = CURRENT_TIMESTAMP 
           WHERE tenant_id = $2 AND receipt_id = $3`,
          [newUnapplied, tenantId, params.receiptId]
        );
      }

      // Update customer balance (increases customer debit balance)
      await client.query(
        `UPDATE customers 
         SET current_balance = COALESCE(current_balance, 0) + $1 
         WHERE tenant_id = $2 AND id = $3`,
        [params.amount, tenantId, params.customerId]
      );

      return refundRes.rows[0];
    });
  }

  /**
   * Processes a bounced payment/check by reversing receipt and posting optional bank fee.
   */
  static async processBouncedPayment(ctx: AuthContext, params: {
    receiptId: number;
    bouncedReason: string;
    bankChargeAmount?: number;
  }) {
    return await dbService.runInTransaction(async (client: any) => {
      const tenantId = ctx.tenantId;
      const bankCharge = params.bankChargeAmount || 0.0;

      // 1. Reverse original receipt
      const receiptRes = await client.query(
        'SELECT * FROM customer_receipts WHERE tenant_id = $1 AND receipt_id = $2 FOR UPDATE',
        [tenantId, params.receiptId]
      );
      if (receiptRes.rows.length === 0) {
        throw new Error(`Receipt #${params.receiptId} not found.`);
      }

      const receipt = receiptRes.rows[0];

      // Reverse receipt allocations and journal
      await RefundReversalService.reverseReceipt(ctx, params.receiptId, `Bounced Check/Payment: ${params.bouncedReason}`);

      // 2. If bank charge > 0, post bank charge journal (Debit Expense 5100 / Bank Charges, Credit Bank 1002)
      let chargeJournalId = null;
      if (bankCharge > 0) {
        const expAcc = await client.query("SELECT account_id FROM accounts WHERE tenant_id = $1 AND account_code LIKE '5%' LIMIT 1", [tenantId]);
        const expenseAccountId = expAcc.rows[0]?.account_id || 5100;
        const bankAccountId = receipt.account_id || 1002;

        const chargeJournalRes = await client.query(
          `SELECT sp_post_journal_entry($1, $2, $3, $4, $5, $6, $7, $8) AS entry_id`,
          [
            tenantId,
            ctx.companyId || 1,
            new Date().toISOString().split('T')[0],
            `Bounced Payment Fee - Receipt ${receipt.receipt_no}`,
            'ILS',
            1.0,
            JSON.stringify([
              {
                account_id: expenseAccountId,
                debit: bankCharge,
                credit: 0,
                description: `Bank penalty fee for bounced check ${receipt.check_number || receipt.receipt_no}`
              },
              {
                account_id: bankAccountId,
                debit: 0,
                credit: bankCharge,
                description: `Bank charge deduction`
              }
            ]),
            `BOUNCE-FEE-${receipt.receipt_no}`
          ]
        );
        chargeJournalId = chargeJournalRes.rows[0]?.entry_id;
      }

      // Insert bounced_payments record
      const bouncedRes = await client.query(
        `INSERT INTO bounced_payments (
          tenant_id, company_id, receipt_id, customer_id, bounced_date,
          bounced_reason, bank_charge_amount, journal_entry_id, status, created_by
        ) VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP, $5, $6, $7, 'processed', $8)
        RETURNING *`,
        [
          tenantId,
          ctx.companyId || 1,
          params.receiptId,
          receipt.customer_id,
          params.bouncedReason,
          bankCharge,
          chargeJournalId,
          ctx.username || 'system'
        ]
      );

      // Update receipt status to 'bounced'
      await client.query(
        "UPDATE customer_receipts SET status = 'bounced' WHERE tenant_id = $1 AND receipt_id = $2",
        [tenantId, params.receiptId]
      );

      return bouncedRes.rows[0];
    });
  }
}
