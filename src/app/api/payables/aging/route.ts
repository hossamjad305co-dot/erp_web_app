// src/app/api/payables/aging/route.ts
import { NextResponse } from 'next/server';
import { ApAgingService } from '@/services/ap/ap-aging-service';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const tenantId = req.headers.get('x-tenant-id') || '00000000-0000-0000-0000-000000000001';
    const asOfDate = searchParams.get('asOfDate') || undefined;
    const basis = searchParams.get('basis') as any || 'due_date';

    const summary = await ApAgingService.getApAgingSummary({
      tenantId,
      asOfDate,
      agingBasis: basis
    });

    return NextResponse.json({ success: true, data: summary });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
