import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import fs from 'fs';
import path from 'path';
import { assertApplicationWritesAllowed } from '@/services/maintenance/core';

export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const entityType = formData.get('entityType') as string | null; // 'Invoice', 'Voucher', 'Partner'
    const entityId = formData.get('entityId') as string | null;

    if (!file || !entityType || !entityId) {
      return NextResponse.json(
        { message: 'File, entityType, and entityId are required. / ملف مرفق وتفاصيل السجل مطلوبة' },
        { status: 400 }
      );
    }

    // Ensure uploads folder exists in public directory so browser can serve it
    const uploadDir = path.join(process.cwd(), 'public', 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const fileExtension = path.extname(file.name);
    const hashName = `${entityType.toLowerCase()}_${entityId.replace(/[^a-zA-Z0-9_-]/g, '_')}_${Date.now()}${fileExtension}`;
    const filePath = path.join(uploadDir, hashName);

    // Write file data
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    await fs.promises.writeFile(filePath, buffer);

    const relativeUrl = `/uploads/${hashName}`;

    const db = await getDb();
    if (entityType === 'branding') {
      const settingName = entityId === 'logo' ? 'Company Logo' :
                          entityId === 'stamp' ? 'Company Stamp' :
                          entityId === 'invoice_watermark' ? 'Invoice Watermark' :
                          entityId === 'report_watermark' ? 'Report Watermark' : entityId!;
      await db.execute(
        `INSERT INTO settings (name, company_id, value, description)
         VALUES (?, ?, ?, 'Company branding media file path')
         ON CONFLICT(company_id, name) DO UPDATE SET value = ?;`,
        [settingName, user.companyId, relativeUrl, relativeUrl]
      );
    } else {
      // Log attachment in database
      await db.execute(
        `INSERT INTO attachments (company_id, entity_type, entity_id, file_name, file_path) 
         VALUES (?, ?, ?, ?, ?);`,
        [user.companyId, entityType || 'General', entityId || '0', file.name, relativeUrl]
      );
    }

    return NextResponse.json({
      message: 'Attachment uploaded successfully / تم رفع المرفق بنجاح',
      fileName: file.name,
      fileUrl: relativeUrl
    });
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
    console.error('API Error in uploads/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
