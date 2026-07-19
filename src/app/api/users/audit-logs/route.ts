import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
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
  } catch (err) {
    console.error('API Error in users/audit-logs/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
