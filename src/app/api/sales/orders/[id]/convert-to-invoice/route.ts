// src/app/api/sales/orders/[id]/convert-to-invoice/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { getDb } from '@/services/db';
import { SalesOrderService } from '@/services/sales/sales-order-service';

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user }) => {
    const db = await getDb();
    const service = new SalesOrderService(db as any);
    const parts = req.url.split('/');
    const id = parts[parts.length - 2];
    const invoice = await service.convertOrderToInvoice(id, user.tenantId, user.userId);
    return NextResponse.json({ message: 'Sales Order converted to Sales Invoice successfully', invoice });
  }
);
