import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { BIReportRegistry } from '@/services/reports/registry';

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const list = BIReportRegistry.getActiveListForUser(user.role);
    return NextResponse.json({ plugins: list });
  } catch (err: any) {
    return NextResponse.json({ message: (err as any).message || 'Internal Server Error' }, { status: 500 });
  }
}
