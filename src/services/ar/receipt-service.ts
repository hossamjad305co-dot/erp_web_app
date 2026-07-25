// src/services/ar/receipt-service.ts
// Authoritative Customer Receipt Service using Phase 8 Posting Engine

import { dbService } from '../db/index';
import { allocateReceiptInternal } from './allocation-engine';

export interface CreateReceiptParams {
  customerId: number;
  paymentMethod: 'cash' | 'bank' | 'check' | 'card' | 'transfer' | 'deposit' | 'advance' | 'unapplied';
  receiptDate?: string;
  valueDate?: string;
  amount: number;
  currency?: string;
  exchangeRate?: number;
  accountId?: number; // Cashbox or Bank GL account ID
  checkNumber?: string;
  bankName?: string;
  referenceNumber?: string;
  description?: string;
  notes?: string;
  idempotencyKey?: string;
  allocations?: Array<{
    invoiceId: number;
    amount: number;
  }>;
}

export interface AuthContext {
  tenantId: string;
  companyId: number;
  userId?: string | number;
  username?: string;
}

export class ReceiptService {
  /**
   * Creates and posts a customer receipt atomically through the Phase 8 posting engine.
   */
  static async createAndPostReceipt(ctx: AuthContext, params: CreateReceiptParams) {
    if (!params.customerId || params.customerId <= 0) {
      throw new Error('Valid customerId is required.');
    }
    if (!params.amount || params.amount <= 0) {
      throw new Error('Receipt amount must be greater than zero.');
    }

    const tenantId = ctx.tenantId;
    const companyId = ctx.companyId || 1;
    const currency = params.currency || 'ILS';
    const exchangeRate = params.exchangeRate || 1.0;
    const receiptDate = params.receiptDate ? new Date(params.receiptDate).toISOString() : new Date().toISOString();
    const baseAmount = Number((params.amount * exchangeRate).toFixed(2));

    // Check idempotency if key provided
    if (params.idempotencyKey) {
      const existing = await dbService.query<any>(
        'SELECT receipt_id, receipt_no, status FROM customer_receipts WHERE tenant_id = $1 AND idempotency_key = $2',
        [tenantId, params.idempotencyKey]
      );
      if (existing.length > 0) {
        return existing[0];
      }
    }

    // Resolve Account Mapping from Tenant Chart of Accounts Config
    let debitAccountId = params.accountId;
    if (!debitAccountId) {
      if (params.paymentMethod === 'cash') {
        const cashAcc = await dbService.query<any>(
          "SELECT account_id FROM accounts WHERE tenant_id = $1 AND (account_code = '1001' OR LOWER(account_type) LIKE '%cash%') ORDER BY account_id ASC LIMIT 1",
          [tenantId]
        );
        debitAccountId = cashAcc[0]?.account_id || 1001;
      } else {
        const bankAcc = await dbService.query<any>(
          "SELECT account_id FROM accounts WHERE tenant_id = $1 AND (account_code = '1002' OR LOWER(account_type) LIKE '%bank%') ORDER BY account_id ASC LIMIT 1",
          [tenantId]
        );
        debitAccountId = bankAcc[0]?.account_id || 1002;
      }
    }

    // Accounts Receivable GL Account from Tenant Config
    const arAcc = await dbService.query<any>(
      "SELECT account_id FROM accounts WHERE tenant_id = $1 AND (account_code IN ('1101', '1100') OR LOWER(account_type) LIKE '%receivable%') ORDER BY account_id ASC LIMIT 1",
      [tenantId]
    );
    const creditAccountId = arAcc[0]?.account_id || 1101;

    // Generate receipt number RC-{year}-{seq}
    const year = new Date(receiptDate).getFullYear();
    const seqRes = await dbService.query<any>(
      "SELECT COALESCE(MAX(receipt_id), 0) + 1 AS next_seq FROM customer_receipts WHERE tenant_id = $1",
      [tenantId]
    );
    const nextSeq = seqRes[0]?.next_seq || 1;
    const receiptNo = `RC-${year}-${String(nextSeq).padStart(5, '0')}`;

    // Execute atomic posting using dbService.runInTransaction
    const result = await dbService.runInTransaction(async (client: any) => {
      // 1. Post Journal Entry via sp_post_journal_entry
      const journalRes = await client.query(
        `SELECT sp_post_journal_entry($1, $2, $3, $4, $5, $6, $7, $8) AS entry_id`,
        [
          tenantId,
          companyId,
          receiptDate.split('T')[0],
          `Customer Receipt ${receiptNo}`,
          currency,
          exchangeRate,
          JSON.stringify([
            {
              account_id: debitAccountId,
              debit: baseAmount,
              credit: 0,
              description: `Receipt ${receiptNo} - ${params.paymentMethod}`
            },
            {
              account_id: creditAccountId,
              debit: 0,
              credit: baseAmount,
              description: `Receipt ${receiptNo} - Customer #${params.customerId}`
            }
          ]),
          `RC-${receiptNo}`
        ]
      );
      const journalEntryId = journalRes.rows[0].entry_id;

      // 2. Insert into customer_receipts
      const insertRes = await client.query(
        `INSERT INTO customer_receipts (
          tenant_id, company_id, receipt_no, customer_id, receipt_date, value_date,
          payment_method, account_id, check_number, bank_name, reference_number,
          currency, exchange_rate, amount, base_amount, applied_amount, unapplied_amount,
          status, journal_entry_id, description, notes, idempotency_key, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 0.00, $14, 'posted', $16, $17, $18, $19, $20)
        RETURNING *`,
        [
          tenantId,
          companyId,
          receiptNo,
          params.customerId,
          receiptDate,
          params.valueDate || receiptDate,
          params.paymentMethod,
          debitAccountId,
          params.checkNumber || null,
          params.bankName || null,
          params.referenceNumber || null,
          currency,
          exchangeRate,
          params.amount,
          baseAmount,
          journalEntryId,
          params.description || `Customer receipt ${receiptNo}`,
          params.notes || null,
          params.idempotencyKey || null,
          ctx.username || 'system'
        ]
      );

      const receipt = insertRes.rows[0];

      // 3. Process allocations if provided
      if (params.allocations && params.allocations.length > 0) {
        await allocateReceiptInternal(client, ctx, receipt.receipt_id, params.allocations);
      }

      // 4. Update customer current balance
      await client.query(
        `UPDATE customers SET current_balance = COALESCE(current_balance, 0) - $1 WHERE tenant_id = $2 AND id = $3`,
        [baseAmount, tenantId, params.customerId]
      );

      // 5. Audit event
      await client.query(
        `INSERT INTO audit_events (tenant_id, event_type, entity_type, entity_id, payload, created_by)
         VALUES ($1, 'RECEIPT_CREATED', 'customer_receipts', $2, $3, $4)`,
        [tenantId, String(receipt.receipt_id), JSON.stringify(receipt), ctx.username || 'system']
      );

      return receipt;
    });

    return result;
  }

  static async getReceipts(ctx: AuthContext, filters: { customerId?: number; status?: string; limit?: number }) {
    let sql = 'SELECT r.*, c.name as customer_name, c.code as customer_code FROM customer_receipts r JOIN customers c ON r.customer_id = c.id WHERE r.tenant_id = $1';
    const params: any[] = [ctx.tenantId];

    if (filters.customerId) {
      params.push(filters.customerId);
      sql += ` AND r.customer_id = $${params.length}`;
    }
    if (filters.status) {
      params.push(filters.status);
      sql += ` AND r.status = $${params.length}`;
    }

    sql += ' ORDER BY r.receipt_date DESC';
    if (filters.limit) {
      params.push(filters.limit);
      sql += ` LIMIT $${params.length}`;
    }

    const res = await dbService.query<any>(sql, params);
    return res;
  }

  static async getReceiptById(ctx: AuthContext, receiptId: number) {
    const res = await dbService.query<any>(
      `SELECT r.*, c.name as customer_name, c.code as customer_code 
       FROM customer_receipts r 
       JOIN customers c ON r.customer_id = c.id 
       WHERE r.tenant_id = $1 AND r.receipt_id = $2`,
      [ctx.tenantId, receiptId]
    );
    return res[0] || null;
  }
}
