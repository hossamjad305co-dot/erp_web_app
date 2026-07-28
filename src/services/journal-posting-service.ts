// src/services/journal-posting-service.ts
// Phase 8 Canonical Journal Posting Engine

import { executeQuery, getClient } from './db/postgres-service';
import crypto from 'crypto';

export interface JournalLineInput {
  accountId: number;
  accountCode: string;
  debit: number | string;
  credit: number | string;
  notes?: string;
  currencyCode?: string;
  exchangeRate?: number | string;
  costCenterId?: number;
  departmentId?: number;
  branchId?: number;
}

export interface PostJournalInput {
  tenantId: string;
  legalCompanyId: number;
  branchId?: number;
  fiscalYearId: number;
  entryDate: string; // ISO date string YYYY-MM-DD
  refType: string;
  refNo?: string;
  description: string;
  currencyCode?: string;
  exchangeRate?: number;
  lines: JournalLineInput[];
  userId: number;
  username: string;
  idempotencyKey?: string;
  journalType?: string; // Default 'JV'
  allowSoftLockOverride?: boolean;
}

export interface PostingResult {
  entryId: number;
  journalNumber: string;
  status: string;
  postedAt: string;
  totalDebit: string;
  totalCredit: string;
  replayed: boolean;
}

/**
 * Converts numeric/string financial values to exact integer micro-units (6 decimal places).
 */
export function toMicroUnits(val: number | string | undefined | null): bigint {
  if (val === undefined || val === null || val === '') return BigInt(0);
  const str = typeof val === 'number' ? val.toFixed(6) : String(val).trim();
  const parts = str.split('.');
  const whole = parts[0] ? BigInt(parts[0]) : BigInt(0);
  let fracStr = (parts[1] || '').padEnd(6, '0').slice(0, 6);
  const frac = BigInt(fracStr);
  const scale = BigInt(1000000);
  return whole < BigInt(0) ? whole * scale - frac : whole * scale + frac;
}

export function formatMicroUnits(micro: bigint): string {
  const isNegative = micro < BigInt(0);
  const abs = isNegative ? -micro : micro;
  const scale = BigInt(1000000);
  const whole = abs / scale;
  const frac = (abs % scale).toString().padStart(6, '0').slice(0, 2);
  return `${isNegative ? '-' : ''}${whole}.${frac}`;
}

/**
 * Computes canonical request fingerprint for posting payload.
 */
export function computePostingFingerprint(input: PostJournalInput): string {
  const normalizedLines = input.lines.map(l => ({
    acc: l.accountId,
    code: l.accountCode,
    d: String(l.debit || 0),
    c: String(l.credit || 0),
    curr: l.currencyCode || 'ILS',
    rate: String(l.exchangeRate || 1.0),
    cc: l.costCenterId || null,
    dept: l.departmentId || null,
    br: l.branchId || null,
  })).sort((a, b) => a.acc - b.acc || (toMicroUnits(a.d) > toMicroUnits(b.d) ? 1 : -1));

  const canonicalPayload = {
    ver: '1.0',
    tId: input.tenantId,
    coId: input.legalCompanyId,
    fyId: input.fiscalYearId,
    dt: input.entryDate,
    refT: input.refType,
    refN: input.refNo || '',
    lines: normalizedLines,
  };

  return crypto.createHash('sha256').update(JSON.stringify(canonicalPayload)).digest('hex');
}

/**
 * Core Journal Posting Service
 */
export class JournalPostingService {
  /**
   * Posts a journal entry atomically via canonical stored procedure with full double-entry validation, idempotency, and outbox auditing.
   */
  static async postJournal(input: PostJournalInput): Promise<PostingResult> {
    const client = await getClient();

    try {
      await client.query('BEGIN;');

      // Set transaction-local session context
      await client.query(
        "SELECT set_config('app.current_tenant_id', $1, true), set_config('app.current_company_id', $2, true), set_config('app.current_user_id', $3, true);",
        [input.tenantId, String(input.legalCompanyId), String(input.userId)]
      );

      const requestHash = computePostingFingerprint(input);

      const formattedLines = input.lines.map(l => ({
        ...l,
        exchangeRate: l.exchangeRate !== undefined ? l.exchangeRate : (input.exchangeRate !== undefined ? input.exchangeRate : 1.0),
        currencyCode: l.currencyCode || input.currencyCode || null
      }));

      // Invoke canonical SECURITY DEFINER posting function
      const res = await client.query(
        `SELECT sp_post_journal_entry($1, $2, $3, $4::timestamptz, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb) AS result;`,
        [
          input.tenantId,
          input.legalCompanyId,
          input.fiscalYearId,
          input.entryDate,
          input.refType,
          input.refNo || null,
          input.description,
          input.currencyCode || null,
          input.userId,
          input.username,
          input.idempotencyKey || null,
          requestHash,
          input.journalType || 'JV',
          JSON.stringify(formattedLines),
        ]
      );

      const result = res.rows[0].result;

      // Enqueue Durable Security Event Outbox if entry was newly posted
      if (!result.replayed) {
        await client.query(
          `INSERT INTO security_event_outbox (
             tenant_id, legal_company_id, event_type, redacted_metadata, status
           ) VALUES ($1, $2, 'JOURNAL_POSTED', $3, 'PENDING');`,
          [
            input.tenantId,
            input.legalCompanyId,
            JSON.stringify({ entryId: result.entryId, journalNumber: result.journalNumber, refType: input.refType, lineCount: input.lines.length }),
          ]
        );
      }

      await client.query('COMMIT;');

      return {
        entryId: Number(result.entryId),
        journalNumber: String(result.journalNumber || ''),
        status: String(result.status || 'Posted'),
        postedAt: String(result.postedAt || new Date().toISOString()),
        totalDebit: String(result.totalDebit || '0.00'),
        totalCredit: String(result.totalCredit || '0.00'),
        replayed: Boolean(result.replayed),
      };

    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Reverses a posted journal entry using Storno method.
   */
  static async reverseJournal(tenantId: string, legalCompanyId: number, entryId: number, userId: number, username: string, reversalDate: string): Promise<number> {
    const client = await getClient();
    try {
      await client.query('BEGIN;');

      // Set transaction-local session context
      await client.query(
        "SELECT set_config('app.current_tenant_id', $1, true), set_config('app.current_company_id', $2, true), set_config('app.current_user_id', $3, true);",
        [tenantId, String(legalCompanyId), String(userId)]
      );

      const res = await client.query(
        `SELECT sp_reverse_journal_entry($1, $2, $3, $4, $5, $6::timestamptz) AS new_entry_id;`,
        [tenantId, legalCompanyId, entryId, userId, username, reversalDate]
      );

      await client.query('COMMIT;');

      return Number(res.rows[0].new_entry_id);
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Rebuilds accounts balance cache deterministically from general ledger lines.
   */
  static async reconcileBalances(tenantId: string, legalCompanyId: number): Promise<{ repairedCount: number }> {
    const client = await getClient();

    try {
      await client.query('BEGIN;');

      await client.query(
        "SELECT set_config('app.current_tenant_id', $1, true), set_config('app.current_company_id', $2, true);",
        [tenantId, String(legalCompanyId)]
      );

      // Recompute actual ledger balances from Posted and Reversed entries via General Ledger View
      const ledgerSumRes = await client.query(
        `SELECT l.account_id, a.nature, SUM(l.debit) AS total_d, SUM(l.credit) AS total_c
         FROM general_ledger_lines l
         JOIN accounts a ON l.account_id = a.account_id AND l.tenant_id = a.tenant_id
         WHERE l.tenant_id = $1 AND (l.legal_company_id = $2 OR l.legal_company_id IS NULL)
         GROUP BY l.account_id, a.nature;`,
        [tenantId, legalCompanyId]
      );

      let repairedCount = 0;
      const currAccs = await client.query(
        `SELECT account_id, current_balance, opening_balance FROM accounts WHERE tenant_id = $1;`,
        [tenantId]
      );

      const ledgerMap = new Map<number, number>();
      for (const row of ledgerSumRes.rows) {
        const netAdj = row.nature === 'Debit'
          ? (Number(row.total_d) - Number(row.total_c))
          : (Number(row.total_c) - Number(row.total_d));
        ledgerMap.set(Number(row.account_id), netAdj);
      }

      for (const a of currAccs.rows) {
        const accId = Number(a.account_id);
        const netAdj = ledgerMap.get(accId) || 0;
        const expected = Number(a.opening_balance || 0) + netAdj;
        const current = Number(a.current_balance || 0);

        if (Math.abs(current - expected) > 0.0001) {
          await client.query(
            `UPDATE accounts SET current_balance = $1
             WHERE account_id = $2 AND tenant_id = $3;`,
            [expected, accId, tenantId]
          );
          repairedCount++;
        }
      }

      await client.query('COMMIT;');
      return { repairedCount };
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }
}
