// src/app/api/sales/deposits/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { getDb } from '@/services/db';
import { DepositService } from '@/services/sales/deposit-service';

export const GET = handleApiRoute(
  { requireAuth: true },
  async (req, { user }) => {
    const db = await getDb();
    const res = await db.query('SELECT * FROM customer_deposits WHERE tenant_id = ? ORDER BY created_at DESC', [user.tenantId]);
    return NextResponse.json({ deposits: res });
  }
);

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user, body }) => {
    const db = await getDb();
    const service = new DepositService(db as any);
    const b = body as any;
    const deposit = await service.createDeposit({
      tenant_id: user.tenantId,
      legal_company_id: user.companyId,
      deposit_number: b.deposit_number || `DEP-${Date.now()}`,
      deposit_date: b.deposit_date || new Date().toISOString().split('T')[0],
      customer_id: b.customer_id,
      amount: b.amount,
      currency: b.currency || 'ILS'
    });
    return NextResponse.json({ deposit }, { status: 201 });
  }
);
