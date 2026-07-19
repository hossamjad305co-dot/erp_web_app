import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { AccountingEngine } from '@/services/accounting-engine';

export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user || user.role !== 'Administrator') {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const { accountCode, newBalance, type, reason, date } = await req.json();

    if (!accountCode || newBalance === undefined || !reason) {
      return NextResponse.json({ message: 'Missing parameters / حقول مطلوبة غير مكتملة' }, { status: 400 });
    }

    const db = await getDb();

    // 1. Get original account
    const accounts = await db.query<any>(
      `SELECT name_ar, name_en, nature, opening_balance, current_balance, currency FROM accounts WHERE account_code = ? AND company_id = ?`,
      [accountCode, user.companyId]
    );

    if (accounts.length === 0) {
      return NextResponse.json({ message: 'Account not found' }, { status: 404 });
    }

    const acc = accounts[0];
    const oldVal = type === 'opening' ? (acc.opening_balance || 0) : (acc.current_balance || 0);
    const newVal = Number(newBalance);
    const diff = newVal - oldVal;

    if (Math.abs(diff) < 0.001) {
      return NextResponse.json({ message: 'No difference in balances' }, { status: 400 });
    }

    // 2. Select / Create Adjustment Account
    const adjCode = type === 'opening' ? '3999' : '5999';
    const adjNameAr = type === 'opening' ? 'تعديل الأرصدة الافتتاحية' : 'تسوية فروقات الأرصدة';
    const adjNameEn = type === 'opening' ? 'Opening Balance Adjustment' : 'Current Balance Adjustment';
    const adjNature = type === 'opening' ? 'Credit' : 'Debit';
    const adjType = type === 'opening' ? 'Equity' : 'Expense';

    await db.beginTransaction();
    try {
    const adjCheck = await db.query<any>(
      'SELECT account_code FROM accounts WHERE account_code = ? AND company_id = ?',
      [adjCode, user.companyId]
    );

    if (adjCheck.length === 0) {
      // Auto-create adjustment account
      await db.execute(
        `INSERT INTO accounts (account_code, company_id, name_ar, name_en, account_type, nature, currency, opening_balance, current_balance, status) 
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 'Active');`,
        [adjCode, user.companyId, adjNameAr, adjNameEn, adjType, adjNature, acc.currency]
      );
    }

    // 3. Construct Journal Lines based on nature and change direction
    const isDebitNature = acc.nature.toLowerCase() === 'debit';
    let targetDebit = 0;
    let targetCredit = 0;
    let adjDebit = 0;
    let adjCredit = 0;

    // We want the target account current_balance adjustment to equal diff
    // For Debit accounts: balance increases with Debit. target_balance_change = Debit - Credit.
    // For Credit accounts: balance increases with Credit. target_balance_change = Credit - Debit.
    if (isDebitNature) {
      if (diff > 0) {
        targetDebit = Math.abs(diff);
        adjCredit = Math.abs(diff);
      } else {
        targetCredit = Math.abs(diff);
        adjDebit = Math.abs(diff);
      }
    } else {
      if (diff > 0) {
        targetCredit = Math.abs(diff);
        adjDebit = Math.abs(diff);
      } else {
        targetDebit = Math.abs(diff);
        adjCredit = Math.abs(diff);
      }
    }

    // Post balanced adjustment JV
    const jvLines = [
      { accountCode: accountCode, debit: targetDebit, credit: targetCredit, notes: `Balance adjustment: ${reason}` },
      { accountCode: adjCode, debit: adjDebit, credit: adjCredit, notes: `Offset adjustment for ${acc.name_ar}` }
    ];

    const journalId = await AccountingEngine.postJournalEntry({
      companyId: user.companyId,
      entryDate: date || new Date().toISOString().split('T')[0],
      refType: 'Manual',
      refNo: `ADJ-${accountCode}`,
      description: `تعديل رصيد الحساب ${acc.name_ar}: ${reason} / Account balance adjustment for ${acc.name_en}`,
      operator: user.username,
      lines: jvLines
    }, db);

    // 4. Update opening_balance if type === 'opening'
    if (type === 'opening') {
      await db.execute(
        'UPDATE accounts SET opening_balance = ? WHERE account_code = ? AND company_id = ?',
        [newVal, accountCode, user.companyId]
      );
    }

    // 5. Insert Audit Log
    await db.execute(
      `INSERT INTO audit_logs (company_id, operator, action_type, details) 
       VALUES (?, ?, ?, ?);`,
      [
        user.companyId, 
        user.username, 
        'Balance Adjustment', 
        `Account: ${accountCode} | Old: ${oldVal} | New: ${newVal} | Diff: ${diff} | Reason: ${reason}`
      ]
    );

    await db.commit();

    return NextResponse.json({
      message: 'Account balance adjusted successfully / تم تسوية رصيد الحساب بنجاح',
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
    console.error('API Error in accounts/adjust-balance/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
