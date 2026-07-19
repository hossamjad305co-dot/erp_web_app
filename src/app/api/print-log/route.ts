import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';

export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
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
  } catch (err) {
    if (err && ((err as any).name === 'MaintenanceModeError' || (err as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (err as any).messageAr || (err as any).message,
        messageEn: (err as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
    console.error('API Error in print-log/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const docNo = searchParams.get('docNo');

    if (!docNo && user.role !== 'Administrator') {
      return NextResponse.json(
        { message: 'Access Denied: Admin permissions required. / غير مصرح لغير مسؤولي النظام' },
        { status: 403 }
      );
    }

    const db = await getDb();
    let rows;
    if (docNo) {
      rows = await db.query<any>(
        `SELECT id, document_type, document_number, operator, action_type, created_at
         FROM print_logs
         WHERE company_id = ? AND document_number = ?
         ORDER BY id DESC`,
        [user.companyId, docNo]
      );
    } else {
      rows = await db.query<any>(
        `SELECT id, document_type, document_number, operator, action_type, created_at
         FROM print_logs
         WHERE company_id = ?
         ORDER BY id DESC LIMIT 200`,
        [user.companyId]
      );
    }

    return NextResponse.json({ printLogs: rows });
  } catch (err) {
    if (err && ((err as any).name === 'MaintenanceModeError' || (err as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (err as any).messageAr || (err as any).message,
        messageEn: (err as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
    console.error('API Error in print-log/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

