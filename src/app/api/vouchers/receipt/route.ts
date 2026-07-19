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

    const isAuthorized = await hasApiPermission(user, 'Cashbox', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية إضافة سندات قبض' },
        { status: 403 }
      );
    }

    const {
      refNo,
      transactionDate,
      accountCode, // Cash/Bank Account Code (e.g. 1001 or 1002)
      customerId,
      amount, // In original currency
      currency,
      exchangeRate,
      notes
    } = await req.json();

    if (!refNo || !accountCode || !customerId || !amount || !currency) {
      return NextResponse.json(
        { message: 'Required voucher fields are missing. / حقول السند المطلوبة ناقصة' },
        { status: 400 }
      );
    }

    const db = await getDb();
    const rate = Number(exchangeRate || 1.0);
    const amountILS = Number(amount) * rate;

    // Check duplicate voucher number
    const dup = await db.query<any>(
      `SELECT id FROM cashbox_transactions WHERE ref_no = ? AND company_id = ? AND transaction_type = 'Receipt'`,
      [refNo, user.companyId]
    );
    if (dup.length > 0) {
      return NextResponse.json(
        { message: 'Receipt voucher number already exists. / رقم سند القبض مكرر ومستخدم بالفعل' },
        { status: 409 }
      );
    }

    await db.beginTransaction();
    try {
      // 1. Write Cashbox Transaction
      await db.execute(
        `INSERT INTO cashbox_transactions (
          company_id, ref_no, transaction_date, account_code, party_type, party_id, amount, transaction_type, notes, currency, exchange_rate, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          user.companyId,
          refNo,
          transactionDate,
          accountCode,
          'Customer',
          customerId,
          amount,
          'Receipt',
          notes || `Receipt Voucher / سند قبض رقم ${refNo}`,
          currency,
          rate,
          user.username
        ]
      );

      // 2. Fetch Customer info for description
      const custRows = await db.query<any>(
        `SELECT name, code FROM customers WHERE id = ? AND company_id = ?`,
        [customerId, user.companyId]
      );
      const customerName = custRows.length > 0 ? custRows[0].name : '';

      // 3. Compile Double-Entry JV lines
      const jvLines = [
        // Debit: Cash/Bank Account (accountCode e.g. 1001/1002)
        {
          accountCode: accountCode,
          debit: amountILS,
          credit: 0,
          notes: `Receipt Voucher / سند قبض رقم ${refNo} من العميل ${customerName}`,
          currencyCode: currency,
          exchangeRate: rate,
          originalDebit: amount,
          originalCredit: 0
        },
        // Credit: Customer Receivables Control (1200)
        {
          accountCode: '1200',
          debit: 0,
          credit: amountILS,
          notes: `Customer Receivables Settlement / تسوية ذمم للعميل ${customerName}`,
          currencyCode: currency,
          exchangeRate: rate,
          originalDebit: 0,
          originalCredit: amount
        }
      ];

      // Post to General Ledger
      const journalId = await AccountingEngine.postJournalEntry({
        companyId: user.companyId,
        entryDate: transactionDate,
        refType: 'Voucher',
        refNo: refNo,
        description: `Receipt Voucher / سند قبض رقم ${refNo} - العميل: ${customerName}`,
        operator: user.username,
        lines: jvLines
      }, db);

      // 4. Update Customer Current Balance (Subtract amount from customer's outstanding balance)
      await db.execute(
        `UPDATE customers SET current_balance = current_balance - ? WHERE id = ? AND company_id = ?`,
        [amountILS, customerId, user.companyId]
      );

      await db.commit();

      return NextResponse.json({
        message: 'Receipt voucher posted successfully / تم ترحيل سند القبض والقيود بنجاح',
        refNo,
        journalId
      });
    } catch (txErr) {
    if (txErr && ((txErr as any).name === 'MaintenanceModeError' || (txErr as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (txErr as any).messageAr || (txErr as any).message,
        messageEn: (txErr as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
      await db.rollback();
      throw txErr;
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
    console.error('API Error in vouchers/receipt/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
