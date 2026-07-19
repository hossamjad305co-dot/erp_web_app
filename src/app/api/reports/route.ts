import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { ReportEngine } from '@/services/report-engine';

export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    // Validate reportType FIRST before any permission checks
    const reportType = req.nextUrl.searchParams.get('type') || '';
    if (!reportType) {
      return NextResponse.json({ message: 'Report type query param is required. / نوع التقرير مطلوب' }, { status: 400 });
    }

    // Dynamic modules map to check permissions
    const reportPermissionsMap: Record<string, string> = {
      sales: 'Reports',
      purchase: 'Reports',
      inventory: 'Reports',
      customer_statement: 'Customers',
      supplier_statement: 'Suppliers',
      cashbox: 'Cashbox',
      expenses: 'Expenses',
      general_ledger: 'Reports',
      trial_balance: 'Reports',
      profit_loss: 'Reports',
      balance_sheet: 'Reports',
      low_stock: 'Products',
      best_selling: 'Reports',
      profit_by_product: 'Reports',
      sales_by_user: 'Reports',
      sales_returns: 'Reports',
      purchase_returns: 'Reports',
      customer_debts: 'Reports',
      supplier_debts: 'Reports',
    };

    const isDashboardReport = reportType === 'sales_dashboard' || reportType === 'chart_data' || reportType === 'dashboard_kpis';

    if (!isDashboardReport) {
      const targetModule = reportPermissionsMap[reportType] || 'Reports';
      const isAuthorized = await hasApiPermission(user, targetModule, 'view');
      
      if (!isAuthorized) {
        return NextResponse.json(
          { message: 'Access Denied: Insufficient permissions to view reports. / لا تملك صلاحية عرض هذا التقرير' },
          { status: 403 }
        );
      }
    }

    const params = await req.json();

    const reportData = await ReportEngine.compileReport(user.companyId, reportType, params);
    return NextResponse.json({ report: reportData });
  } catch (err: unknown) {
    const message = err instanceof Error ? (err as any).message : 'Internal Server Error';
    console.error('Report execution error:', err);
    return NextResponse.json({ message }, { status: 500 });
  }
}

