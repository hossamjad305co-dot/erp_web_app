// src/app/api/crm/opportunities/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { getDb } from '@/services/db';
import { OpportunityService } from '@/services/crm/opportunity-service';

export const GET = handleApiRoute(
  { requireAuth: true },
  async (req, { user }) => {
    const db = await getDb();
    const res = await db.query('SELECT * FROM crm_opportunities WHERE tenant_id = ? ORDER BY created_at DESC', [user.tenantId]);
    return NextResponse.json({ opportunities: res });
  }
);

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user, body }) => {
    const db = await getDb();
    const service = new OpportunityService(db as any);
    const b = body as any;
    const opp = await service.createOpportunity({
      tenant_id: user.tenantId,
      legal_company_id: user.companyId,
      opportunity_code: b.opportunity_code || `OPP-${Date.now()}`,
      title: b.title,
      expected_amount: b.expected_amount || b.amount || 0,
      pipeline_id: b.pipeline_id,
      stage_id: b.stage_id,
      customer_id: b.customer_id,
      lead_id: b.lead_id
    });
    return NextResponse.json({ opportunity: opp }, { status: 201 });
  }
);
