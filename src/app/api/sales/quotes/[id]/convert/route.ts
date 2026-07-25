// src/app/api/sales/quotes/[id]/convert/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { getDb } from '@/services/db';
import { QuoteService } from '@/services/sales/quote-service';

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user }) => {
    const db = await getDb();
    const service = new QuoteService(db as any);
    const parts = req.url.split('/');
    const id = parts[parts.length - 2];
    const salesOrder = await service.convertQuoteToSalesOrder(id, user.tenantId, user.userId);
    return NextResponse.json({ message: 'Quote converted to Sales Order successfully', salesOrder });
  }
);
