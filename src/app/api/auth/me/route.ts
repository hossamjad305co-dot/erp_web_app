import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/services/api-guard';
import { getDb } from '@/services/db';

export async function GET(req: NextRequest) {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
  }

  const db = await getDb();
  const companyRows = await db.query<any>(
    `SELECT name_ar, name_en FROM companies WHERE id = ?`,
    [user.companyId]
  );

  const companyName = companyRows.length > 0 ? companyRows[0].name_ar : 'Default Company';

  return NextResponse.json({
    user: {
      ...user,
      companyName,
    },
  });
}
