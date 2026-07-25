import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
  }

  const db = await getDb();
  const companyRows = await db.query<any>(
    `SELECT name_ar, name_en FROM companies WHERE id = ?`,
    [user.companyId]
  );

  const companyName = companyRows.length > 0 ? companyRows[0].name_ar : 'Default Company';

  // Fetch permissions for client-side enforcement
  const permissions = await db.query<any>(
    `SELECT module_name, can_view, can_add, can_edit, can_delete, can_print, can_export 
     FROM permissions 
     WHERE role = ?`,
    [user.role]
  );

  return NextResponse.json({
    user: {
      ...user,
      tenantId: user.tenantId,
      companyName,
      permissions,
    },
  });
}
