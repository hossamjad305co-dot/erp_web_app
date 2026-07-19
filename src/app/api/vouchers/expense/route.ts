import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { AccountingEngine } from '@/services/accounting-engine';

export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Expenses', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية إضافة سندات مصاريف' },
        { status: 403 }
      );
    }

    const {
      voucherNo,
      expenseDate,
      accountCode, // Expense Account Code (e.g. 5101, 5102)
      amount, // In base currency ILS
      paidFrom, // Cash/Bank Account Code (e.g. 1001, 1002)
      notes
    } = await req.json();

    if (!voucherNo || !accountCode || !amount || !paidFrom) {
      return NextResponse.json(
        { message: 'Required expense fields are missing. / حقول السند المطلوبة ناقصة' },
        { status: 400 }
      );
    }

    const db = await getDb();
    const amountVal = Number(amount);

    // Check duplicate voucher number
    const dup = await db.query<any>(
      `SELECT id FROM expenses WHERE voucher_no = ? AND company_id = ?`,
      [voucherNo, user.companyId]
    );
    if (dup.length > 0) {
      return NextResponse.json(
        { message: 'Expense voucher number already exists. / رقم سند المصاريف مكرر ومستخدم بالفعل' },
        { status: 409 }
      );
    }

    await db.beginTransaction();
    try {
    // 1. Write Expense Transaction
    await db.execute(
      `INSERT INTO expenses (
        company_id, voucher_no, expense_date, account_code, amount, notes, paid_from, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        user.companyId,
        voucherNo,
        expenseDate,
        accountCode,
        amountVal,
        notes || `Operating Expense / مصروف تشغيلي رقم ${voucherNo}`,
        paidFrom,
        user.username
      ]
    );

    // 2. Fetch Expense Account name for description
    const accRows = await db.query<any>(
      `SELECT name_ar FROM accounts WHERE account_code = ? AND company_id = ?`,
      [accountCode, user.companyId]
    );
    const expenseName = accRows.length > 0 ? accRows[0].name_ar : 'مصروف';

    // 3. Compile Double-Entry JV lines
    const jvLines = [
      // Debit: Operating Expense Account
      {
        accountCode: accountCode,
        debit: amountVal,
        credit: 0,
        notes: `Expense payment / صرف مصروف ${expenseName} بموجب سند رقم ${voucherNo}`
      },
      // Credit: Cash/Bank Account (paidFrom)
      {
        accountCode: paidFrom,
        debit: 0,
        credit: amountVal,
        notes: `Payment for Expense / صرف نقدي للمصروف ${expenseName} سند رقم ${voucherNo}`
      }
    ];

    // Post to General Ledger
    const journalId = await AccountingEngine.postJournalEntry({
      companyId: user.companyId,
      entryDate: expenseDate,
      refType: 'Voucher',
      refNo: voucherNo,
      description: `Expense Voucher / سند مصروف رقم ${voucherNo} - الحساب: ${expenseName}`,
      operator: user.username,
      lines: jvLines
    }, db);

    await db.commit();

    return NextResponse.json({
      message: 'Expense voucher posted successfully / تم ترحيل سند المصروف والقيود بنجاح',
      voucherNo,
      journalId
    });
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
    console.error('API Error in vouchers/expense/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
