// src/app/api/documents/upload-auth/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { getStorageProvider } from '@/services/storage';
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

    const body = await req.json();
    const { category, sourceEntityType, sourceEntityId, fileName, sizeBytes, mimeType } = body;

    if (!category || !sourceEntityType || !sourceEntityId || !fileName || !sizeBytes || !mimeType) {
      return NextResponse.json({ message: 'Missing required upload parameters.' }, { status: 400 });
    }

    // Check storage quota
    const { SubscriptionService } = await import('@/services/subscription-service');
    try {
      await SubscriptionService.checkQuota(context.tenantId, 'storage', Number(sizeBytes));
    } catch (quotaErr: any) {
      if (quotaErr.message.includes('QUOTA_EXCEEDED') || quotaErr.message.includes('SUBSCRIPTION_INACTIVE')) {
        return NextResponse.json({ message: quotaErr.message }, { status: 403 });
      }
      throw quotaErr;
    }

    // Strict validation of sourceEntityType
    const allowedSourceTypes = ['Invoice', 'Voucher', 'Partner', 'Employee', 'branding', 'General'];
    if (!allowedSourceTypes.includes(sourceEntityType)) {
      return NextResponse.json({ message: 'Invalid source entity type / نوع سجل غير صالح' }, { status: 400 });
    }

    const db = await getDb();
    const docId = crypto.randomUUID();
    const versionId = crypto.randomUUID();

    // Secure opaque server-generated storage path structure
    // structure: tenants/{tenantId}/objects/{documentId}/versions/{versionId}
    const ext = fileName.split('.').pop() || '';
    const storagePath = `tenants/${context.tenantId}/objects/${docId}/versions/${versionId}.${ext}`;

    const storage = getStorageProvider();

    // Get upload url authorization from active provider
    const authResult = await storage.createUploadAuthorization(storagePath, sizeBytes, mimeType);

    // Save pending document tracking metadata
    await db.execute(
      `INSERT INTO documents (
        id, tenant_id, legal_company_id, source_entity_type, source_entity_id,
        document_category, safe_display_name, uploader_user_id, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending');`,
      [docId, context.tenantId, context.companyId || null, sourceEntityType, sourceEntityId, category, fileName, user.userId]
    );

    await db.execute(
      `INSERT INTO document_versions (
        id, document_id, version_number, original_filename, normalized_display_filename,
        storage_provider, storage_bucket, storage_path, declared_mime_type, detected_mime_type,
        detected_file_type, extension, size_bytes, sha256_hash, upload_state
      ) VALUES (?, ?, 1, ?, ?, ?, 'private-documents', ?, ?, 'pending', 'pending', ?, ?, 'pending', 'Pending');`,
      [versionId, docId, fileName, fileName, process.env.STORAGE_PROVIDER || 'local', storagePath, mimeType, ext, sizeBytes]
    );

    // Log upload authorization audit event
    await logAuditEvent({
      action: 'Document Upload Authorization Requested',
      entityType: 'Document',
      entityId: docId,
      result: 'Success',
      metadata: {
        category,
        sourceEntityType,
        sourceEntityId,
        fileName,
        storagePath
      }
    });

    return NextResponse.json({
      documentId: docId,
      versionId,
      uploadUrl: authResult.uploadUrl,
      token: authResult.token,
      headers: authResult.headers || {},
      storagePath
    });
  } catch (err) {
    console.error('API Error in documents/upload-auth:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
