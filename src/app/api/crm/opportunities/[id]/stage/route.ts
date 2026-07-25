// src/app/api/crm/opportunities/[id]/stage/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { getDb } from '@/services/db';
import { OpportunityService } from '@/services/crm/opportunity-service';

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user, body }) => {
    const db = await getDb();
    const service = new OpportunityService(db as any);
    const b = body as any;
    const parts = req.url.split('/');
    const id = parts[parts.length - 2];
    const opp = await service.changeStage(id, b.stage_id, user.tenantId, user.userId);
    return NextResponse.json({ message: 'Opportunity stage updated', opportunity: opp });
  }
);
