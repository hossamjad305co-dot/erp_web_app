// src/app/api/sales/quotes/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { getDb } from '@/services/db';
import { QuoteService } from '@/services/sales/quote-service';

export const GET = handleApiRoute(
  { requireAuth: true },
  async (req, { user }) => {
    const db = await getDb();
    const res = await db.query('SELECT * FROM quotes WHERE tenant_id = ? ORDER BY created_at DESC', [user.tenantId]);
    return NextResponse.json({ quotes: res });
  }
);

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user, body }) => {
    const db = await getDb();
    const service = new QuoteService(db as any);
    const b = body as any;
    const today = new Date().toISOString().split('T')[0];
    const validUntil = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];

    const quote = await service.createQuote({
      tenant_id: user.tenantId,
      legal_company_id: user.companyId,
      quote_number: b.quote_number || `QT-${Date.now()}`,
      quote_date: b.quote_date || today,
      valid_until: b.valid_until || validUntil,
      customer_id: b.customer_id,
      items: b.items || []
    });
    return NextResponse.json({ quote }, { status: 201 });
  }
);
