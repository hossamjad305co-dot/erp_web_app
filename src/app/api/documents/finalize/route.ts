// src/app/api/documents/finalize/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { getStorageProvider } from '@/services/storage';
import { validateFileContent } from '@/services/storage/validator';
import { logAuditEvent } from '@/services/audit-service';

export async function POST(req: NextRequest) {
  return withContext(req, (context) => POST_handler(req, context));
}

async function POST_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const { documentId, versionId } = await req.json();
    if (!documentId || !versionId) {
      return NextResponse.json({ message: 'documentId and versionId are required.' }, { status: 400 });
    }

    const db = await getDb();

    // RLS will enforce that the document is owned by the tenant.
    // Fetch pending metadata.
    const docs = await db.query<any>(
      `SELECT d.id, d.source_entity_type, d.source_entity_id, d.document_category,
              dv.storage_path, dv.original_filename, dv.declared_mime_type
       FROM documents d
       JOIN document_versions dv ON dv.document_id = d.id
       WHERE d.id = ? AND dv.id = ? AND dv.upload_state = 'Pending'`,
      [documentId, versionId]
    );

    if (docs.length === 0) {
      return NextResponse.json({ message: 'Pending document version not found.' }, { status: 404 });
    }

    const doc = docs[0];
    const storage = getStorageProvider();

    // Check if object exists in storage
    const exists = await storage.verifyObjectExists(doc.storage_path);
    if (!exists) {
      return NextResponse.json({ message: 'Uploaded file not found in storage bucket.' }, { status: 400 });
    }

    // Read file payload
    const fileBuffer = await storage.readObject(doc.storage_path);

    // Validate binary signatures and extension rules
    const validation = validateFileContent(fileBuffer, doc.original_filename, doc.declared_mime_type);
    if (!validation.isValid) {
      // Clean up invalid file from storage to prevent bloat
      await storage.deleteObject(doc.storage_path);

      await db.execute(
        `UPDATE document_versions SET upload_state = 'Failed' WHERE id = ?;`,
        [versionId]
      );

      await logAuditEvent({
        action: 'Document Upload Validation Failed',
        entityType: 'Document',
        entityId: documentId,
        result: 'Failure',
        denialReasonCode: 'INVALID_FILE_SIGNATURE',
        metadata: {
          originalFilename: doc.original_filename,
          declaredMime: doc.declared_mime_type,
          error: validation.error
        }
      });

      return NextResponse.json({
        message: validation.error || 'File validation failed.',
        code: 'INVALID_FILE_CONTENT'
      }, { status: 400 });
    }

    // Hash computation
    const crypto = require('crypto');
    const sha256Hash = crypto.createHash('sha256').update(fileBuffer).digest('hex');

    // Update document and version metadata status
    await db.execute(
      `UPDATE document_versions
       SET upload_state = 'Active',
           detected_mime_type = ?,
           detected_file_type = ?,
           sha256_hash = ?,
           finalized_at = CURRENT_TIMESTAMP
       WHERE id = ?;`,
      [validation.detectedMime, validation.detectedType, sha256Hash, versionId]
    );

    await db.execute(
      `UPDATE documents
       SET status = 'Active',
           current_version_id = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?;`,
      [versionId, documentId]
    );

    // Sync tenant subscription usage cache
    const { SubscriptionService } = await import('@/services/subscription-service');
    await SubscriptionService.syncTenantUsage(context.tenantId);

    // Secure proxy route serving file download
    const relativeUrl = `/api/documents/download?id=${documentId}`;

    if (doc.source_entity_type === 'branding') {
      const settingName = doc.source_entity_id === 'logo' ? 'Company Logo' :
                          doc.source_entity_id === 'stamp' ? 'Company Stamp' :
                          doc.source_entity_id === 'invoice_watermark' ? 'Invoice Watermark' :
                          doc.source_entity_id === 'report_watermark' ? 'Report Watermark' : doc.source_entity_id!;
      await db.execute(
        `INSERT INTO settings (name, company_id, value, description)
         VALUES (?, ?, ?, 'Company branding media file path')
         ON CONFLICT(company_id, name) DO UPDATE SET value = ?;`,
        [settingName, context.companyId || 1, relativeUrl, relativeUrl]
      );
    } else {
      // Map to attachments table for backward compatibility
      await db.execute(
        `INSERT INTO attachments (company_id, entity_type, entity_id, file_name, file_path)
         VALUES (?, ?, ?, ?, ?);`,
        [context.companyId || 1, doc.source_entity_type, doc.source_entity_id, doc.original_filename, relativeUrl]
      );
    }

    // Log success finalization audit event
    await logAuditEvent({
      action: 'Document Upload Finalized',
      entityType: 'Document',
      entityId: documentId,
      result: 'Success',
      metadata: {
        originalFilename: doc.original_filename,
        detectedMime: validation.detectedMime,
        fileSize: fileBuffer.length,
        sha256Hash
      }
    });

    return NextResponse.json({
      message: 'Attachment uploaded and verified successfully.',
      fileName: doc.original_filename,
      fileUrl: relativeUrl
    });
  } catch (err) {
    console.error('API Error in documents/finalize:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
