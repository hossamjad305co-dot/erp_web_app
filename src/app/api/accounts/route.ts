import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { createAccount, deactivateOrDeleteAccount } from '@/services/coa-service';

// GET list of Chart of Accounts or Account History
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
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
          [code, context.companyId]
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
          [context.companyId, `%Account: ${code}%`, `%account_code = '${code}'%`]
        );

        return NextResponse.json({ jvs, audits });
      }

      const rows = await db.query<any>(
        `SELECT account_id, account_code, name_ar, name_en, parent_code, parent_account_id, account_type, nature, currency, opening_balance, current_balance, status, is_header, is_contra, is_system_reserved, notes 
         FROM accounts 
         WHERE (company_id = ? OR legal_company_id = ?)
         ORDER BY account_code ASC`,
        [context.companyId, context.companyId]
      );

      return NextResponse.json({ accounts: rows });
    } catch (err) {
      if (err instanceof MaintenanceModeError || (err && (err as any).code === 'MAINTENANCE_MODE')) {
        throw err;
      }
      console.error('API Error in accounts/route.ts GET:', err);
      return NextResponse.json(
        { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
        { status: 500 }
      );
    }
}

// POST create a new Chart of Accounts code
export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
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
      parentAccountId,
      accountType,
      nature,
      currency,
      openingBalance,
      isHeader,
      isContra,
      isSystemReserved,
      notes,
    } = await req.json();

    if (!accountCode || !nameAr || !nameEn || !accountType || !nature || !currency) {
      return NextResponse.json(
        { message: 'Required fields are missing. / يرجى إدخال الحقول المطلوبة' },
        { status: 400 }
      );
    }

    const newAcc = await createAccount(
      {
        tenantId: context.tenantId,
        companyId: context.companyId,
        userId: user.userId || 1,
        username: user.username || 'User'
      },
      {
        accountCode,
        nameAr,
        nameEn,
        parentCode,
        parentAccountId: parentAccountId ? Number(parentAccountId) : null,
        accountType,
        nature,
        currency,
        openingBalance: openingBalance || 0,
        status: 'Active',
        isHeader: !!isHeader,
        isContra: !!isContra,
        isSystemReserved: !!isSystemReserved,
        notes
      }
    );

    return NextResponse.json({
      message: 'Account created successfully / تم إنشاء الحساب بنجاح',
      account: newAcc,
    });
  } catch (err: any) {
    if (err instanceof MaintenanceModeError || (err && err.code === 'MAINTENANCE_MODE')) {
      throw err;
    }
    if (err && err.message && err.message.startsWith('DUPLICATE_ACCOUNT_CODE')) {
      return NextResponse.json(
        { message: 'Account code already exists. / رمز الحساب مكرر ومستخدم بالفعل' },
        { status: 409 }
      );
    }
    console.error('API Error in accounts/route.ts POST:', err);
    return NextResponse.json(
      { message: err.message || 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 400 }
    );
  }
}

// DELETE delete or deactivate account
export async function DELETE(req: NextRequest) { return withContext(req, (context) => DELETE_handler(req, context)); }
async function DELETE_handler(req: NextRequest, context: any) {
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
    const accountIdParam = searchParams.get('id');

    if (!code && !accountIdParam) {
      return NextResponse.json(
        { message: 'Account code or ID is required. / يرجى تحديد رمز أو معرف الحساب' },
        { status: 400 }
      );
    }

    const db = await getDb();
    let accountId: number;

    if (accountIdParam) {
      accountId = Number(accountIdParam);
    } else {
      const accRes = await db.query<any>(
        `SELECT account_id FROM accounts WHERE account_code = ? AND company_id = ?`,
        [code, context.companyId]
      );
      if (accRes.length === 0) {
        return NextResponse.json(
          { message: 'Account not found. / لم يتم العثور على الحساب' },
          { status: 404 }
        );
      }
      accountId = accRes[0].account_id;
    }

    const result = await deactivateOrDeleteAccount(
      {
        tenantId: context.tenantId,
        companyId: context.companyId,
        userId: user.userId || 1,
        username: user.username || 'User'
      },
      accountId,
      'delete'
    );

    return NextResponse.json({
      message: `Account ${result.actionApplied} successfully`,
    });
  } catch (err: any) {
    if (err instanceof MaintenanceModeError || (err && err.code === 'MAINTENANCE_MODE')) {
      throw err;
    }
    if (err && err.message && err.message.startsWith('409_CONFLICT')) {
      return NextResponse.json(
        { message: 'Cannot delete account. Transactions exist or non-zero balance. / لا يمكن حذف الحساب لوجود قيود يومية مسجلة عليه' },
        { status: 409 }
      );
    }
    console.error('API Error in accounts/route.ts DELETE:', err);
    return NextResponse.json(
      { message: err.message || 'An unexpected server error occurred.' },
      { status: 400 }
    );
  }
}
