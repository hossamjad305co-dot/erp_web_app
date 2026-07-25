// src/app/api/ar/reversals/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { RefundReversalService } from '@/services/ar/refund-reversal-service';

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user, body }) => {
    const b = body as any;
    if (b.action === 'bounced') {
      const result = await RefundReversalService.processBouncedPayment(
        { tenantId: user.tenantId, companyId: user.companyId || 1, username: user.username || 'user' },
        { receiptId: b.receiptId, bouncedReason: b.reason, bankChargeAmount: b.bankChargeAmount }
      );
      return NextResponse.json({ bounced: result });
    } else {
      const result = await RefundReversalService.reverseReceipt(
        { tenantId: user.tenantId, companyId: user.companyId || 1, username: user.username || 'user' },
        b.receiptId,
        b.reason
      );
      return NextResponse.json({ reversal: result });
    }
  }
);
