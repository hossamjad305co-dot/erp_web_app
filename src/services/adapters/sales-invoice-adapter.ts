// src/services/adapters/sales-invoice-adapter.ts
import { JournalPostingService, PostJournalInput, PostingResult } from '../journal-posting-service';

export class SalesInvoiceAdapter {
  static async postSalesInvoice(input: Omit<PostJournalInput, 'refType'>): Promise<PostingResult> {
    return JournalPostingService.postJournal({
      ...input,
      refType: 'SalesInvoice',
      journalType: 'AR',
    });
  }
}
