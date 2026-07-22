// src/services/adapters/payroll-journal-adapter.ts
import { JournalPostingService, PostJournalInput, PostingResult } from '../journal-posting-service';

export class PayrollJournalAdapter {
  static async postPayrollJournal(input: Omit<PostJournalInput, 'refType'>): Promise<PostingResult> {
    return JournalPostingService.postJournal({
      ...input,
      refType: 'PayrollRun',
      journalType: 'PR',
    });
  }
}
