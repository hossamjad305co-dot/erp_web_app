// src/services/adapters/purchase-invoice-adapter.ts
import { JournalPostingService, PostJournalInput, PostingResult } from '../journal-posting-service';

export class PurchaseInvoiceAdapter {
  static async postPurchaseInvoice(input: Omit<PostJournalInput, 'refType'>): Promise<PostingResult> {
    return JournalPostingService.postJournal({
      ...input,
      refType: 'PurchaseInvoice',
      journalType: 'AP',
    });
  }
}
