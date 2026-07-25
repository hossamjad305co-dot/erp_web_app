// src/app/api/ar/statements/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { CustomerStatementService } from '@/services/ar/customer-statement-service';

export const GET = handleApiRoute(
  { requireAuth: true },
  async (req, { user }) => {
    const url = new URL(req.url);
    const customerId = url.searchParams.get('customerId') ? Number(url.searchParams.get('customerId')) : undefined;
    const startDate = url.searchParams.get('startDate') || undefined;
    const endDate = url.searchParams.get('endDate') || undefined;

    if (!customerId) {
      return NextResponse.json({ error: 'customerId is required' }, { status: 400 });
    }

    const statement = await CustomerStatementService.getCustomerStatement(
      { tenantId: user.tenantId, companyId: user.companyId || 1 },
      { customerId, startDate, endDate }
    );

    return NextResponse.json({ statement });
  }
);
