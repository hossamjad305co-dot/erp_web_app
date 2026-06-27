import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/services/api-guard';
import { getDb } from '@/services/db';

export async function GET(req: NextRequest) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    if (user.role !== 'Administrator') {
      return NextResponse.json(
        { message: 'Access Denied: Admin permissions required. / غير مصرح لغير مسؤولي النظام' },
        { status: 403 }
      );
    }

    const db = await getDb();
    const rows = await db.query<any>(
      `SELECT id, operator, action_type, details, created_at 
       FROM audit_logs 
       WHERE company_id = ? 
       ORDER BY id DESC LIMIT 200`,
      [user.companyId]
    );

    return NextResponse.json({ auditLogs: rows });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
