// src/app/api/payables/vendors/[id]/statement/route.ts
import { NextResponse } from 'next/server';
import { VendorStatementService } from '@/services/ap/vendor-statement-service';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const tenantId = req.headers.get('x-tenant-id') || '00000000-0000-0000-0000-000000000001';
    const startDate = searchParams.get('startDate') || undefined;
    const endDate = searchParams.get('endDate') || undefined;

    const statement = await VendorStatementService.getVendorStatement({
      tenantId,
      vendorId: Number(id),
      startDate,
      endDate
    });

    return NextResponse.json({ success: true, data: statement });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
