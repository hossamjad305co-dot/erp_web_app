// src/app/api/expenses/[id]/approve/route.ts
import { NextResponse } from 'next/server';
import { ExpenseService } from '@/services/ap/expense-service';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const tenantId = req.headers.get('x-tenant-id') || '00000000-0000-0000-0000-000000000001';
    const body = await req.json().catch(() => ({}));
    const result = await ExpenseService.approveExpense(Number(id), tenantId, body.approvedBy || 'manager');
    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
