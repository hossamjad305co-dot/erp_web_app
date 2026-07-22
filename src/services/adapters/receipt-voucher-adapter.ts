// src/services/adapters/receipt-voucher-adapter.ts
import { JournalPostingService, PostJournalInput, PostingResult } from '../journal-posting-service';

export class ReceiptVoucherAdapter {
  static async postReceiptVoucher(input: Omit<PostJournalInput, 'refType'>): Promise<PostingResult> {
    return JournalPostingService.postJournal({
      ...input,
      refType: 'ReceiptVoucher',
      journalType: 'CR',
    });
  }
}
