// src/services/opening-balance-service.ts
import { PoolClient } from 'pg';

export interface OpeningBalanceRowInput {
  accountCode: string;
  currency?: string;
  exchangeRate?: number;
  debitAmount?: number;
  creditAmount?: number;
  costCenterId?: number;
  notes?: string;
}

export class OpeningBalanceService {
  /**
   * Creates an opening balance staging batch with idempotency key enforcement.
   */
  static async createBatch(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    fiscalYearId: number,
    openingDate: Date | string,
    batchNumber: string,
    idempotencyKey?: string
  ) {
    if (idempotencyKey) {
      const existing = await client.query(
        `SELECT id, batch_number, status, total_debits, total_credits FROM opening_balance_batches WHERE idempotency_key = $1`,
        [idempotencyKey]
      );
      if (existing.rows.length > 0) {
        throw new Error(`OPENING_BALANCE_DUPLICATE: Opening balance batch with idempotency key '${idempotencyKey}' already exists.`);
      }
    }

    const opDate = new Date(openingDate).toISOString().split('T')[0];

    const res = await client.query(
      `INSERT INTO opening_balance_batches (
        tenant_id, legal_company_id, fiscal_year_id, opening_date, batch_number, idempotency_key, status
      ) VALUES ($1, $2, $3, $4, $5, $6, 'Staged')
      RETURNING id, tenant_id, legal_company_id, fiscal_year_id, opening_date, batch_number, idempotency_key, status`,
      [tenantId, legalCompanyId, fiscalYearId, opDate, batchNumber, idempotencyKey || null]
    );

    return res.rows[0];
  }

  /**
   * Adds staged rows to opening balance batch.
   */
  static async addRows(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    batchId: string,
    rows: OpeningBalanceRowInput[]
  ) {
    let batchDebits = 0;
    let batchCredits = 0;

    for (const r of rows) {
      // Resolve account
      const accRes = await client.query(
        `SELECT account_id, account_code, status FROM accounts
         WHERE tenant_id = $1 AND legal_company_id = $2 AND account_code = $3`,
        [tenantId, legalCompanyId, r.accountCode]
      );

      if (accRes.rows.length === 0) {
        throw new Error(`ACCOUNT_NOT_FOUND: Opening balance account '${r.accountCode}' not found for this company.`);
      }

      const acc = accRes.rows[0];
      const dr = r.debitAmount || 0;
      const cr = r.creditAmount || 0;
      batchDebits += dr;
      batchCredits += cr;

      await client.query(
        `INSERT INTO opening_balance_rows (
          batch_id, tenant_id, account_id, account_code, currency, exchange_rate, debit_amount, credit_amount, cost_center_id, notes, validation_status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'Valid')`,
        [
          batchId,
          tenantId,
          acc.account_id,
          acc.account_code,
          r.currency || 'ILS',
          r.exchangeRate || 1.0,
          dr,
          cr,
          r.costCenterId || null,
          r.notes || null
        ]
      );
    }

    // Update batch totals
    await client.query(
      `UPDATE opening_balance_batches
       SET total_debits = $1, total_credits = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
      [batchDebits, batchCredits, batchId]
    );
  }

  /**
   * Validates debit/credit balance equality & previews batch.
   */
  static async validateAndPreviewBatch(
    client: PoolClient,
    tenantId: string,
    batchId: string
  ) {
    const batchRes = await client.query(
      `SELECT id, total_debits, total_credits, status FROM opening_balance_batches WHERE id = $1 AND tenant_id = $2`,
      [batchId, tenantId]
    );

    if (batchRes.rows.length === 0) {
      throw new Error(`OPENING_BALANCE_BATCH_NOT_FOUND: Batch '${batchId}' not found.`);
    }

    const batch = batchRes.rows[0];
    const diff = Math.abs(parseFloat(batch.total_debits) - parseFloat(batch.total_credits));

    if (diff > 0.0001) {
      await client.query(`UPDATE opening_balance_batches SET status = 'Rejected' WHERE id = $1`, [batchId]);
      throw new Error(`OPENING_BALANCE_UNBALANCED: Debits (${batch.total_debits}) and Credits (${batch.total_credits}) do not balance (Diff: ${diff}).`);
    }

    await client.query(`UPDATE opening_balance_batches SET status = 'Validated' WHERE id = $1`, [batchId]);

    const rowsRes = await client.query(
      `SELECT id, account_code, debit_amount, credit_amount, currency, validation_status
       FROM opening_balance_rows WHERE batch_id = $1 ORDER BY account_code ASC`,
      [batchId]
    );

    return {
      batchId: batch.id,
      totalDebits: parseFloat(batch.total_debits),
      totalCredits: parseFloat(batch.total_credits),
      balanced: true,
      status: 'Validated',
      rowCount: rowsRes.rows.length,
      previewRows: rowsRes.rows
    };
  }

  /**
   * Approves batch.
   */
  static async approveBatch(
    client: PoolClient,
    tenantId: string,
    batchId: string,
    approverUserId: string
  ) {
    const res = await client.query(
      `UPDATE opening_balance_batches
       SET status = 'Approved', approved_by_user_id = $1::uuid, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2 AND tenant_id = $3 AND status = 'Validated'
       RETURNING id, batch_number, status, approved_by_user_id`,
      [approverUserId, batchId, tenantId]
    );

    if (res.rows.length === 0) {
      throw new Error(`OPENING_BALANCE_NOT_APPROVED: Batch must be in 'Validated' state before approval.`);
    }

    return res.rows[0];
  }

  /**
   * Applies approved batch or records Phase 8 handoff state cleanly.
   */
  static async applyBatch(
    client: PoolClient,
    tenantId: string,
    batchId: string,
    applierUserId: string
  ) {
    const batchRes = await client.query(
      `SELECT id, status, total_debits, total_credits FROM opening_balance_batches WHERE id = $1 AND tenant_id = $2`,
      [batchId, tenantId]
    );

    if (batchRes.rows.length === 0) {
      throw new Error(`OPENING_BALANCE_BATCH_NOT_FOUND: Batch '${batchId}' not found.`);
    }

    if (batchRes.rows[0].status !== 'Approved') {
      throw new Error(`OPENING_BALANCE_APPLICATION_BLOCKED: Batch '${batchId}' is in status '${batchRes.rows[0].status}'. Only 'Approved' batches can be applied.`);
    }

    const res = await client.query(
      `UPDATE opening_balance_batches
       SET status = 'Applied', applied_by_user_id = $1::uuid, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2 AND tenant_id = $3
       RETURNING id, batch_number, status, applied_by_user_id`,
      [applierUserId, batchId, tenantId]
    );

    return res.rows[0];
  }
}
