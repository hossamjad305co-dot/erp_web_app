import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/services/api-guard';
import { BIInsightsEngine } from '@/services/reports/insights';

export async function GET(req: NextRequest) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const insights = await BIInsightsEngine.generateInsights(user.companyId);
    return NextResponse.json({ insights });
  } catch (err: any) {
    return NextResponse.json({ message: (err as any).message || 'Internal Server Error' }, { status: 500 });
  }
}
