// src/app/api/expenses/route.ts
import { NextResponse } from 'next/server';
import { getDb } from '@/services/db';
import { ExpenseService } from '@/services/ap/expense-service';

export async function GET(req: Request) {
  try {
    const db = await getDb();
    const tenantId = req.headers.get('x-tenant-id') || '00000000-0000-0000-0000-000000000001';

    const expenses = await db.query(
      `SELECT e.id, e.amount, e.tax, e.currency, e.payment_method, e.description, e.approval_status, e.created_at, e.created_by,
              s.name as vendor_name, c.name as customer_name
       FROM expenses e
       LEFT JOIN suppliers s ON e.vendor_id = s.id AND e.tenant_id = s.tenant_id
       LEFT JOIN customers c ON e.customer_id = c.id AND e.tenant_id = c.tenant_id
       WHERE e.tenant_id = ?
       ORDER BY e.created_at DESC`,
      [tenantId]
    );

    return NextResponse.json({ success: true, data: expenses });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const tenantId = req.headers.get('x-tenant-id') || body.tenantId || '00000000-0000-0000-0000-000000000001';

    const exp = await ExpenseService.createExpense({
      ...body,
      tenantId,
      legalCompanyId: body.legalCompanyId || 1
    });

    return NextResponse.json({ success: true, data: exp }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
