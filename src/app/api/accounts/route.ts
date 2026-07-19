import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission } from '@/services/api-guard';
import { getDb } from '@/services/db';

// GET list of Chart of Accounts or Account History
export async function GET(req: NextRequest) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const code = searchParams.get('code');
    const history = searchParams.get('history');

    const db = await getDb();

    if (code && history === 'true') {
      // Fetch journal entries involving this account
      const jvs = await db.query<any>(
        `SELECT 
          je.journal_id as journal_id,
          je.ref_no,
          je.entry_date as date,
          je.description,
          je.authorized_operator as user,
          jel.debit,
          jel.credit
         FROM journal_entry_lines jel
         JOIN journal_entries je ON jel.journal_id = je.journal_id
         WHERE jel.account_code = ? AND je.company_id = ? AND je.deleted_at IS NULL
         ORDER BY je.entry_date DESC, je.journal_id DESC`,
        [code, user.companyId]
      );

      // Fetch audit logs for balance adjustments of this account
      const audits = await db.query<any>(
        `SELECT 
          id,
          operator as user,
          action_type,
          details as description,
          created_at as date
         FROM audit_logs
         WHERE company_id = ? AND (details LIKE ? OR details LIKE ?)
         ORDER BY created_at DESC`,
        [user.companyId, `%Account: ${code}%`, `%account_code = '${code}'%`]
      );

      return NextResponse.json({ jvs, audits });
    }

    const rows = await db.query<any>(
      `SELECT account_code, name_ar, name_en, parent_code, account_type, nature, currency, opening_balance, current_balance, status, notes 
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
    console.error('API Error in accounts/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST create a new Chart of Accounts code
export async function POST(req: NextRequest) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Chart_of_Accounts', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية إضافة حساب' },
        { status: 403 }
      );
    }

    const {
      accountCode,
      nameAr,
      nameEn,
      parentCode,
      accountType,
      nature,
      currency,
      openingBalance,
      notes,
    } = await req.json();

    if (!accountCode || !nameAr || !nameEn || !accountType || !nature || !currency) {
      return NextResponse.json(
        { message: 'Required fields are missing. / يرجى إدخال الحقول المطلوبة' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check if accountCode already exists
    const duplicate = await db.query<any>(
      `SELECT account_code FROM accounts WHERE account_code = ? AND company_id = ?`,
      [accountCode, user.companyId]
    );

    if (duplicate.length > 0) {
      return NextResponse.json(
        { message: 'Account code already exists. / رمز الحساب مكرر ومستخدم بالفعل' },
        { status: 409 }
      );
    }

    // Insert new account
    await db.execute(
      `INSERT INTO accounts (account_code, company_id, name_ar, name_en, parent_code, account_type, nature, currency, opening_balance, current_balance, notes) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        accountCode,
        user.companyId,
        nameAr,
        nameEn,
        parentCode || null,
        accountType,
        nature,
        currency,
        openingBalance || 0,
        openingBalance || 0, // Current balance initially equals opening balance
        notes || '',
      ]
    );

    return NextResponse.json({
      message: 'Account created successfully / تم إنشاء الحساب بنجاح',
      account: { accountCode, nameAr, nameEn },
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
    console.error('API Error in accounts/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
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

    const {
      accountCode,
      nameAr,
      nameEn,
      parentCode,
      accountType,
      nature,
      currency,
      openingBalance,
      currentBalance,
      status,
      notes,
    } = await req.json();

    if (!accountCode || !nameAr || !nameEn || !accountType || !nature || !currency) {
      return NextResponse.json(
        { message: 'Required fields are missing. / يرجى إدخال الحقول المطلوبة' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check if account exists
    const existing = await db.query<any>(
      `SELECT account_code, current_balance FROM accounts WHERE account_code = ? AND company_id = ?`,
      [accountCode, user.companyId]
    );

    if (existing.length === 0) {
      return NextResponse.json(
        { message: 'Account not found. / لم يتم العثور على الحساب' },
        { status: 404 }
      );
    }

    // Update account
    await db.execute(
      `UPDATE accounts SET 
        name_ar = ?, 
        name_en = ?, 
        parent_code = ?, 
        account_type = ?, 
        nature = ?, 
        currency = ?, 
        opening_balance = ?, 
        current_balance = ?, 
        status = ?, 
        notes = ?
      WHERE account_code = ? AND company_id = ?;`,
      [
        nameAr,
        nameEn,
        parentCode || null,
        accountType,
        nature,
        currency,
        openingBalance || 0,
        currentBalance !== undefined ? currentBalance : (openingBalance || 0),
        status || 'Active',
        notes || '',
        accountCode,
        user.companyId
      ]
    );

    return NextResponse.json({
      message: 'Account updated successfully / تم تعديل الحساب بنجاح',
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
    console.error('API Error in accounts/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Chart_of_Accounts', 'delete');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية حذف حساب' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const code = searchParams.get('code');

    if (!code) {
      return NextResponse.json(
        { message: 'Account code is required. / يرجى تحديد رمز الحساب المطلوب حذفه' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check if the account has any transactions in journal_entry_lines
    const transactions = await db.query<any>(
      `SELECT id FROM journal_entry_lines WHERE account_code = ? LIMIT 1`,
      [code]
    );

    if (transactions.length > 0) {
      return NextResponse.json(
        { message: 'Cannot delete account. Transactions exist. / لا يمكن حذف الحساب لوجود قيود يومية مسجلة عليه' },
        { status: 409 }
      );
    }

    // Also check if this account has any sub-accounts (child accounts)
    const children = await db.query<any>(
      `SELECT account_code FROM accounts WHERE parent_code = ? AND company_id = ? LIMIT 1`,
      [code, user.companyId]
    );

    if (children.length > 0) {
      return NextResponse.json(
        { message: 'Cannot delete account. It has sub-accounts. / لا يمكن حذف الحساب لوجود حسابات فرعية تابعة له' },
        { status: 409 }
      );
    }

    const result = await db.execute(
      `DELETE FROM accounts WHERE account_code = ? AND company_id = ?;`,
      [code, user.companyId]
    );

    if (result.rowsAffected === 0) {
      return NextResponse.json(
        { message: 'Account not found. / لم يتم العثور على الحساب' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: 'Account deleted successfully / تم حذف الحساب بنجاح',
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
    console.error('API Error in accounts/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

