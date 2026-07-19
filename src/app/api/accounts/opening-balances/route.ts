import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';

// GET list of accounts with opening balances
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Chart_of_Accounts', 'view');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية استعراض الحسابات' },
        { status: 403 }
      );
    }

    const db = await getDb();
    const rows = await db.query<any>(
      `SELECT account_code, name_ar, name_en, account_type, nature, currency, opening_balance, current_balance 
       FROM accounts 
       WHERE company_id = ? 
       ORDER BY account_code ASC`,
      [user.companyId]
    );

    return NextResponse.json({ accounts: rows });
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
    console.error('API Error in accounts/opening-balances/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST save opening balances and calculate capital
export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Chart_of_Accounts', 'edit');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية تعديل الحسابات' },
        { status: 403 }
      );
    }

    const { balances, useAutoCapital, manualCapitalValue } = await req.json();

    if (!Array.isArray(balances)) {
      return NextResponse.json(
        { message: 'Invalid balances payload. / مدخلات غير صحيحة' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // 1. Calculate automated Capital value if requested
    let capitalValue = Number(manualCapitalValue) || 0;
    const capitalCode = '3001';

    if (useAutoCapital) {
      let totalDebits = 0;
      let totalCredits = 0;

      for (const item of balances) {
        if (item.accountCode === capitalCode) continue;

        const val = Number(item.openingBalance) || 0;
        const accInfo = await db.query<any>(
          `SELECT nature FROM accounts WHERE account_code = ? AND company_id = ?`,
          [item.accountCode, user.companyId]
        );

        if (accInfo.length > 0) {
          const nature = accInfo[0].nature.toLowerCase();
          if (nature === 'debit') {
            totalDebits += val;
          } else {
            totalCredits += val;
          }
        }
      }

      // Capital (3001) is Credit. To balance: debits = credits + capital => capital = debits - credits
      capitalValue = totalDebits - totalCredits;
    }

    // 2. Perform updates inside transaction
    await db.beginTransaction();
    try {
      // Update each account
      for (const item of balances) {
        let opBal = Number(item.openingBalance) || 0;
        if (item.accountCode === capitalCode) {
          opBal = capitalValue;
        }

        // Update opening balance and calculate current balance:
        // New Current Balance = New Opening Balance + Movements (Debits - Credits for Debit accounts, Credits - Debits for Credit accounts)
        await db.execute(
          `UPDATE accounts SET 
            opening_balance = ?,
            current_balance = ? + (
              SELECT CASE WHEN LOWER(accounts.nature) = 'debit' THEN 1 ELSE -1 END * (COALESCE(SUM(debit), 0) - COALESCE(SUM(credit), 0))
              FROM journal_entry_lines jel
              INNER JOIN journal_entries je ON je.journal_id = jel.journal_id
              WHERE jel.account_code = accounts.account_code
                AND je.company_id = accounts.company_id
                AND je.deleted_at IS NULL
                AND jel.deleted_at IS NULL
            )
          WHERE account_code = ? AND company_id = ?;`,
          [opBal, opBal, item.accountCode, user.companyId]
        );
      }

      // Log action in audit_logs if audit_logs table exists
      try {
        await db.execute(
          `INSERT INTO audit_logs (company_id, operator, action_type, details) 
           VALUES (?, ?, ?, ?);`,
          [
            user.companyId,
            user.username,
            'Setup Opening Balances',
            `Configured opening balances for accounts. Auto-capital: ${useAutoCapital ? 'Yes' : 'No'}. Capital value set to ${capitalValue} ILS.`
          ]
        );
      } catch (logErr) {
    if (logErr && ((logErr as any).name === 'MaintenanceModeError' || (logErr as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (logErr as any).messageAr || (logErr as any).message,
        messageEn: (logErr as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
        console.error('Failed to log opening balances setup in audit logs:', logErr);
      }

      await db.commit();

      return NextResponse.json({
        message: 'Opening balances saved successfully / تم حفظ الأرصدة الافتتاحية وتعديل الحسابات بنجاح',
        capitalValue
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
    console.error('API Error in accounts/opening-balances/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
