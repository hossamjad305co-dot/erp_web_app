import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { createCostCenter, setAccountDimensionRule } from '@/services/dimension-service';

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const db = await getDb();

    const branches = await db.query<any>(
      `SELECT id, branch_code as code, name_ar, name_en 
       FROM branches 
       WHERE tenant_id = ? AND legal_company_id = ?`,
      [context.tenantId, context.companyId]
    );

    const costCenters = await db.query<any>(
      `SELECT id, code, name_ar, name_en, branch_id as "branchId", department_id as "departmentId", status 
       FROM cost_centers 
       WHERE tenant_id = ? AND legal_company_id = ?`,
      [context.tenantId, context.companyId]
    );

    const rules = await db.query<any>(
      `SELECT id, account_id as "accountId", dimension_type as "dimensionType", is_required as "isRequired" 
       FROM account_dimension_rules 
       WHERE tenant_id = ? AND legal_company_id = ?`,
      [context.tenantId, context.companyId]
    );

    return NextResponse.json({ branches, costCenters, rules });
  } catch (err) {
    if (err instanceof MaintenanceModeError || (err && (err as any).code === 'MAINTENANCE_MODE')) {
      throw err;
    }
    console.error('API Error in dimensions GET:', err);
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

    const { type, code, nameAr, nameEn, branchId, departmentId, accountId, dimensionType, isRequired } = await req.json();

    if (type === 'cost_center') {
      if (!code || !nameAr || !nameEn) {
        return NextResponse.json({ message: 'Missing required cost center fields' }, { status: 400 });
      }

      const cc = await createCostCenter(
        {
          tenantId: context.tenantId,
          companyId: context.companyId,
          userId: user.userId || 1,
          username: user.username || 'User'
        },
        {
          code,
          nameAr,
          nameEn,
          branchId: branchId ? Number(branchId) : null,
          departmentId: departmentId ? Number(departmentId) : null
        }
      );

      return NextResponse.json({ message: 'Cost center created successfully', costCenter: cc });
    }

    if (type === 'dimension_rule') {
      if (!accountId || !dimensionType) {
        return NextResponse.json({ message: 'Missing accountId or dimensionType' }, { status: 400 });
      }

      const rule = await setAccountDimensionRule(
        {
          tenantId: context.tenantId,
          companyId: context.companyId,
          userId: user.userId || 1,
          username: user.username || 'User'
        },
        Number(accountId),
        dimensionType,
        !!isRequired
      );

      return NextResponse.json({ message: 'Dimension rule saved', rule });
    }

    return NextResponse.json({ message: 'Invalid payload type' }, { status: 400 });
  } catch (err: any) {
    if (err instanceof MaintenanceModeError || (err && err.code === 'MAINTENANCE_MODE')) {
      throw err;
    }
    console.error('API Error in dimensions POST:', err);
    return NextResponse.json({ message: err.message || 'Server error' }, { status: 400 });
  }
}
