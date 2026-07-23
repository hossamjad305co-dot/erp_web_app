// src/services/adapters/expense-voucher-adapter.ts
import { JournalPostingService, PostJournalInput, PostingResult } from '../journal-posting-service';

export class ExpenseVoucherAdapter {
  static async postExpenseVoucher(input: Omit<PostJournalInput, 'refType'>): Promise<PostingResult> {
    return JournalPostingService.postJournal({
      ...input,
      refType: 'ExpenseVoucher',
      journalType: 'EX',
    });
  }
}
