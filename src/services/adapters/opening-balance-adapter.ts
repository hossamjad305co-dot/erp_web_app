// src/services/adapters/opening-balance-adapter.ts
import { JournalPostingService, PostJournalInput, PostingResult } from '../journal-posting-service';

export class OpeningBalanceAdapter {
  static async postOpeningBalance(input: Omit<PostJournalInput, 'refType'>): Promise<PostingResult> {
    return JournalPostingService.postJournal({
      ...input,
      refType: 'OpeningBalance',
      journalType: 'OB',
    });
  }
}
