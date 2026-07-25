// src/app/api/crm/activities/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { getDb } from '@/services/db';
import { ActivityService } from '@/services/crm/activity-service';

export const GET = handleApiRoute(
  { requireAuth: true },
  async (req, { user }) => {
    const db = await getDb();
    const res = await db.query('SELECT * FROM crm_activities WHERE tenant_id = ? ORDER BY created_at DESC', [user.tenantId]);
    return NextResponse.json({ activities: res });
  }
);

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user, body }) => {
    const db = await getDb();
    const service = new ActivityService(db as any);
    const b = body as any;
    const activity = await service.createActivity({
      tenant_id: user.tenantId,
      activity_type: b.activity_type || 'Call',
      subject: b.subject || 'Sales Call',
      description: b.description,
      lead_id: b.lead_id,
      opportunity_id: b.opportunity_id,
      customer_id: b.customer_id,
      user_id: user.userId
    });
    return NextResponse.json({ activity }, { status: 201 });
  }
);
