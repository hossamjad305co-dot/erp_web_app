// src/app/api/payables/allocations/route.ts
import { NextResponse } from 'next/server';
import { VendorAllocationEngine } from '@/services/ap/vendor-allocation-engine';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const tenantId = req.headers.get('x-tenant-id') || body.tenantId || '00000000-0000-0000-0000-000000000001';

    const allocation = await VendorAllocationEngine.allocatePaymentToBill({
      ...body,
      tenantId
    });

    return NextResponse.json({ success: true, data: allocation }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const allocationId = searchParams.get('id');
    const tenantId = req.headers.get('x-tenant-id') || '00000000-0000-0000-0000-000000000001';

    if (!allocationId) {
      return NextResponse.json({ success: false, error: 'Allocation ID required' }, { status: 400 });
    }

    const result = await VendorAllocationEngine.reverseAllocation(allocationId, tenantId, 'system');
    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
