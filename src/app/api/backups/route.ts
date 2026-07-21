// src/app/api/backups/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { exportTenantBackup, restoreTenantBackup } from '@/services/backup-service';
import { logAuditEvent } from '@/services/audit-service';

// GET list of available tenant database backup packages
export async function GET(req: NextRequest) {
  return withContext(req, (context) => GET_handler(req, context));
}

async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Settings', 'view');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Admin permissions required. / لا تملك صلاحية عرض النسخ الاحتياطية' },
        { status: 403 }
      );
    }

    const db = await getDb();

    // RLS forces filtering by tenant_id
    const rows = await db.query<any>(
      `SELECT id, package_name, created_by, file_size, created_at, notes
       FROM tenant_backup_packages
       WHERE deleted_at IS NULL
       ORDER BY created_at DESC`
    );

    const backups = rows.map((r) => ({
      id: r.id,
      fileName: r.package_name,
      createdBy: r.created_by,
      fileSize: `${(Number(r.file_size) / 1024).toFixed(2)} KB`,
      createdAt: r.created_at,
      notes: r.notes
    }));

    return NextResponse.json({ backups });
  } catch (err) {
    console.error('API Error in backups/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST trigger tenant-isolated backup or restore
export async function POST(req: NextRequest) {
  return withContext(req, (context) => POST_handler(req, context));
}

async function POST_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Settings', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Admin permissions required. / لا تملك صلاحية إدارة النسخ الاحتياطية' },
        { status: 403 }
      );
    }

    const { action, notes, backupId } = await req.json();

    if (action === 'backup') {
      // Trigger secure tenant-isolated export (Never dump other tenants)
      const filePath = await exportTenantBackup(context.tenantId, user.username, notes);

      await logAuditEvent({
        action: 'Tenant Backup Package Exported',
        entityType: 'BackupPackage',
        entityId: '0',
        result: 'Success',
        metadata: {
          filePath,
          notes
        }
      });

      return NextResponse.json({
        message: 'Tenant backup created successfully / تم إنشاء النسخة الاحتياطية بنجاح'
      });
    }

    if (action === 'restore') {
      return NextResponse.json(
        { message: 'Replacement restore into an active existing tenant is disabled. Restores are allowed only via disposable sandbox or new-tenant paths.' },
        { status: 403 }
      );
    }

    return NextResponse.json({ message: 'Invalid backup action.' }, { status: 400 });
  } catch (err: any) {
    console.error('API Error in backups/route.ts (POST):', err);
    return NextResponse.json(
      { message: err.message || 'An unexpected server error occurred.' },
      { status: 500 }
    );
  }
}
