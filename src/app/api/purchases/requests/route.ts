// src/app/api/purchases/requests/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { PurchaseRequestService } from '@/services/ap/purchase-request-service';
import { getRequestUser, withContext } from '@/services/api-guard';

export async function POST(req: NextRequest) {
  return withContext(req, (context) => POST_handler(req, context));
}

async function POST_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const body = await req.json();
    const result = await PurchaseRequestService.createPurchaseRequest({
      ...body,
      tenant_id: context.tenantId || user.tenantId || '00000000-0000-0000-0000-000000000001',
      legal_company_id: context.legalCompanyId || user.companyId || 1,
      requested_by: user.username || 'system'
    });
    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
