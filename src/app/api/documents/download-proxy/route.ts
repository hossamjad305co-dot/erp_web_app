// src/app/api/documents/download-proxy/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getStorageProvider } from '@/services/storage';
import crypto from 'crypto';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const key = searchParams.get('key');
    const expires = searchParams.get('expires');
    const sig = searchParams.get('sig');

    if (!key || !expires || !sig) {
      return NextResponse.json({ message: 'Missing signed download parameters.' }, { status: 400 });
    }

    // Verify expiration
    const now = Math.floor(Date.now() / 1000);
    if (now > Number(expires)) {
      return NextResponse.json({ message: 'Signed URL has expired. / انتهت صلاحية الرابط' }, { status: 403 });
    }

    // Recompute signature and compare
    const secret = process.env.JWT_SECRET || 'secret';
    const signPayload = `${key}:${expires}`;
    const expectedSig = crypto.createHmac('sha256', secret).update(signPayload).digest('hex');

    if (sig !== expectedSig) {
      return NextResponse.json({ message: 'Invalid URL signature. / توقيع الرابط غير صالح' }, { status: 403 });
    }

    const storage = getStorageProvider();
    const exists = await storage.verifyObjectExists(key);
    if (!exists) {
      return NextResponse.json({ message: 'File not found in storage.' }, { status: 404 });
    }

    const buffer = await storage.readObject(key);

    // Set headers to serve file safely
    const ext = key.split('.').pop()?.toLowerCase() || '';
    const mimeMap: Record<string, string> = {
      pdf: 'application/pdf',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      csv: 'text/csv'
    };

    const contentType = mimeMap[ext] || 'application/octet-stream';
    const filename = key.split('/').pop() || 'file';

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${encodeURIComponent(filename)}"`,
        'Cache-Control': 'private, no-store'
      }
    });
  } catch (err) {
    console.error('API Error in download-proxy:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred.' },
      { status: 500 }
    );
  }
}
