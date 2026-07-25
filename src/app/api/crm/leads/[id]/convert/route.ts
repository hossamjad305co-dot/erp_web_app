// src/app/api/crm/leads/[id]/convert/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { getDb } from '@/services/db';
import { LeadService } from '@/services/crm/lead-service';

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user, body }) => {
    const db = await getDb();
    const leadService = new LeadService(db as any);
    const parts = req.url.split('/');
    const id = parts[parts.length - 2];
    const result = await leadService.convertLeadToCustomer(id, user.tenantId, (body as any)?.companyName);
    return NextResponse.json({ message: 'Lead converted to customer successfully', result });
  }
);
