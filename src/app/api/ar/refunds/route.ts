// src/app/api/ar/refunds/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { RefundReversalService } from '@/services/ar/refund-reversal-service';

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user, body }) => {
    const refund = await RefundReversalService.processCustomerRefund(
      { tenantId: user.tenantId, companyId: user.companyId || 1, username: user.username || 'user' },
      body as any
    );
    return NextResponse.json({ refund }, { status: 201 });
  }
);
