// src/app/api/documents/download/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { getStorageProvider } from '@/services/storage';
import { logAuditEvent } from '@/services/audit-service';

export async function GET(req: NextRequest) {
  return withContext(req, (context) => GET_handler(req, context));
}

async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const documentId = searchParams.get('id');

    if (!documentId) {
      return NextResponse.json({ message: 'Document ID is required.' }, { status: 400 });
    }

    const db = await getDb();

    // RLS limits queries to rows matching active tenant_id.
    const docs = await db.query<any>(
      `SELECT d.id, d.safe_display_name, dv.storage_path, dv.detected_mime_type
       FROM documents d
       JOIN document_versions dv ON dv.document_id = d.id
       WHERE d.id = ? AND d.status = 'Active' AND dv.upload_state = 'Active'`,
      [documentId]
    );

    if (docs.length === 0) {
      // Non-disclosing error response to prevent ID enumeration/brute forcing
      await logAuditEvent({
        action: 'Document Download Denied',
        entityType: 'Document',
        entityId: documentId,
        result: 'Denied',
        denialReasonCode: 'DOCUMENT_NOT_FOUND_OR_UNAUTHORIZED'
      });
      return NextResponse.json({ message: 'Document not found or access denied.' }, { status: 404 });
    }

    const doc = docs[0];
    const storage = getStorageProvider();

    // Generate signed download URL (valid for 5 minutes)
    const signedUrl = await storage.createSignedDownload(doc.storage_path, 300);

    // Audit download access
    await logAuditEvent({
      action: 'Document Download Access Granted',
      entityType: 'Document',
      entityId: documentId,
      result: 'Success',
      metadata: {
        safeDisplayName: doc.safe_display_name,
        storagePath: doc.storage_path
      }
    });

    // If local storage, redirect directly. Next.js/Browser handles the redirect.
    return NextResponse.redirect(new URL(signedUrl, req.url));
  } catch (err) {
    console.error('API Error in documents/download:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
