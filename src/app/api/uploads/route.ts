// src/app/api/uploads/route.ts
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  return NextResponse.json(
    {
      message: 'Deprecated: This endpoint is disabled. Use the secure upload workflow (/api/documents/upload-auth and finalize) instead. / لقد تم إيقاف هذا المسار. يرجى استخدام نظام رفع الملفات الآمن الجديد.',
      code: 'ENDPOINT_DEPRECATED'
    },
    { status: 410 }
  );
}
