import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { AccountingEngine } from '@/services/accounting-engine';

export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Journal_Vouchers', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية إجراء إعادة تقييم العملات' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { transactionDate, closingRates, notes } = body;

    if (!transactionDate || !closingRates || typeof closingRates !== 'object' || Object.keys(closingRates).length === 0) {
      return NextResponse.json(
        { message: 'Date and closing rates are required. / التاريخ وأسعار الإقفال مطلوبة' },
        { status: 400 }
      );
    }

    const db = await getDb();
    await db.beginTransaction();

    try {
      const journalId = await AccountingEngine.runCurrencyRevaluation({
        companyId: user.companyId,
        transactionDate,
        closingRates,
        operator: user.username,
        notes
      }, db);

      // Log action in audit logs
      await db.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details) VALUES (?, ?, ?, ?)`,
        [
          user.companyId,
          user.username,
          'Currency Revaluation',
          `Ran currency revaluation for date ${transactionDate}. Journal ID: ${journalId || 'None (No adjustment needed)'}.`
        ]
      );

      await db.commit();

      return NextResponse.json({
        message: 'Currency revaluation completed successfully / تم إجراء إعادة تقييم العملات بنجاح',
        journalId
      });
    } catch (txErr) {
    if (txErr && ((txErr as any).name === 'MaintenanceModeError' || (txErr as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (txErr as any).messageAr || (txErr as any).message,
        messageEn: (txErr as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
      await db.rollback();
      throw txErr;
    }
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
    console.error('API Error in vouchers/revalue/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
