import { dbService } from './db';
import { DbService } from './db/db-interface';

export interface JournalLineInput {
  accountCode: string;
  debit: number;
  credit: number;
  notes?: string;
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
  // Helper to generate the next Journal ID
  static async getNextJournalID(companyId: number, txClient?: DbService): Promise<string> {
    const db: DbService = txClient || dbService;
    const timestamp = new Date().getFullYear();
    const rows = await db.query<any>(
      `SELECT journal_id FROM journal_entries 
       WHERE company_id = ? AND journal_id LIKE 'JV-${timestamp}-%' 
       ORDER BY journal_id DESC LIMIT 1`,
      [companyId]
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
    
    // Generate journal ID if not provided
    const journalId = input.journalId || (await this.getNextJournalID(input.companyId, db));

    // Start database transaction
    if (!txClient) {
      await db.beginTransaction();
    }

    try {
      // 2. Insert Journal Entry Header
      await db.execute(
        `INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator) 
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
        [journalId, input.companyId, input.entryDate, input.refType, input.refNo, input.description, input.operator]
      );

      // 3. Process each line
      for (const line of input.lines) {
        // Find account details
        const accounts = await db.query<any>(
          `SELECT nature, current_balance FROM accounts WHERE account_code = ? AND company_id = ?`,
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

        const newBalance = (account.current_balance || 0) + adjustment;

        // Update Account Balance
        await db.execute(
          `UPDATE accounts SET current_balance = ? WHERE account_code = ? AND company_id = ?`,
          [newBalance, line.accountCode, input.companyId]
        );

        // Insert Journal Line details
        await db.execute(
          `INSERT INTO journal_entry_lines (journal_id, account_code, debit, credit, notes) 
           VALUES (?, ?, ?, ?, ?);`,
          [journalId, line.accountCode, line.debit, line.credit, line.notes || '']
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

  // Reverse and delete a posted journal entry, returning account balances back
  static async reverseJournalEntry(companyId: number, journalId: string): Promise<void> {
    await dbService.initialize();
    
    // Find header
    const headers = await dbService.query<any>(
      `SELECT journal_id FROM journal_entries WHERE journal_id = ? AND company_id = ?`,
      [journalId, companyId]
    );
    if (headers.length === 0) {
      throw new Error(`Journal entry ${journalId} not found.`);
    }

    // Find lines
    const lines = await dbService.query<any>(
      `SELECT account_code, debit, credit FROM journal_entry_lines WHERE journal_id = ?`,
      [journalId]
    );

    await dbService.beginTransaction();
    try {
      // Reverse balance adjustments
      for (const line of lines) {
        const accounts = await dbService.query<any>(
          `SELECT nature, current_balance FROM accounts WHERE account_code = ? AND company_id = ?`,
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
          const restoredBalance = (account.current_balance || 0) + reversalAdjustment;

          await dbService.execute(
            `UPDATE accounts SET current_balance = ? WHERE account_code = ? AND company_id = ?`,
            [restoredBalance, line.account_code, companyId]
          );
        }
      }

      // Delete lines and headers (Cascade delete on cascade constraints)
      await dbService.execute(`DELETE FROM journal_entries WHERE journal_id = ? AND company_id = ?`, [journalId, companyId]);

      await dbService.commit();
    } catch (err) {
      await dbService.rollback();
      throw err;
    }
  }
}
