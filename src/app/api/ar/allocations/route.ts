// src/app/api/ar/allocations/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { AllocationEngine } from '@/services/ar/allocation-engine';

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user, body }) => {
    const b = body as any;
    if (b.action === 'reverse') {
      const result = await AllocationEngine.reverseAllocation(
        { tenantId: user.tenantId, companyId: user.companyId || 1, username: user.username || 'user' },
        b.allocationId
      );
      return NextResponse.json({ result });
    } else if (b.action === 'auto') {
      const result = await AllocationEngine.autoAllocateOldestFirst(
        { tenantId: user.tenantId, companyId: user.companyId || 1, username: user.username || 'user' },
        b.receiptId
      );
      return NextResponse.json({ allocations: result });
    } else {
      const result = await AllocationEngine.allocateReceipt(
        { tenantId: user.tenantId, companyId: user.companyId || 1, username: user.username || 'user' },
        b.receiptId,
        b.allocations
      );
      return NextResponse.json({ allocations: result }, { status: 201 });
    }
  }
);
