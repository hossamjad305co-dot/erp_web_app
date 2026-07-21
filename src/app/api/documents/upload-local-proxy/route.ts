// src/app/api/documents/upload-local-proxy/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/services/api-guard';
import { getStorageProvider } from '@/services/storage';

export async function PUT(req: NextRequest) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const key = searchParams.get('key');

    if (!key) {
      return NextResponse.json({ message: 'Missing storage key parameter.' }, { status: 400 });
    }

    // Verify key path safety to prevent directory traversal
    if (key.includes('..') || key.includes('\0')) {
      return NextResponse.json({ message: 'Directory traversal block.' }, { status: 403 });
    }

    const arrayBuf = await req.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);

    const storage = getStorageProvider();

    // Write directly to local storage provider
    const contentType = req.headers.get('content-type') || 'application/octet-stream';
    await storage.writeObject(key, buffer, contentType);

    return NextResponse.json({ message: 'Local upload proxy success.' });
  } catch (err) {
    console.error('API Error in upload-local-proxy:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred.' },
      { status: 500 }
    );
  }
}
