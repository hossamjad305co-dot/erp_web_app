import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const db = await getDb();
    const roles = await db.query<any>('SELECT role, description FROM roles ORDER BY role ASC');
    const permissions = await db.query<any>('SELECT id, role, module_name, can_view, can_add, can_edit, can_delete, can_print, can_export FROM permissions');

    return NextResponse.json({ roles, permissions });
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
    console.error('API Error in roles/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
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

    // Role administration requires Admin role
    if (user.role !== 'Administrator') {
      return NextResponse.json(
        { message: 'Access Denied: Admin permissions required. / غير مصرح لغير المسؤولين' },
        { status: 403 }
      );
    }

    const { role, permissions } = await req.json();

    if (!role || !Array.isArray(permissions)) {
      return NextResponse.json(
        { message: 'Required fields are missing or invalid. / مدخلات غير صحيحة' },
        { status: 400 }
      );
    }

    const db = await getDb();

    await db.beginTransaction();
    try {
      // Delete existing permissions for this role
      await db.execute('DELETE FROM permissions WHERE role = ?', [role]);

      // Insert new permissions
      for (const perm of permissions) {
        await db.execute(
          `INSERT INTO permissions (role, module_name, can_view, can_add, can_edit, can_delete, can_print, can_export)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            role,
            perm.module_name,
            perm.can_view || 'No',
            perm.can_add || 'No',
            perm.can_edit || 'No',
            perm.can_delete || 'No',
            perm.can_print || 'No',
            perm.can_export || 'No'
          ]
        );
      }

      await db.commit();
      return NextResponse.json({ message: 'Permissions updated successfully / تم تحديث الصلاحيات بنجاح' });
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
      await db.rollback();
      throw err;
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
    console.error('API Error in roles/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
