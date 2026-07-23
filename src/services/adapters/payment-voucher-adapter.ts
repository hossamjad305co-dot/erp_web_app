// src/services/adapters/payment-voucher-adapter.ts
import { JournalPostingService, PostJournalInput, PostingResult } from '../journal-posting-service';

export class PaymentVoucherAdapter {
  static async postPaymentVoucher(input: Omit<PostJournalInput, 'refType'>): Promise<PostingResult> {
    return JournalPostingService.postJournal({
      ...input,
      refType: 'PaymentVoucher',
      journalType: 'CP',
    });
  }
}
