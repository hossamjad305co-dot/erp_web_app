import { NextRequest, NextResponse } from 'next/server';
import { AuthHelper, UserSession } from './auth-helper';
import { dbService } from './db';
import { contextStorage } from './context-store';
import { resolveAndValidateContext } from './context-resolver';
import { ActiveContext } from '../types/tenant';

// Extract and verify token from request cookies
export async function getRequestUser(req: NextRequest): Promise<UserSession | null> {
  const tokenCookie = req.cookies.get('token')?.value;
  if (!tokenCookie) {
    // Check Authorization header as fallback
    const authHeader = req.headers.get('authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      return AuthHelper.verifyToken(token);
    }
    return null;
  }

  return AuthHelper.verifyToken(tokenCookie);
}

// Enforce role-based module permissions against the permissions matrix in database
export async function hasApiPermission(
  user: UserSession,
  moduleName: string,
  action: 'view' | 'add' | 'edit' | 'delete' | 'print' | 'export'
): Promise<boolean> {
  if (user.role === 'Administrator') return true;

  const colMap = {
    view: 'can_view',
    add: 'can_add',
    edit: 'can_edit',
    delete: 'can_delete',
    print: 'can_print',
    export: 'can_export',
  };

  const colName = colMap[action];
  if (!colName) return false;

  await dbService.initialize();

  // 1. Check exact module permissions
  const exactPerms = await dbService.query<any>(
    `SELECT ${colName} as val FROM permissions WHERE role = ? AND module_name = ?`,
    [user.role, moduleName]
  );

  if (exactPerms.length > 0 && exactPerms[0].val === 'Yes') {
    return true;
  }

  // 2. Check wildcard permissions
  const wildcardPerms = await dbService.query<any>(
    `SELECT ${colName} as val FROM permissions WHERE role = ? AND module_name = '*'`,
    [user.role]
  );

  if (wildcardPerms.length > 0 && wildcardPerms[0].val === 'Yes') {
    return true;
  }

  return false;
}

export async function withContext(
  req: NextRequest,
  handler: (context: ActiveContext) => Promise<NextResponse>
): Promise<NextResponse> {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const requestedTenantId = user.tenantId;
    const requestedCompanyId = Number(searchParams.get('companyId') || user.companyId);
    const requestedBranchId = Number(searchParams.get('branchId') || 0) || undefined;
    const requestedFiscalYearId = Number(searchParams.get('fiscalYearId') || 0) || undefined;
    const requestedWarehouseId = Number(searchParams.get('warehouseId') || 0) || undefined;

    const context = await resolveAndValidateContext(
      user.userId,
      requestedTenantId,
      requestedCompanyId,
      requestedBranchId,
      requestedFiscalYearId,
      undefined,
      undefined,
      requestedWarehouseId,
      user.version
    );

    return await contextStorage.run(context, async () => {
      return await handler(context);
    });
  } catch (err: any) {
    if (err && err.code === 'MAINTENANCE_MODE') {
      return NextResponse.json({ message: err.message, code: err.code }, { status: 503 });
    }
    return NextResponse.json({ message: err.message || 'Forbidden / غير مسموح بالدخول', code: err.code || 'CLIENT_DENIED' }, { status: 403 });
  }
}
