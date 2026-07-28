// src/app/api/payables/refunds/route.ts
import { NextResponse } from 'next/server';
import { VendorRefundService } from '@/services/ap/vendor-refund-service';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const tenantId = req.headers.get('x-tenant-id') || body.tenantId || '00000000-0000-0000-0000-000000000001';

    const refund = await VendorRefundService.createVendorRefund({
      ...body,
      tenantId
    });

    return NextResponse.json({ success: true, data: refund }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
