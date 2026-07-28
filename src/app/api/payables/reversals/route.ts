// src/app/api/payables/reversals/route.ts
import { NextResponse } from 'next/server';
import { VendorRefundService } from '@/services/ap/vendor-refund-service';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const tenantId = req.headers.get('x-tenant-id') || body.tenantId || '00000000-0000-0000-0000-000000000001';

    if (body.type === 'bounced_check') {
      const result = await VendorRefundService.handleBouncedCheck({
        tenantId,
        legalCompanyId: body.legalCompanyId || 1,
        paymentId: Number(body.paymentId),
        penaltyFee: Number(body.penaltyFee || 0),
        reason: body.reason,
        createdBy: body.createdBy || 'system'
      });
      return NextResponse.json({ success: true, data: result });
    }

    const result = await VendorRefundService.reverseVendorPayment(
      Number(body.paymentId),
      tenantId,
      body.reversedBy || 'system',
      body.reason
    );

    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
