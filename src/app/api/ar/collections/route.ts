// src/app/api/ar/collections/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { CollectionWorkspaceService } from '@/services/ar/collections-service';

export const GET = handleApiRoute(
  { requireAuth: true },
  async (req, { user }) => {
    const queue = await CollectionWorkspaceService.getCollectionQueue(
      { tenantId: user.tenantId, companyId: user.companyId || 1 },
      {}
    );
    return NextResponse.json({ queue });
  }
);

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user, body }) => {
    const b = body as any;
    if (b.action === 'assign') {
      const record = await CollectionWorkspaceService.assignCollector(
        { tenantId: user.tenantId, companyId: user.companyId || 1 },
        b.customerId || b.recordId,
        b.collectorId
      );
      return NextResponse.json({ record });
    } else if (b.action === 'promise') {
      const promise = await CollectionWorkspaceService.recordPromiseToPay(
        { tenantId: user.tenantId, companyId: user.companyId || 1, username: user.username || 'user' },
        {
          customerId: b.customerId,
          promisedAmount: b.promiseAmount || b.promisedAmount,
          promisedDate: b.promiseDate || b.promisedDate,
          notes: b.notes
        }
      );
      return NextResponse.json({ promise }, { status: 201 });
    } else {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }
  }
);
