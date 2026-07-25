// src/app/api/crm/contacts/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { getDb } from '@/services/db';
import { ContactService } from '@/services/crm/contact-service';

export const GET = handleApiRoute(
  { requireAuth: true },
  async (req, { user }) => {
    const db = await getDb();
    const res = await db.query('SELECT * FROM crm_contacts WHERE tenant_id = ? ORDER BY created_at DESC', [user.tenantId]);
    return NextResponse.json({ contacts: res });
  }
);

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user, body }) => {
    const db = await getDb();
    const service = new ContactService(db as any);
    const b = body as any;
    const created = await service.createContact({
      tenant_id: user.tenantId,
      legal_company_id: user.companyId,
      customer_id: b.customer_id,
      lead_id: b.lead_id,
      first_name: b.first_name,
      last_name: b.last_name,
      email: b.email,
      phone: b.phone,
      role_title: b.role_title
    });
    return NextResponse.json({ contact: created }, { status: 201 });
  }
);
