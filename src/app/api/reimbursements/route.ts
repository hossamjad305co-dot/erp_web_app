// src/app/api/reimbursements/route.ts
import { NextResponse } from 'next/server';
import { getDb } from '@/services/db';
import { ExpenseService } from '@/services/ap/expense-service';

export async function GET(req: Request) {
  try {
    const db = await getDb();
    const tenantId = req.headers.get('x-tenant-id') || '00000000-0000-0000-0000-000000000001';

    const items = await db.query(
      `SELECT employee_id, COUNT(*) as expense_count, SUM(amount) as total_reimbursable
       FROM expenses
       WHERE tenant_id = ? AND is_employee_paid = true AND is_reimbursed = false
       GROUP BY employee_id`,
      [tenantId]
    );

    return NextResponse.json({ success: true, data: items });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const tenantId = req.headers.get('x-tenant-id') || body.tenantId || '00000000-0000-0000-0000-000000000001';

    const result = await ExpenseService.processReimbursement(
      Number(body.employeeId),
      tenantId,
      body.legalCompanyId || 1,
      Number(body.amount),
      body.paidBy || 'system'
    );

    return NextResponse.json({ success: true, data: result }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
