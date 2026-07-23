// src/services/adapters/manual-jv-adapter.ts
import { JournalPostingService, PostJournalInput, PostingResult } from '../journal-posting-service';

export class ManualJVAdapter {
  static async postManualJV(input: Omit<PostJournalInput, 'refType'>): Promise<PostingResult> {
    return JournalPostingService.postJournal({
      ...input,
      refType: 'Manual',
      journalType: input.journalType || 'JV',
    });
  }
}
