// src/services/ar/receipt-service.ts
// Authoritative Customer Receipt Service with Idempotency & GL Posting

import { dbService } from '../db/index';
import { AccountMappingService } from '../accounting/account-mapping-service';

export interface AuthContext {
  tenantId: string;
  companyId: number;
  userId?: string | number;
  username?: string;
}

export interface CreateReceiptParams {
  receiptNo?: string;
  receiptDate: string;
  customerId: number;
  paymentMethod: 'cash' | 'bank' | 'transfer' | 'check' | 'card';
  accountId?: number;
  currency?: string;
  exchangeRate?: number;
  amount: number;
  checkNumber?: string;
  bankName?: string;
  referenceNo?: string;
  idempotencyKey?: string;
  notes?: string;
}

export class ReceiptService {
  /**
   * Creates and posts a customer receipt.
   */
  static async createReceipt(ctx: AuthContext, params: CreateReceiptParams) {
    const tenantId = ctx.tenantId;
    const companyId = ctx.companyId || 1;
    const currency = params.currency || 'ILS';
    const exchangeRate = Number(params.exchangeRate || 1.0);
    const receiptDate = params.receiptDate || new Date().toISOString().split('T')[0];

    // Idempotency Check
    if (params.idempotencyKey) {
      const existing = await dbService.query<any>(
        'SELECT * FROM customer_receipts WHERE tenant_id = $1 AND idempotency_key = $2',
        [tenantId, params.idempotencyKey]
      );
      if (existing.length > 0) {
        return existing[0];
      }
    }

    // Resolve Account Mapping via AccountMappingService
    let debitAccountId = params.accountId;
    if (!debitAccountId) {
      const mappingKey = params.paymentMethod === 'cash' ? 'CASHBOX' : 'BANK';
      try {
        debitAccountId = await AccountMappingService.resolveAccount(ctx, {
          mappingKey,
          currencyId: currency,
          asOfDate: receiptDate
        });
      } catch (_err: any) {
        // Fallback resolution for legacy seed databases without explicit tenant_account_mappings rows
        const accType = params.paymentMethod === 'cash' ? 'cash' : 'bank';
        const fallback = await dbService.query<any>(
          "SELECT account_id FROM accounts WHERE tenant_id = $1 AND (account_code IN ('1001', '1002') OR LOWER(account_type) LIKE $2) ORDER BY account_id ASC LIMIT 1",
          [tenantId, `%${accType}%`]
        );
        debitAccountId = fallback[0]?.account_id || (params.paymentMethod === 'cash' ? 1001 : 1002);
      }
    }

    let creditAccountId: number;
    try {
      creditAccountId = await AccountMappingService.resolveAccount(ctx, {
        mappingKey: 'ACCOUNTS_RECEIVABLE_CONTROL',
        currencyId: currency,
        asOfDate: receiptDate
      });
    } catch (_err: any) {
      const fallback = await dbService.query<any>(
        "SELECT account_id FROM accounts WHERE tenant_id = $1 AND (account_code IN ('1101', '1100', '1200') OR LOWER(account_type) LIKE '%receivable%') ORDER BY account_id ASC LIMIT 1",
        [tenantId]
      );
      creditAccountId = fallback[0]?.account_id || 1101;
    }

    // Generate receipt number RC-{year}-{seq}
    const year = new Date(receiptDate).getFullYear();
    const seqRes = await dbService.query<any>(
      "SELECT COALESCE(MAX(receipt_id), 0) + 1 AS next_seq FROM customer_receipts WHERE tenant_id = $1",
      [tenantId]
    );
    const nextSeq = seqRes[0].next_seq;
    const receiptNo = params.receiptNo || `RC-${year}-${String(nextSeq).padStart(5, '0')}`;

    const baseAmount = Number((params.amount * exchangeRate).toFixed(2));

    return await dbService.runInTransaction(async (client: any) => {
      // 1. Post Journal Entry via Phase 8 sp_post_journal_entry procedure
      const journalRes = await client.query(
        `SELECT sp_post_journal_entry($1, $2, $3, $4, $5, $6, $7, $8) AS entry_id`,
        [
          tenantId,
          companyId,
          receiptDate,
          `Customer Receipt ${receiptNo}`,
          currency,
          exchangeRate,
          JSON.stringify([
            {
              account_id: debitAccountId,
              debit: params.amount,
              credit: 0,
              description: `Receipt ${receiptNo} via ${params.paymentMethod}`
            },
            {
              account_id: creditAccountId,
              debit: 0,
              credit: params.amount,
              description: `Customer Receipt ${receiptNo} - Customer #${params.customerId}`
            }
          ]),
          `RC-${receiptNo}`
        ]
      );

      const journalEntryId = journalRes.rows[0]?.entry_id;

      // 2. Insert customer_receipts record
      const receiptRes = await client.query(
        `INSERT INTO customer_receipts (
          tenant_id, company_id, receipt_no, receipt_date, customer_id,
          payment_method, account_id, currency, exchange_rate, amount, base_amount,
          applied_amount, unapplied_amount, check_number, bank_name, reference_no,
          idempotency_key, status, journal_entry_id, notes, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 0.00, $10, $12, $13, $14, $15, 'posted', $16, $17, $18)
        RETURNING *`,
        [
          tenantId,
          companyId,
          receiptNo,
          receiptDate,
          params.customerId,
          params.paymentMethod,
          debitAccountId,
          currency,
          exchangeRate,
          params.amount,
          baseAmount,
          params.checkNumber || null,
          params.bankName || null,
          params.referenceNo || null,
          params.idempotencyKey || null,
          journalEntryId,
          params.notes || null,
          ctx.username || 'system'
        ]
      );

      // 3. Update customer current balance (Subtracts receipt amount from customer's debt)
      await client.query(
        `UPDATE customers 
         SET current_balance = COALESCE(current_balance, 0) - $1 
         WHERE tenant_id = $2 AND id = $3`,
        [baseAmount, tenantId, params.customerId]
      );

      // 4. Record Audit Event
      await client.query(
        `INSERT INTO audit_events (tenant_id, event_type, entity_type, entity_id, payload, created_by)
         VALUES ($1, 'RECEIPT_POSTED', 'customer_receipts', $2, $3, $4)`,
        [tenantId, String(receiptRes.rows[0].receipt_id), JSON.stringify({ receiptNo, amount: params.amount, journalEntryId }), ctx.username || 'system']
      );

      return receiptRes.rows[0];
    });
  }

  /**
   * Retrieves receipts with filtering.
   */
  static async getReceipts(ctx: AuthContext, filters: { customerId?: number; status?: string }) {
    const tenantId = ctx.tenantId;

    let sql = `
      SELECT r.*, c.name as customer_name, c.code as customer_code 
      FROM customer_receipts r
      JOIN customers c ON r.customer_id = c.id
      WHERE r.tenant_id = $1
    `;
    const params: any[] = [tenantId];

    if (filters.customerId) {
      params.push(filters.customerId);
      sql += ` AND r.customer_id = $${params.length}`;
    }
    if (filters.status) {
      params.push(filters.status);
      sql += ` AND r.status = $${params.length}`;
    }

    sql += ' ORDER BY r.receipt_date DESC, r.receipt_id DESC';

    const rows = await dbService.query<any>(sql, params);
    return rows;
  }
}
