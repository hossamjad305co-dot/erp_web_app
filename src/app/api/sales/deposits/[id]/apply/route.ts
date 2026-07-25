// src/app/api/sales/deposits/[id]/apply/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { getDb } from '@/services/db';
import { DepositService } from '@/services/sales/deposit-service';

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user, body }) => {
    const db = await getDb();
    const service = new DepositService(db as any);
    const b = body as any;
    const parts = req.url.split('/');
    const id = parts[parts.length - 2];
    const application = await service.applyDeposit(id, b.invoice_id, parseFloat(b.amount), user.tenantId);
    return NextResponse.json({ message: 'Deposit applied to invoice successfully', application });
  }
);
