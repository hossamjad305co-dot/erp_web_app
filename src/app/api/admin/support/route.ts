// src/app/api/admin/support/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '../../../../services/api-guard';
import { SupportService } from '../../../../services/support-service';

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const isImpersonating = !!user.isSupportImpersonating;
    return NextResponse.json({
      isImpersonating,
      operatorUserId: isImpersonating ? user.userId : null,
      targetTenantId: isImpersonating ? user.tenantId : null,
      ticketReference: isImpersonating ? user.ticketReference : null
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ message: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getRequestUser(req);
    if (!user || (user.role !== 'PlatformOperator' && user.role !== 'SupportAgent')) {
      return NextResponse.json(
        { message: 'Forbidden: Impersonation access restricted to Platform Operators or Support Agents.' },
        { status: 403 }
      );
    }

    if (user.isSupportImpersonating) {
      return NextResponse.json(
        { message: 'Conflict: Already active in an impersonating session. Terminate first.' },
        { status: 409 }
      );
    }

    const body = await req.json();
    const { targetTenantId, ticketReference, notes, emergencyOverride } = body;

    if (!targetTenantId || !ticketReference || !notes) {
      return NextResponse.json({ message: 'Missing targetTenantId, ticketReference, or notes' }, { status: 400 });
    }

    // Extract client IP and User-Agent
    const ipAddress = req.headers.get('x-forwarded-for')?.split(',')[0] || '127.0.0.1';
    const userAgent = req.headers.get('user-agent') || 'unknown';

    const { token, expiresAt } = await SupportService.startImpersonation(
      user.userId,
      targetTenantId,
      ticketReference,
      notes,
      ipAddress,
      userAgent,
      !!emergencyOverride
    );

    const response = NextResponse.json({
      message: 'Impersonation session established successfully / تم بدء جلسة الدعم الفني بنجاح',
      token,
      expiresAt
    });

    response.cookies.set('token', token, {
      path: '/',
      httpOnly: true,
      expires: expiresAt,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production'
    });

    return response;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ message: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    if (!user.isSupportImpersonating) {
      return NextResponse.json({ message: 'No active impersonation session found' }, { status: 400 });
    }

    await SupportService.terminateImpersonation(user.userId, user.tenantId);

    const response = NextResponse.json({
      message: 'Impersonation session terminated successfully / تم إنهاء جلسة الدعم الفني بنجاح'
    });

    response.cookies.delete('token');
    return response;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ message: msg }, { status: 500 });
  }
}
