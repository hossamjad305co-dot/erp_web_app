import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/services/api-guard';
import { BIReportEngine } from '@/services/reports/engine';

export async function POST(req: NextRequest) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const params = await req.json();
    const result = await BIReportEngine.execute(user.companyId, user.userId, user.username, params);
    
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('BI Engine Execution Error:', err);
    return NextResponse.json({ message: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
