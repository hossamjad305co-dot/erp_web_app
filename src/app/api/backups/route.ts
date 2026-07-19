import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import path from 'path';
import fs from 'fs';

// GET list of available database backups
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Settings', 'view'); // Backups is under settings
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Admin permissions required. / لا تملك صلاحية عرض النسخ الاحتياطية' },
        { status: 403 }
      );
    }

    const db = await getDb();
    const rows = await db.query<any>(
      `SELECT id, backup_name, backup_date, file_path, status 
       FROM backups 
       WHERE company_id = ? 
       ORDER BY backup_date DESC`,
      [user.companyId]
    );

    // Simplify file path for client display (only show base name)
    const cleanedRows = rows.map((r) => ({
      id: r.id,
      backupName: r.backup_name,
      backupDate: r.backup_date,
      fileName: path.basename(r.file_path),
      status: r.status
    }));

    return NextResponse.json({ backups: cleanedRows });
  } catch (err) {
    console.error('API Error in backups/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST trigger backup or restore database
export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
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

    const { action, backupName, backupId, notes } = await req.json();

    const db = await getDb();

    if (action === 'backup') {
      if (!backupName) {
        return NextResponse.json({ message: 'Backup label name is required.' }, { status: 400 });
      }

      // Trigger DB abstraction backup
      const filePath = await db.backup(backupName.replace(/[^a-zA-Z0-9_]/g, '_'));

      // Get file size safely
      let fileSize = 0;
      try {
        const stats = fs.statSync(filePath);
        fileSize = stats.size;
      } catch {
        // File stats unavailable (e.g., Vercel serverless /tmp) — continue with size 0
      }

      // Log in backups table
      await db.execute(
        `INSERT INTO backups (company_id, backup_name, backup_date, file_path, file_size, status, created_by, notes) 
         VALUES (?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?);`,
        [user.companyId, backupName, filePath, fileSize, 'Success', user.username, notes || '']
      );

      // Audit Log
      await db.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details) 
         VALUES (?, ?, 'Backup Database', ?);`,
        [user.companyId, user.username, `Created backup: ${backupName} (${(fileSize / 1024 / 1024).toFixed(2)} MB)`]
      );

      return NextResponse.json({ message: 'Manual database backup completed successfully / تم إنشاء النسخة الاحتياطية بنجاح' });
    } 
    
    if (action === 'restore') {
      if (!backupId) {
        return NextResponse.json({ message: 'Backup ID is required for restore.' }, { status: 400 });
      }

      // Fetch backup file path
      const backupRows = await db.query<any>(
        `SELECT file_path, backup_name FROM backups WHERE id = ? AND company_id = ?`,
        [backupId, user.companyId]
      );

      if (backupRows.length === 0) {
        return NextResponse.json({ message: 'Backup file record not found.' }, { status: 404 });
      }

      const filePath = backupRows[0].file_path;
      const bName = backupRows[0].backup_name;

      // Restore database file copy
      await db.restore(filePath);

      // Update backup entry with restore info (connecting to new db instance after restore)
      const newDb = await getDb();
      await newDb.execute(
        `UPDATE backups SET restored_at = CURRENT_TIMESTAMP, restored_by = ? WHERE id = ?`,
        [user.username, backupId]
      );

      // Audit Log in new db
      await newDb.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details) 
         VALUES (?, ?, 'Restore Database', ?);`,
        [user.companyId, user.username, `Restored database backup: ${bName}`]
      );

      return NextResponse.json({ message: 'Database successfully restored / تمت استعادة النسخة الاحتياطية بنجاح' });
    }

    return NextResponse.json({ message: 'Invalid backup action.' }, { status: 400 });
  } catch (err) {
    console.error('API Error in backups/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
