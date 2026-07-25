import { dbService } from './db';
import { DbService } from './db/db-interface';

export interface JournalLineInput {
  accountCode: string;
  debit: number;
  credit: number;
  notes?: string;
  currencyCode?: string;
  exchangeRate?: number;
  originalDebit?: number;
  originalCredit?: number;
}

export interface JournalEntryInput {
  companyId: number;
  journalId?: string; // If omitted, will be auto-generated
  entryDate: string;
  refType: string; // 'Invoice', 'Voucher', 'Manual'
  refNo: string;
  description: string;
  operator: string;
  lines: JournalLineInput[];
}

export class AccountingEngine {
  static testFailPoint: string | null = null;

  // Helper to generate the next Journal ID
  static async getNextJournalID(companyId: number, txClient?: DbService): Promise<string> {
    const db: DbService = txClient || dbService;
    const timestamp = new Date().getFullYear();
    await db.query(
      `SELECT pg_advisory_xact_lock(hashtext(?));`,
      [`journal_entries:${timestamp}`]
    );
    const rows = await db.query<any>(
      `SELECT journal_id FROM journal_entries
       WHERE journal_id LIKE 'JV-${timestamp}-%'
       ORDER BY journal_id DESC LIMIT 1`,
      []
    );

    let nextNum = 10001;
    if (rows.length > 0) {
      const lastId = rows[0].journal_id;
      const parts = lastId.split('-');
      const num = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(num)) {
        nextNum = num + 1;
      }
    }

    return `JV-${timestamp}-${nextNum}`;
  }

  // Post a balanced journal entry and adjust account balances
  static async postJournalEntry(input: JournalEntryInput, txClient?: DbService): Promise<string> {
    // 1. Verify debits and credits balance
    let totalDebit = 0;
    let totalCredit = 0;

    for (const line of input.lines) {
      totalDebit += line.debit;
      totalCredit += line.credit;
    }

    // Floating point comparison buffer (0.01 tolerance)
    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      throw new Error(`Accounting entry is unbalanced. Total Debit (${totalDebit}) must equal Total Credit (${totalCredit}).`);
    }

    const db = txClient || dbService;
    await db.initialize();

    // Start database transaction
    if (!txClient) {
      await db.beginTransaction();
    }

    try {
      // Fetch company base currency to avoid hardcoding or relying on DB default
      let baseCurrency = 'ILS';
      const baseCurRows = await db.query<any>(
        `SELECT currency_code FROM currencies WHERE company_id = ? AND is_base = 1 LIMIT 1`,
        [input.companyId]
      );
      if (baseCurRows.length > 0) {
        baseCurrency = baseCurRows[0].currency_code;
      }

      // Generate journal ID inside the transaction so concurrent postings cannot reuse the same ID.
      const journalId = input.journalId || (await this.getNextJournalID(input.companyId, db));

      // 2. Insert Journal Entry Header
      await db.execute(
        `INSERT INTO journal_entries (journal_id, journal_number, company_id, entry_date, ref_type, ref_no, description, authorized_operator, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [journalId, journalId, input.companyId, input.entryDate, input.refType, input.refNo, input.description, input.operator, 'Posted']
      );

      if (process.env.RUNNING_E2E_TESTS === 'true' && process.env.NODE_ENV !== 'production' && AccountingEngine.testFailPoint === 'ATOM-003') {
        throw new Error('Test Failure: ATOM-003 after journal header creation.');
      }

      // 3. Process each line
      let lineIndex = 0;
      for (const line of input.lines) {
        // Find account details
        const accounts = await db.query<any>(
          `SELECT nature FROM accounts WHERE account_code = ? AND company_id = ?`,
          [line.accountCode, input.companyId]
        );

        if (accounts.length === 0) {
          throw new Error(`Account code ${line.accountCode} not found in Chart of Accounts.`);
        }

        const account = accounts[0];

        // Calculate balance adjustment based on account nature (Debit vs Credit)
        let adjustment = 0;
        if (account.nature.toLowerCase() === 'debit') {
          adjustment = line.debit - line.credit;
        } else {
          adjustment = line.credit - line.debit;
        }

        // Update account balance atomically to avoid lost updates under concurrent postings.
        await db.execute(
          `UPDATE accounts SET current_balance = current_balance + ? WHERE account_code = ? AND company_id = ?`,
          [adjustment, line.accountCode, input.companyId]
        );

        const currencyCode = line.currencyCode || baseCurrency;
        const exchangeRate = line.exchangeRate !== undefined ? line.exchangeRate : 1.0;
        const originalDebit = line.originalDebit !== undefined ? line.originalDebit : line.debit;
        const originalCredit = line.originalCredit !== undefined ? line.originalCredit : line.credit;

        // Insert Journal Line details
        await db.execute(
          `INSERT INTO journal_entry_lines (journal_id, account_code, debit, credit, notes, currency_code, exchange_rate, original_debit, original_credit)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            journalId,
            line.accountCode,
            line.debit,
            line.credit,
            line.notes || '',
            currencyCode,
            exchangeRate,
            originalDebit,
            originalCredit
          ]
        );

        lineIndex++;
        if (lineIndex === 1 && process.env.RUNNING_E2E_TESTS === 'true' && process.env.NODE_ENV !== 'production' && AccountingEngine.testFailPoint === 'ATOM-004') {
          throw new Error('Test Failure: ATOM-004 after first journal line.');
        }
      }

      if (!txClient) {
        await db.commit();
      }
      return journalId;
    } catch (err) {
      if (!txClient) {
        await db.rollback();
      }
      throw err;
    }
  }

  // Reverse and delete a posted journal entry, returning account balances back
  static async reverseJournalEntry(companyId: number, journalId: string, txClient?: DbService): Promise<void> {
    const db = txClient || dbService;
    await db.initialize();

    if (!txClient) {
      await db.beginTransaction();
    }

    try {
      // Find header
      const headers = await db.query<any>(
        `SELECT journal_id FROM journal_entries WHERE journal_id = ? AND company_id = ?`,
        [journalId, companyId]
      );
      if (headers.length === 0) {
        throw new Error(`Journal entry ${journalId} not found.`);
      }

      // Find lines
      const lines = await db.query<any>(
        `SELECT account_code, debit, credit FROM journal_entry_lines WHERE journal_id = ?`,
        [journalId]
      );

      // Reverse balance adjustments
      for (const line of lines) {
        const accounts = await db.query<any>(
          `SELECT nature FROM accounts WHERE account_code = ? AND company_id = ?`,
          [line.account_code, companyId]
        );
        if (accounts.length > 0) {
          const account = accounts[0];
          let reversalAdjustment = 0;
          if (account.nature.toLowerCase() === 'debit') {
            // Original: debit - credit. Reversal: credit - debit
            reversalAdjustment = line.credit - line.debit;
          } else {
            // Original: credit - debit. Reversal: debit - credit
            reversalAdjustment = line.debit - line.credit;
          }

          await db.execute(
            `UPDATE accounts SET current_balance = current_balance + ? WHERE account_code = ? AND company_id = ?`,
            [reversalAdjustment, line.account_code, companyId]
          );
        }
      }

      // Delete lines and headers (Cascade delete on cascade constraints)
      await db.execute(`DELETE FROM journal_entries WHERE journal_id = ? AND company_id = ?`, [journalId, companyId]);

      if (!txClient) {
        await db.commit();
      }
    } catch (err) {
      if (!txClient) {
        await db.rollback();
      }
      throw err;
    }
  }

  // Run currency revaluation for all foreign currency accounts
  static async runCurrencyRevaluation(input: {
    companyId: number;
    transactionDate: string;
    closingRates: { [currencyCode: string]: number };
    operator: string;
    notes?: string;
  }, txClient?: DbService): Promise<string | null> {
    const db = txClient || dbService;
    await db.initialize();

    if (!txClient) {
      await db.beginTransaction();
    }

    try {
      // 1. Get all active foreign currency accounts
      const accounts = await db.query<any>(
        `SELECT a.*, COALESCE(c.exchange_rate, 1.0) as prev_rate
         FROM accounts a
         LEFT JOIN currencies c ON a.currency = c.currency_code AND a.company_id = c.company_id
         WHERE a.company_id = ? AND a.currency != 'ILS' AND a.deleted_at IS NULL`,
        [input.companyId]
      );

      if (accounts.length === 0) {
        if (!txClient) await db.commit();
        return null;
      }

      const jvLines: JournalLineInput[] = [];

      for (const account of accounts) {
        const currency = account.currency;
        const closingRate = input.closingRates[currency];
        if (closingRate === undefined) {
          // If no closing rate is provided for this currency, skip it
          continue;
        }

        const prevRate = parseFloat(account.prev_rate || 1.0);

        // Calculate native balance from ledger
        const ledgerSums = await db.query<any>(
          `SELECT COALESCE(SUM(original_debit), 0) as original_debits, 
                  COALESCE(SUM(original_credit), 0) as original_credits,
                  COALESCE(SUM(debit), 0) as base_debits,
                  COALESCE(SUM(credit), 0) as base_credits
           FROM journal_entry_lines l
           INNER JOIN journal_entries e ON l.journal_id = e.journal_id
           WHERE l.account_code = ? AND e.company_id = ? AND e.deleted_at IS NULL`,
          [account.account_code, input.companyId]
        );

        const originalDebits = parseFloat(ledgerSums[0].original_debits || 0);
        const originalCredits = parseFloat(ledgerSums[0].original_credits || 0);
        const baseDebits = parseFloat(ledgerSums[0].base_debits || 0);
        const baseCredits = parseFloat(ledgerSums[0].base_credits || 0);

        const isDebit = account.nature.toLowerCase() === 'debit';
        const openingBalance = parseFloat(account.opening_balance || 0);

        const nativeBalance = isDebit 
          ? (openingBalance + (originalDebits - originalCredits))
          : (openingBalance + (originalCredits - originalDebits));

        const baseCarryingAmount = parseFloat(account.current_balance || 0);

        const expectedBaseBalance = nativeBalance * closingRate;
        const adjustment = expectedBaseBalance - baseCarryingAmount;

        if (Math.abs(adjustment) > 0.001) {
          // Add to journal lines
          if (isDebit) {
            // Debit account for positive adjustment, Credit for negative
            jvLines.push({
              accountCode: account.account_code,
              debit: adjustment > 0 ? adjustment : 0,
              credit: adjustment < 0 ? Math.abs(adjustment) : 0,
              notes: `Revaluation adjustment to rate ${closingRate} / إعادة تقييم العملة بسعر ${closingRate}`,
              currencyCode: currency,
              exchangeRate: closingRate,
              originalDebit: 0,
              originalCredit: 0
            });
          } else {
            // Credit account for positive adjustment, Debit for negative
            jvLines.push({
              accountCode: account.account_code,
              debit: adjustment < 0 ? Math.abs(adjustment) : 0,
              credit: adjustment > 0 ? adjustment : 0,
              notes: `Revaluation adjustment to rate ${closingRate} / إعادة تقييم العملة بسعر ${closingRate}`,
              currencyCode: currency,
              exchangeRate: closingRate,
              originalDebit: 0,
              originalCredit: 0
            });
          }
        }
      }

      if (jvLines.length === 0) {
        if (!txClient) await db.commit();
        return null;
      }

      // 3. Post the balancing line to Unrealized FX Gain or Loss
      const gainAccount = await db.query<any>(
        `SELECT value FROM settings WHERE name = 'Unrealized FX Gain Account' AND company_id = ?`,
        [input.companyId]
      );
      const lossAccount = await db.query<any>(
        `SELECT value FROM settings WHERE name = 'Unrealized FX Loss Account' AND company_id = ?`,
        [input.companyId]
      );
      const fxGainAcc = gainAccount.length > 0 ? gainAccount[0].value : '4004';
      const fxLossAcc = lossAccount.length > 0 ? lossAccount[0].value : '5112';

      // Validate configured Unrealized FX Gain/Loss accounts
      const fxGainRows = await db.query<any>(
        `SELECT account_code, account_type, status FROM accounts WHERE account_code = ? AND company_id = ? AND deleted_at IS NULL`,
        [fxGainAcc, input.companyId]
      );
      if (fxGainRows.length === 0) {
        throw new Error(`Configured Unrealized FX Gain account ${fxGainAcc} does not exist in Chart of Accounts.`);
      }
      if (fxGainRows[0].status !== 'Active') {
        throw new Error(`Configured Unrealized FX Gain account ${fxGainAcc} is inactive.`);
      }
      if (fxGainRows[0].account_type !== 'Revenue' && fxGainRows[0].account_type !== 'Income') {
        throw new Error(`Configured Unrealized FX Gain account ${fxGainAcc} must be classified as Revenue/Income.`);
      }

      const fxLossRows = await db.query<any>(
        `SELECT account_code, account_type, status FROM accounts WHERE account_code = ? AND company_id = ? AND deleted_at IS NULL`,
        [fxLossAcc, input.companyId]
      );
      if (fxLossRows.length === 0) {
        throw new Error(`Configured Unrealized FX Loss account ${fxLossAcc} does not exist in Chart of Accounts.`);
      }
      if (fxLossRows[0].status !== 'Active') {
        throw new Error(`Configured Unrealized FX Loss account ${fxLossAcc} is inactive.`);
      }
      if (fxLossRows[0].account_type !== 'Expense') {
        throw new Error(`Configured Unrealized FX Loss account ${fxLossAcc} must be classified as Expense.`);
      }

      let sumDebits = 0;
      let sumCredits = 0;
      for (const line of jvLines) {
        sumDebits += line.debit;
        sumCredits += line.credit;
      }

      const diff = sumDebits - sumCredits;
      if (Math.abs(diff) > 0.001) {
        if (diff > 0) {
          // We need a credit (FX Gain)
          jvLines.push({
            accountCode: fxGainAcc,
            debit: 0,
            credit: diff,
            notes: `Unrealized FX Gain on currency revaluation / أرباح فروق عملة غير محققة من إعادة التقييم`,
            currencyCode: 'ILS',
            exchangeRate: 1.0,
            originalDebit: 0,
            originalCredit: diff
          });
        } else {
          // We need a debit (FX Loss)
          jvLines.push({
            accountCode: fxLossAcc,
            debit: Math.abs(diff),
            credit: 0,
            notes: `Unrealized FX Loss on currency revaluation / خسائر فروق عملة غير محققة من إعادة التقييم`,
            currencyCode: 'ILS',
            exchangeRate: 1.0,
            originalDebit: Math.abs(diff),
            originalCredit: 0
          });
        }
      }

      // 4. Generate Journal entry
      const journalId = await this.postJournalEntry({
        companyId: input.companyId,
        entryDate: input.transactionDate,
        refType: 'Voucher',
        refNo: `REVAL-${new Date(input.transactionDate).getFullYear()}-${new Date(input.transactionDate).getMonth() + 1}`,
        description: input.notes || `Period-end currency revaluation / إعادة تقييم العملات الأجنبية لنهاية الفترة`,
        operator: input.operator,
        lines: jvLines
      }, db);

      // 5. Update currencies table exchange rates
      for (const currency of Object.keys(input.closingRates)) {
        await db.execute(
          `UPDATE currencies SET exchange_rate = ? WHERE currency_code = ? AND company_id = ?`,
          [input.closingRates[currency], currency, input.companyId]
        );
      }

      if (!txClient) {
        await db.commit();
      }
      return journalId;
    } catch (err) {
      if (!txClient) {
        await db.rollback();
      }
      throw err;
    }
  }
}
