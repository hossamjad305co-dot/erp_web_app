import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { generateFiscalPeriods, updatePeriodStatus } from '@/services/fiscal-year-service';

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const db = await getDb();
    const years = await db.query<any>(
      `SELECT id, fiscal_code as "fiscalCode", start_date as "startDate", end_date as "endDate", status, is_closed as "isClosed"
       FROM fiscal_years 
       WHERE tenant_id = ? AND legal_company_id = ? 
       ORDER BY start_date DESC`,
      [context.tenantId, context.companyId]
    );

    const { searchParams } = new URL(req.url);
    const fiscalYearId = searchParams.get('yearId');

    let periods: any[] = [];
    if (fiscalYearId) {
      periods = await db.query<any>(
        `SELECT id, period_number as "periodNumber", period_name as "periodName", start_date as "startDate", end_date as "endDate", status
         FROM fiscal_periods 
         WHERE tenant_id = ? AND legal_company_id = ? AND fiscal_year_id = ?
         ORDER BY period_number ASC`,
        [context.tenantId, context.companyId, Number(fiscalYearId)]
      );
    }

    return NextResponse.json({ fiscalYears: years, periods });
  } catch (err) {
    if (err instanceof MaintenanceModeError || (err && (err as any).code === 'MAINTENANCE_MODE')) {
      throw err;
    }
    console.error('API Error in fiscal-years GET:', err);
    return NextResponse.json({ message: 'An unexpected server error occurred.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Chart_of_Accounts', 'edit');
    if (!isAuthorized) {
      return NextResponse.json({ message: 'Access Denied' }, { status: 403 });
    }

    const { action, fiscalYearId, periodId, status, reason } = await req.json();

    if (action === 'generate_periods' && fiscalYearId) {
      const periods = await generateFiscalPeriods(
        {
          tenantId: context.tenantId,
          companyId: context.companyId,
          userId: user.userId || 1,
          username: user.username || 'User'
        },
        Number(fiscalYearId)
      );
      return NextResponse.json({ message: 'Fiscal periods generated successfully', periods });
    }

    if (action === 'update_period_status' && periodId && status) {
      const updated = await updatePeriodStatus(
        {
          tenantId: context.tenantId,
          companyId: context.companyId,
          userId: user.userId || 1,
          username: user.username || 'User'
        },
        Number(periodId),
        status,
        reason || 'User status change'
      );
      return NextResponse.json({ message: 'Period status updated', period: updated });
    }

    return NextResponse.json({ message: 'Invalid action or missing params' }, { status: 400 });
  } catch (err: any) {
    if (err instanceof MaintenanceModeError || (err && err.code === 'MAINTENANCE_MODE')) {
      throw err;
    }
    console.error('API Error in fiscal-years POST:', err);
    return NextResponse.json({ message: err.message || 'Server error' }, { status: 400 });
  }
}
