import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AppError } from './errors';

export function handleServerError(err: unknown, context: string): NextResponse {
  // Log detailed error context on the server side
  console.error(`[SERVER ERROR] in ${context}:`, err);

  if (err instanceof Error && (err.name === 'MaintenanceModeError' || (err as any).code === 'MAINTENANCE_MODE')) {
    const mErr = err as any;
    return new NextResponse(
      JSON.stringify({
        message: mErr.messageAr,
        messageEn: mErr.messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }),
      {
        status: 503,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': mErr.retryAfter || '120',
          'Cache-Control': 'no-store'
        }
      }
    ) as any;
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        message: 'Validation failed. / فشل التحقق من البيانات.',
        errors: err.issues.map(e => ({
          path: e.path.join('.'),
          message: e.message,
        })),
      },
      { status: 400 }
    );
  }

  if (err instanceof AppError) {
    return NextResponse.json(
      { message: err.message },
      { status: err.status }
    );
  }

  // Return generic error message to user, concealing database and application metadata
  return NextResponse.json(
    {
      message: 'An unexpected internal server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.',
    },
    { status: 500 }
  );
}
