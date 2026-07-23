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
   * Posts a journal entry atomically with full double-entry validation, idempotency, and outbox auditing.
   */
  static async postJournal(input: PostJournalInput): Promise<PostingResult> {
    const client = await getClient();

    try {
      await client.query('BEGIN;');

      // 1. Idempotency validation
      const requestHash = computePostingFingerprint(input);
      if (input.idempotencyKey) {
        const existingRes = await client.query(
          `SELECT entry_id, journal_number, status, posted_at, request_hash 
           FROM journal_entries 
           WHERE tenant_id = $1 AND legal_company_id = $2 AND idempotency_key = $3;`,
          [input.tenantId, input.legalCompanyId, input.idempotencyKey]
        );

        if (existingRes.rows.length > 0) {
          const existing = existingRes.rows[0];

          if (existing.request_hash !== requestHash) {
            await client.query('ROLLBACK;');
            throw new Error('IDEMPOTENCY_CONFLICT: Idempotency key reused with different payload parameters.');
          }

          await client.query('COMMIT;');
          return {
            entryId: existing.entry_id,
            journalNumber: existing.journal_number,
            status: existing.status,
            postedAt: existing.posted_at.toISOString(),
            totalDebit: '0.00',
            totalCredit: '0.00',
            replayed: true,
          };
        }
      }

      // 2. Validate Fiscal Period Status
      const periodRes = await client.query(
        `SELECT status FROM fiscal_periods 
         WHERE tenant_id = $1 AND legal_company_id = $2 
           AND $3::date BETWEEN start_date AND end_date LIMIT 1;`,
        [input.tenantId, input.legalCompanyId, input.entryDate]
      );

      if (periodRes.rows.length === 0) {
        await client.query('ROLLBACK;');
        throw new Error('CLOSED_PERIOD: Entry date does not fall within a configured fiscal period.');
      }

      const periodStatus = periodRes.rows[0].status;
      if (periodStatus === 'Closed') {
        await client.query('ROLLBACK;');
        throw new Error('CLOSED_PERIOD: Posting is strictly forbidden in closed fiscal periods.');
      } else if (periodStatus === 'SoftLocked' && !input.allowSoftLockOverride) {
        await client.query('ROLLBACK;');
        throw new Error('SOFT_LOCKED_PERIOD: Soft-locked period posting requires period:soft_lock_override permission.');
      }

      // 2b. Validate Company Base Currency
      const compRes = await client.query(
        `SELECT base_currency FROM legal_companies WHERE tenant_id = $1 AND id = $2;`,
        [input.tenantId, input.legalCompanyId]
      );

      if (compRes.rows.length === 0 || !compRes.rows[0].base_currency) {
        await client.query('ROLLBACK;');
        throw new Error('MISSING_COMPANY_BASE_CURRENCY: Legal company base currency is not configured or company does not exist.');
      }

      const baseCurrency = compRes.rows[0].base_currency;

      // 3. Validate Accounts & System-Reserved Accounts
      if (!input.lines || input.lines.length < 2) {
        await client.query('ROLLBACK;');
        throw new Error('INVALID_JOURNAL: A journal entry must contain at least 2 balanced line items.');
      }

      let totalDebitMicro = BigInt(0);
      let totalCreditMicro = BigInt(0);

      const processedLines: Array<{
        accountId: number;
        accountCode: string;
        debitMicro: bigint;
        creditMicro: bigint;
        origDebitMicro: bigint;
        origCreditMicro: bigint;
        currencyCode: string;
        exchangeRateMicro: bigint;
        notes?: string;
        costCenterId?: number;
        departmentId?: number;
        branchId?: number;
      }> = [];

      for (const line of input.lines) {
        const accRes = await client.query(
          `SELECT is_header, is_system_reserved, status FROM accounts 
           WHERE account_id = $1 AND tenant_id = $2 AND (legal_company_id = $3 OR company_id = $3);`,
          [line.accountId, input.tenantId, input.legalCompanyId]
        );

        if (accRes.rows.length === 0) {
          await client.query('ROLLBACK;');
          throw new Error(`ACCOUNT_NOT_FOUND: Account ID ${line.accountId} does not exist in COA.`);
        }

        const acc = accRes.rows[0];
        if (acc.is_header) {
          await client.query('ROLLBACK;');
          throw new Error(`INVALID_ACCOUNT_POSTING: Direct posting to header account (ID ${line.accountId}) is strictly forbidden.`);
        }
        if (acc.status === 'Inactive') {
          await client.query('ROLLBACK;');
          throw new Error(`ACCOUNT_INACTIVE: Account ID ${line.accountId} is inactive and cannot be posted to.`);
        }
        if (acc.is_system_reserved && input.refType === 'Manual') {
          await client.query('ROLLBACK;');
          throw new Error(`SYSTEM_RESERVED_ACCOUNT: Manual journal posting to system-reserved account (ID ${line.accountId}) is blocked.`);
        }

        const origDMicro = toMicroUnits(line.debit);
        const origCMicro = toMicroUnits(line.credit);
        const zero = BigInt(0);

        if (origDMicro < zero || origCMicro < zero || (origDMicro === zero && origCMicro === zero) || (origDMicro > zero && origCMicro > zero)) {
          await client.query('ROLLBACK;');
          throw new Error('INVALID_LINE_SIDE: Each line must have exactly one positive side (debit OR credit > 0).');
        }

        const currency = line.currencyCode || input.currencyCode;
        if (!currency) {
          await client.query('ROLLBACK;');
          throw new Error('MISSING_TRANSACTION_CURRENCY: Transaction currency code must be explicitly specified.');
        }

        const currCheck = await client.query(
          `SELECT status FROM currencies WHERE currency_code = $1 LIMIT 1;`,
          [currency]
        );
        if (currCheck.rows.length > 0 && currCheck.rows[0].status !== 'Active') {
          await client.query('ROLLBACK;');
          throw new Error(`CURRENCY_DISABLED: Currency ${currency} is disabled.`);
        }

        let rateMicro: bigint;
        if (currency === baseCurrency) {
          rateMicro = BigInt(1000000);
        } else {
          const rawRate = line.exchangeRate !== undefined ? line.exchangeRate : input.exchangeRate;
          if (rawRate === undefined || rawRate === null || Number(rawRate) <= 0) {
            await client.query('ROLLBACK;');
            throw new Error(`MISSING_EXCHANGE_RATE: Foreign currency transaction in ${currency} requires an explicit positive exchange rate.`);
          }
          rateMicro = toMicroUnits(rawRate);
        }

        // Base currency calculation: e.g. 200.00 USD * 3.700000 ILS/USD = 740.00 ILS
        const dMicro = currency === baseCurrency ? origDMicro : (origDMicro * rateMicro) / BigInt(1000000);
        const cMicro = currency === baseCurrency ? origCMicro : (origCMicro * rateMicro) / BigInt(1000000);

        totalDebitMicro += dMicro;
        totalCreditMicro += cMicro;

        processedLines.push({
          accountId: line.accountId,
          accountCode: line.accountCode,
          debitMicro: dMicro,
          creditMicro: cMicro,
          origDebitMicro: origDMicro,
          origCreditMicro: origCMicro,
          currencyCode: currency,
          exchangeRateMicro: rateMicro,
          notes: line.notes,
          costCenterId: line.costCenterId,
          departmentId: line.departmentId,
          branchId: line.branchId,
        });
      }

      // 4. Exact Double-Entry Balance Check (Exact 0n residual difference required)
      if (totalDebitMicro !== totalCreditMicro) {
        await client.query('ROLLBACK;');
        throw new Error(`UNBALANCED_JOURNAL: Journal is unbalanced. Total Debit: ${formatMicroUnits(totalDebitMicro)}, Total Credit: ${formatMicroUnits(totalCreditMicro)}.`);
      }

      // 5. Check Duplicate Source Document
      if (input.refType && input.refNo) {
        const dupRefCheck = await client.query(
          `SELECT entry_id FROM journal_entries
           WHERE tenant_id = $1 AND legal_company_id = $2 AND ref_type = $3 AND ref_no = $4 LIMIT 1;`,
          [input.tenantId, input.legalCompanyId, input.refType, input.refNo]
        );
        if (dupRefCheck.rows.length > 0) {
          await client.query('ROLLBACK;');
          throw new Error(`DUPLICATE_SOURCE_DOCUMENT: Journal entry for ${input.refType} ${input.refNo} already exists (Entry ID: ${dupRefCheck.rows[0].entry_id}).`);
        }
      }

      // 6. Atomic Number Sequence Allocation with Row Locking
      const jType = input.journalType || 'JV';
      const year = new Date(input.entryDate).getFullYear();

      const seqRes = await client.query(
        `INSERT INTO journal_number_sequences (tenant_id, legal_company_id, fiscal_year_id, journal_type, current_val)
         VALUES ($1, $2, $3, $4, 10001)
         ON CONFLICT (tenant_id, legal_company_id, fiscal_year_id, journal_type)
         DO UPDATE SET current_val = journal_number_sequences.current_val + 1
         RETURNING current_val;`,
        [input.tenantId, input.legalCompanyId, input.fiscalYearId, jType]
      );

      const seqVal = seqRes.rows[0].current_val;
      const journalNumber = `${jType}-${year}-${seqVal}`;

      // 6. Insert Header
      const headerRes = await client.query(
        `INSERT INTO journal_entries (
           tenant_id, legal_company_id, company_id, fiscal_year_id, entry_date, ref_type, ref_no,
           description, authorized_operator, status, posted_at, posted_by_user_id, posted_by_username,
           idempotency_key, request_hash, journal_type, journal_number, journal_id
         ) VALUES ($1, $2, $2, $3, $4, $5, $6, $7, $8, 'Posted', CURRENT_TIMESTAMP, $9, $10, $11, $12, $13, $14, $15)
         RETURNING entry_id, posted_at;`,
        [
          input.tenantId, input.legalCompanyId, input.fiscalYearId, input.entryDate,
          input.refType, input.refNo || null, input.description, input.username,
          input.userId, input.username, input.idempotencyKey || null, requestHash,
          jType, journalNumber, journalNumber
        ]
      );

      const entryId = headerRes.rows[0].entry_id;
      const postedAt = headerRes.rows[0].posted_at.toISOString();

      // 7. Insert Lines and Update Non-Authoritative Balance Cache
      for (const line of processedLines) {
        const dStr = formatMicroUnits(line.debitMicro);
        const cStr = formatMicroUnits(line.creditMicro);
        const origDStr = formatMicroUnits(line.origDebitMicro);
        const origCStr = formatMicroUnits(line.origCreditMicro);
        const rateStr = formatMicroUnits(line.exchangeRateMicro);

        await client.query(
          `INSERT INTO journal_entry_lines (
             journal_entry_id, tenant_id, legal_company_id, account_id, account_code,
             debit, credit, notes, currency_code, exchange_rate, original_debit, original_credit,
             cost_center_id, department_id, branch_id, journal_id
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16);`,
          [
            entryId, input.tenantId, input.legalCompanyId, line.accountId, line.accountCode,
            dStr, cStr, line.notes || null, line.currencyCode, rateStr,
            origDStr, origCStr, line.costCenterId || null, line.departmentId || null, line.branchId || null,
            journalNumber
          ]
        );

        // Update balance cache
        const accNatureRes = await client.query(
          `SELECT nature FROM accounts WHERE account_id = $1 AND tenant_id = $2;`,
          [line.accountId, input.tenantId]
        );
        const nature = accNatureRes.rows[0].nature;
        const netAdjMicro = nature === 'Debit' ? (line.debitMicro - line.creditMicro) : (line.creditMicro - line.debitMicro);
        const netAdjStr = formatMicroUnits(netAdjMicro);

        await client.query(
          `UPDATE accounts SET current_balance = current_balance + $1 
           WHERE account_id = $2 AND tenant_id = $3 AND legal_company_id = $4;`,
          [netAdjStr, line.accountId, input.tenantId, input.legalCompanyId]
        );
      }

      // 8. Enqueue Durable Security Event Outbox
      await client.query(
        `INSERT INTO security_event_outbox (
           tenant_id, legal_company_id, event_type, redacted_metadata, status
         ) VALUES ($1, $2, 'JOURNAL_POSTED', $3, 'PENDING');`,
        [
          input.tenantId, input.legalCompanyId,
          JSON.stringify({ entryId, journalNumber, refType: input.refType, lineCount: input.lines.length })
        ]
      );

      await client.query('COMMIT;');

      return {
        entryId,
        journalNumber,
        status: 'Posted',
        postedAt,
        totalDebit: formatMicroUnits(totalDebitMicro),
        totalCredit: formatMicroUnits(totalCreditMicro),
        replayed: false,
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
    const res = await executeQuery(
      `SELECT sp_reverse_journal_entry($1, $2, $3, $4, $5, $6::timestamptz) AS new_entry_id;`,
      [tenantId, legalCompanyId, entryId, userId, username, reversalDate]
    );

    return res.rows[0].new_entry_id;
  }

  /**
   * Rebuilds accounts balance cache deterministically from general ledger lines.
   */
  static async reconcileBalances(tenantId: string, legalCompanyId: number): Promise<{ repairedCount: number }> {
    const client = await getClient();

    try {
      await client.query('BEGIN;');

      // Reset balance cache to opening balance
      await client.query(
        `UPDATE accounts SET current_balance = opening_balance 
         WHERE tenant_id = $1 AND legal_company_id = $2;`,
        [tenantId, legalCompanyId]
      );

      // Recompute actual ledger balances from Posted and Reversed entries
      const ledgerSumRes = await client.query(
        `SELECT l.account_id, a.nature, SUM(l.debit) AS total_d, SUM(l.credit) AS total_c
         FROM journal_entry_lines l
         JOIN journal_entries e ON l.journal_entry_id = e.entry_id
         JOIN accounts a ON l.account_id = a.account_id AND l.tenant_id = a.tenant_id
         WHERE l.tenant_id = $1 AND l.legal_company_id = $2 AND e.status IN ('Posted', 'Reversed')
         GROUP BY l.account_id, a.nature;`,
        [tenantId, legalCompanyId]
      );

      let repairedCount = 0;
      for (const row of ledgerSumRes.rows) {
        const netAdj = row.nature === 'Debit' 
          ? (Number(row.total_d) - Number(row.total_c)) 
          : (Number(row.total_c) - Number(row.total_d));

        await client.query(
          `UPDATE accounts SET current_balance = opening_balance + $1 
           WHERE account_id = $2 AND tenant_id = $3 AND legal_company_id = $4;`,
          [netAdj, row.account_id, tenantId, legalCompanyId]
        );
        repairedCount++;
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
