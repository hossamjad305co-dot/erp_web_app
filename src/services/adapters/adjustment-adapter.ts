// src/services/adapters/adjustment-adapter.ts
import { JournalPostingService, PostJournalInput, PostingResult } from '../journal-posting-service';

export class AdjustmentAdapter {
  static async postAdjustment(input: Omit<PostJournalInput, 'refType'>): Promise<PostingResult> {
    return JournalPostingService.postJournal({
      ...input,
      refType: 'Adjustment',
      journalType: 'AD',
    });
  }
}
