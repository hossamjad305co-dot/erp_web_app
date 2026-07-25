// src/app/api/ar/receipts/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { ReceiptService } from '@/services/ar/receipt-service';

export const GET = handleApiRoute(
  { requireAuth: true },
  async (req, { user }) => {
    const url = new URL(req.url);
    const customerId = url.searchParams.get('customerId') ? Number(url.searchParams.get('customerId')) : undefined;
    const status = url.searchParams.get('status') || undefined;

    const receipts = await ReceiptService.getReceipts(
      { tenantId: user.tenantId, companyId: user.companyId || 1 },
      { customerId, status }
    );
    return NextResponse.json({ receipts });
  }
);

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user, body }) => {
    const receipt = await ReceiptService.createAndPostReceipt(
      { tenantId: user.tenantId, companyId: user.companyId || 1, username: user.username || 'user' },
      body as any
    );
    return NextResponse.json({ receipt }, { status: 201 });
  }
);
