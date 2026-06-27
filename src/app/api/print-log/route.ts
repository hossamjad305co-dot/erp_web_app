import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/services/api-guard';
import { getDb } from '@/services/db';

export async function POST(req: NextRequest) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const body = await req.json();
    const { documentType, documentNumber, actionType } = body; // actionType: 'Print' or 'Export PDF'

    if (!documentType || !documentNumber || !actionType) {
      return NextResponse.json(
        { message: 'Document type, number, and action type are required.' },
        { status: 400 }
      );
    }

    const db = await getDb();
    await db.execute(
      `INSERT INTO print_logs (company_id, document_type, document_number, operator, action_type)
       VALUES (?, ?, ?, ?, ?);`,
      [
        user.companyId,
        documentType,
        documentNumber,
        user.username,
        actionType
      ]
    );

    return NextResponse.json({ message: 'Print log recorded successfully / تم تسجيل سجل الطباعة بنجاح' });
  } catch (err: any) {
    console.error('Print log API error:', err);
    return NextResponse.json({ message: err.message || 'Internal Server Error' }, { status: 500 });
  }
}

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
      `SELECT id, document_type, document_number, operator, action_type, created_at
       FROM print_logs
       WHERE company_id = ?
       ORDER BY id DESC LIMIT 200`,
      [user.companyId]
    );

    return NextResponse.json({ printLogs: rows });
  } catch (err: any) {
    console.error('Print log GET API error:', err);
    return NextResponse.json({ message: err.message || 'Internal Server Error' }, { status: 500 });
  }
}

