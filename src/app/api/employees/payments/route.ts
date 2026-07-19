import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { AccountingEngine } from '@/services/accounting-engine';

// Helper to get settings
async function getSetting(db: any, name: string, companyId: number): Promise<string> {
  const rows = await db.query('SELECT value FROM settings WHERE name = ? AND company_id = ?', [name, companyId]);
  return rows.length > 0 ? rows[0].value : '';
}

// GET salary payments list
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Employees', 'view');
    if (!isAuthorized) {
      return NextResponse.json({ message: 'Access Denied / لا تملك الصلاحية' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const employeeId = searchParams.get('employeeId');

    const db = await getDb();
    let sql = `
      SELECT sp.*, e.name_ar, e.name_en, e.code as employee_code
      FROM salary_payments sp
      INNER JOIN employees e ON sp.employee_id = e.id
      WHERE sp.company_id = ?
    `;
    const params: any[] = [user.companyId];

    if (employeeId) {
      sql += ` AND sp.employee_id = ?`;
      params.push(Number(employeeId));
    }

    sql += ` ORDER BY sp.payment_date DESC, sp.created_at DESC`;
    const payments = await db.query<any>(sql, params);

    return NextResponse.json({ payments });
  } catch (err) {
    if (err && ((err as any).name === 'MaintenanceModeError' || (err as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (err as any).messageAr || (err as any).message,
        messageEn: (err as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
    console.error('API Error in employees/payments/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST log a salary payment
export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Employees', 'add');
    if (!isAuthorized) {
      return NextResponse.json({ message: 'Access Denied / لا تملك الصلاحية' }, { status: 403 });
    }

    const { employeeId, paymentDate, amount, paymentMethod, paidFromAccount, notes } = await req.json();

    if (!employeeId || !paymentDate || !amount || amount <= 0 || !paymentMethod || !paidFromAccount) {
      return NextResponse.json(
        { message: 'All fields are required and amount must be positive. / جميع الحقول مطلوبة والمبلغ موجب' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check employee
    const empRows = await db.query<any>(
      `SELECT name_ar, name_en, code FROM employees WHERE id = ? AND company_id = ?`,
      [Number(employeeId), user.companyId]
    );
    if (empRows.length === 0) {
      return NextResponse.json({ message: 'Employee not found. / الموظف غير موجود' }, { status: 404 });
    }
    const employeeName = empRows[0].name_ar;

    await db.beginTransaction();
    try {
      // 1. Insert into salary_payments
      const result = await db.execute(
        `INSERT INTO salary_payments (company_id, employee_id, payment_date, amount, payment_method, paid_from_account, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [user.companyId, Number(employeeId), paymentDate, Number(amount), paymentMethod, paidFromAccount, notes || '', user.username]
      );
      const paymentId = result.lastID;

      // 2. Deduct received salary from employee remaining balance
      await db.execute(
        `UPDATE employees SET current_balance = current_balance - ? WHERE id = ? AND company_id = ?`,
        [Number(amount), Number(employeeId), user.companyId]
      );

      // 3. Post Journal Entry
      const employeePayablesAccount = await getSetting(db, 'Employee Payables Account', user.companyId) || '2101';

      const journalId = await AccountingEngine.postJournalEntry({
        companyId: user.companyId,
        entryDate: paymentDate,
        refType: 'Voucher',
        refNo: `SPAY-${paymentId}`,
        description: `صرف راتب موظف: ${employeeName} / Salary Payment: ${employeeName}`,
        operator: user.username,
        lines: [
          // Debit Employee Payables (Accrued Liabilities)
          { accountCode: employeePayablesAccount, debit: Number(amount), credit: 0, notes: notes || '' },
          // Credit Cashbox / Bank Account
          { accountCode: paidFromAccount, debit: 0, credit: Number(amount), notes: notes || '' }
        ]
      }, db);

      await db.commit();
      return NextResponse.json({
        message: 'Salary payment recorded and posted successfully / تم تسجيل صرف الراتب وترحيل القيد بنجاح',
        paymentId,
        journalId
      });
    } catch (err: any) {
    if (err && ((err as any).name === 'MaintenanceModeError' || (err as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (err as any).messageAr || (err as any).message,
        messageEn: (err as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
      await db.rollback();
      throw err;
    }
  } catch (err) {
    if (err && ((err as any).name === 'MaintenanceModeError' || (err as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (err as any).messageAr || (err as any).message,
        messageEn: (err as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
    console.error('API Error in employees/payments/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
