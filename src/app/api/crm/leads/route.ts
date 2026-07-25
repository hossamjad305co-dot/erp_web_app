// src/app/api/crm/leads/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { getDb } from '@/services/db';
import { LeadService } from '@/services/crm/lead-service';

export const GET = handleApiRoute(
  { requireAuth: true },
  async (req, { user }) => {
    const db = await getDb();
    const res = await db.query('SELECT * FROM crm_leads WHERE tenant_id = ? ORDER BY created_at DESC', [user.tenantId]);
    return NextResponse.json({ leads: res });
  }
);

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user, body }) => {
    const db = await getDb();
    const leadService = new LeadService(db as any);
    const b = body as any;
    const newLead = await leadService.createLead({
      tenant_id: user.tenantId,
      legal_company_id: user.companyId,
      lead_code: b.lead_code || `LD-${Date.now()}`,
      status: 'New',
      company_name: b.company_name,
      first_name: b.first_name || b.contact_first_name || 'Lead',
      last_name: b.last_name || b.contact_last_name || 'Contact',
      email: b.email,
      phone: b.phone
    });
    return NextResponse.json({ lead: newLead }, { status: 201 });
  }
);
