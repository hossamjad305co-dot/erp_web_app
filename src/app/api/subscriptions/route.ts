// src/app/api/subscriptions/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { SubscriptionService } from '@/services/subscription-service';

export async function GET(req: NextRequest) {
  return withContext(req, (context) => GET_handler(req, context));
}

async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    // Force synchronization of usage caches to reflect exact active states
    await SubscriptionService.syncTenantUsage(context.tenantId);

    const subscription = await SubscriptionService.getTenantSubscription(context.tenantId);
    const usage = await SubscriptionService.getTenantUsage(context.tenantId);

    return NextResponse.json({
      subscription,
      usage
    });
  } catch (err: any) {
    console.error('API Error in subscriptions route:', err);
    return NextResponse.json(
      { message: err.message || 'An unexpected server error occurred.' },
      { status: 500 }
    );
  }
}
