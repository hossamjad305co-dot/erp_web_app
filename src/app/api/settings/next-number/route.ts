import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/services/api-guard';
import { getDb } from '@/services/db';

export async function GET(req: NextRequest) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type'); // 'POS', 'SAL', 'PUR'

    if (!type || !['POS', 'SAL', 'PUR'].includes(type)) {
      return NextResponse.json({ message: 'Invalid type parameter / نوع غير صالح' }, { status: 400 });
    }

    const db = await getDb();
    let prefix = '';
    let query = '';

    if (type === 'POS') {
      prefix = 'POS-';
      query = `SELECT invoice_no FROM sales_invoices 
               WHERE company_id = ? AND invoice_no LIKE 'POS-%' 
               ORDER BY invoice_no DESC LIMIT 1`;
    } else if (type === 'SAL') {
      prefix = 'SAL-';
      query = `SELECT invoice_no FROM sales_invoices 
               WHERE company_id = ? AND invoice_no LIKE 'SAL-%' 
               ORDER BY invoice_no DESC LIMIT 1`;
    } else if (type === 'PUR') {
      prefix = 'PUR-';
      query = `SELECT invoice_no FROM purchase_invoices 
               WHERE company_id = ? AND invoice_no LIKE 'PUR-%' 
               ORDER BY invoice_no DESC LIMIT 1`;
    }

    const rows = await db.query<any>(query, [user.companyId]);
    let nextNum = 1;

    if (rows.length > 0) {
      const lastRef = rows[0].invoice_no;
      const numPart = lastRef.substring(prefix.length);
      const parsedNum = parseInt(numPart, 10);
      if (!isNaN(parsedNum)) {
        nextNum = parsedNum + 1;
      }
    }

    const nextInvoiceNo = `${prefix}${String(nextNum).padStart(6, '0')}`;
    return NextResponse.json({ invoiceNo: nextInvoiceNo });
  } catch (err) {
    console.error('API Error in settings/next-number/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
