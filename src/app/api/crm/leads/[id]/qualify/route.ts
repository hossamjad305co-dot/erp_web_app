// src/app/api/crm/leads/[id]/qualify/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { getDb } from '@/services/db';

export const POST = handleApiRoute(
  { requireAuth: true },
  async (req, { user }) => {
    const db = await getDb();
    const parts = req.url.split('/');
    const id = parts[parts.length - 2];
    await db.execute(
      "UPDATE crm_leads SET status = 'Qualified', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND tenant_id = ?",
      [id, user.tenantId]
    );
    return NextResponse.json({ message: 'Lead qualified successfully / تم تأهيل العميل المحتمل بنجاح' });
  }
);
