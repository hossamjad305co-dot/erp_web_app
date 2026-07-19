import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { DocumentNumberType, getNextDocumentNumber } from '@/services/document-numbering';

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type') as DocumentNumberType | null;

    if (!type || !['POS', 'SAL', 'PUR', 'TBL', 'REC', 'PAY', 'EXP', 'TRANS', 'SRET', 'PRET'].includes(type)) {
      return NextResponse.json({ message: 'Invalid type parameter / نوع غير صالح' }, { status: 400 });
    }

    const db = await getDb();
    const nextNumber = await getNextDocumentNumber(db, user.companyId, type);
    return NextResponse.json({ invoiceNo: nextNumber, refNo: nextNumber, voucherNo: nextNumber, returnNo: nextNumber });
  } catch (err) {
    console.error('API Error in settings/next-number/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
