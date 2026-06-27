import { NextRequest } from 'next/server';
import { AuthHelper, UserSession } from './auth-helper';
import { dbService } from './db';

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
