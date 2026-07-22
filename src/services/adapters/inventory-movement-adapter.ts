// src/services/adapters/inventory-movement-adapter.ts
import { JournalPostingService, PostJournalInput, PostingResult } from '../journal-posting-service';

export class InventoryMovementAdapter {
  static async postInventoryMovement(input: Omit<PostJournalInput, 'refType'>): Promise<PostingResult> {
    return JournalPostingService.postJournal({
      ...input,
      refType: 'InventoryMovement',
      journalType: 'IN',
    });
  }
}
