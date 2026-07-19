import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { AccountingEngine } from '@/services/accounting-engine';

// GET list of Journal Entries or a single entry details
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Journal_Entries', 'view');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية استعراض القيود اليومية' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    const db = await getDb();

    if (id) {
      // Fetch details of a single JV
      const headers = await db.query<any>(
        `SELECT journal_id, entry_date, ref_type, ref_no, description, authorized_operator, created_at 
         FROM journal_entries 
         WHERE journal_id = ? AND company_id = ? AND deleted_at IS NULL`,
        [id, user.companyId]
      );

      if (headers.length === 0) {
        return NextResponse.json(
          { message: 'Journal entry not found. / لم يتم العثور على القيد المحاسبي' },
          { status: 404 }
        );
      }

      const lines = await db.query<any>(
        `SELECT l.id, l.account_code, a.name_ar as name_ar, a.name_en as name_en, l.debit, l.credit, l.notes 
         FROM journal_entry_lines l
         INNER JOIN accounts a ON l.account_code = a.account_code
         WHERE l.journal_id = ?
         ORDER BY l.id ASC`,
        [id]
      );

      return NextResponse.json({
        journalEntry: {
          ...headers[0],
          lines
        }
      });
    }

    // List JVs with filters
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const search = searchParams.get('search');

    const start = startDate ? `${startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = endDate ? `${endDate} 23:59:59` : '2099-12-31 23:59:59';

    let sql = `
      SELECT DISTINCT e.journal_id, e.entry_date, e.ref_type, e.ref_no, e.description, e.authorized_operator,
             (SELECT SUM(debit) FROM journal_entry_lines WHERE journal_id = e.journal_id) as total_amount
      FROM journal_entries e
      LEFT JOIN journal_entry_lines l ON e.journal_id = l.journal_id
      LEFT JOIN accounts a ON l.account_code = a.account_code
      WHERE e.company_id = ? AND e.entry_date BETWEEN ? AND ? AND e.deleted_at IS NULL
    `;

    const queryParams: any[] = [user.companyId, start, end];

    if (search) {
      sql += ` AND (
        e.journal_id LIKE ? OR
        e.ref_no LIKE ? OR
        e.description LIKE ? OR
        l.account_code LIKE ? OR
        a.name_ar LIKE ? OR
        a.name_en LIKE ? OR
        CAST(l.debit AS TEXT) LIKE ? OR
        CAST(l.credit AS TEXT) LIKE ?
      )`;
      const searchPattern = `%${search}%`;
      queryParams.push(
        searchPattern, searchPattern, searchPattern, 
        searchPattern, searchPattern, searchPattern,
        searchPattern, searchPattern
      );
    }

    sql += ` ORDER BY e.entry_date DESC, e.journal_id DESC`;

    const rows = await db.query<any>(sql, queryParams);
    return NextResponse.json({ journalEntries: rows });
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
    console.error('API Error in vouchers/jv/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST create manual JV or reverse automatic JV
export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const body = await req.json();

    // 1. Reversal request
    if (body.action === 'reverse') {
      const isAuthorized = await hasApiPermission(user, 'Journal_Entries', 'add');
      if (!isAuthorized) {
        return NextResponse.json(
          { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية عكس قيود محاسبية' },
          { status: 403 }
        );
      }

      const { originalJournalId } = body;
      if (!originalJournalId) {
        return NextResponse.json(
          { message: 'Original Journal ID is required. / يرجى تحديد القيد المراد عكسه' },
          { status: 400 }
        );
      }

      const db = await getDb();

      // Get original header
      const headers = await db.query<any>(
        `SELECT * FROM journal_entries WHERE journal_id = ? AND company_id = ?`,
        [originalJournalId, user.companyId]
      );
      if (headers.length === 0) {
        return NextResponse.json(
          { message: 'Original journal entry not found. / لم يتم العثور على القيد الأصلي' },
          { status: 404 }
        );
      }

      // Get original lines
      const lines = await db.query<any>(
        `SELECT * FROM journal_entry_lines WHERE journal_id = ?`,
        [originalJournalId]
      );

      // Check if already reversed to prevent double reversal
      const alreadyReversed = await db.query<any>(
        `SELECT journal_id FROM journal_entries WHERE company_id = ? AND description LIKE ?`,
        [user.companyId, `%Reversal of ${originalJournalId}%`]
      );
      if (alreadyReversed.length > 0) {
        return NextResponse.json(
          { message: 'This entry has already been reversed. / هذا القيد تم عكسه مسبقاً بالفعل' },
          { status: 409 }
        );
      }

      // Create new reversed lines: Swap Debit and Credit
      const reversedLines = lines.map((l: any) => ({
        accountCode: l.account_code,
        debit: l.credit || 0,
        credit: l.debit || 0,
        notes: `Reversal of ${originalJournalId} / عكس القيد ${originalJournalId}`,
        currencyCode: l.currency_code || 'ILS',
        exchangeRate: l.exchange_rate !== undefined ? Number(l.exchange_rate) : 1.0,
        originalDebit: l.original_credit || 0,
        originalCredit: l.original_debit || 0
      }));

      // Post the reversal journal entry
      const journalId = await AccountingEngine.postJournalEntry({
        companyId: user.companyId,
        entryDate: new Date().toISOString().split('T')[0],
        refType: 'Manual',
        refNo: `REV-${originalJournalId}`,
        description: `Reversal of Journal Entry ${originalJournalId}: ${headers[0].description} / عكس قيد اليومية رقم ${originalJournalId}: ${headers[0].description}`,
        operator: user.username,
        lines: reversedLines
      });

      return NextResponse.json({
        message: 'Journal entry reversed successfully / تم عكس القيد المحاسبي بنجاح',
        journalId
      });
    }

    // 2. Regular post manual JV
    const isAuthorized = await hasApiPermission(user, 'Journal_Entries', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية إضافة قيود محاسبية' },
        { status: 403 }
      );
    }

    const { entryDate, refType, refNo, description, lines } = body;

    if (!entryDate || !description || !lines || lines.length < 2) {
      return NextResponse.json(
        { message: 'Journal date, description, and at least two balanced lines are required. / تفاصيل القيد غير مكتملة' },
        { status: 400 }
      );
    }

    // Line Validation
    for (const l of lines) {
      if (!l.accountCode) {
        return NextResponse.json({ message: 'Account is required on every line. / الحساب مطلوب في كل السطور' }, { status: 400 });
      }
      if (l.debit > 0 && l.credit > 0) {
        return NextResponse.json({ message: 'Debit and Credit cannot both be filled on the same line. / لا يمكن أن يكون السطر مدين ودائن معاً' }, { status: 400 });
      }
      if ((l.debit || 0) === 0 && (l.credit || 0) === 0) {
        return NextResponse.json({ message: 'Empty lines or zero amount lines are not allowed. / لا يسمح بالأسطور الفارغة أو الصفرية' }, { status: 400 });
      }
    }

    const journalId = await AccountingEngine.postJournalEntry({
      companyId: user.companyId,
      entryDate,
      refType: refType || 'Manual',
      refNo: refNo || 'MANUAL',
      description,
      operator: user.username,
      lines: lines.map((l: any) => ({
        accountCode: l.accountCode,
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
        notes: l.notes || '',
        currencyCode: l.currencyCode || 'ILS',
        exchangeRate: l.exchangeRate !== undefined ? Number(l.exchangeRate) : 1.0,
        originalDebit: l.originalDebit !== undefined ? Number(l.originalDebit) : (Number(l.debit) || 0),
        originalCredit: l.originalCredit !== undefined ? Number(l.originalCredit) : (Number(l.credit) || 0)
      }))
    });

    return NextResponse.json({
      message: 'Journal entry posted successfully / تم ترحيل القيد المحاسبي بنجاح',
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
    console.error('API Error in vouchers/jv/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// PUT edit manual journal entries
export async function PUT(req: NextRequest) { return withContext(req, (context) => PUT_handler(req, context)); }
async function PUT_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Journal_Entries', 'edit');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية تعديل القيود اليومية' },
        { status: 403 }
      );
    }

    const { journalId, entryDate, description, lines } = await req.json();

    if (!journalId || !entryDate || !description || !lines || lines.length < 2) {
      return NextResponse.json(
        { message: 'Journal ID, date, description, and at least two balanced lines are required. / تفاصيل التعديل غير مكتملة' },
        { status: 400 }
      );
    }

    // Line Validation
    for (const l of lines) {
      if (!l.accountCode) {
        return NextResponse.json({ message: 'Account is required on every line. / الحساب مطلوب في كل السطور' }, { status: 400 });
      }
      if (l.debit > 0 && l.credit > 0) {
        return NextResponse.json({ message: 'Debit and Credit cannot both be filled on the same line. / لا يمكن أن يكون السطر مدين ودائن معاً' }, { status: 400 });
      }
      if ((l.debit || 0) === 0 && (l.credit || 0) === 0) {
        return NextResponse.json({ message: 'Empty lines or zero amount lines are not allowed. / لا يسمح بالأسطور الفارغة أو الصفرية' }, { status: 400 });
      }
    }

    const db = await getDb();

    // Check if the original journal entry is manual
    const existing = await db.query<any>(
      `SELECT ref_type FROM journal_entries WHERE journal_id = ? AND company_id = ?`,
      [journalId, user.companyId]
    );

    if (existing.length === 0) {
      return NextResponse.json(
        { message: 'Journal entry not found. / لم يتم العثور على القيد المحاسبي' },
        { status: 404 }
      );
    }

    if (existing[0].ref_type !== 'Manual') {
      return NextResponse.json(
        { message: 'Cannot edit automatic journal entries. / لا يمكن تعديل القيود التلقائية الناتجة من الفواتير أو السندات' },
        { status: 403 }
      );
    }

    await db.beginTransaction();
    let newJournalId: string;
    try {
      // 1. Reverse balance adjustments and delete old lines/header
      await AccountingEngine.reverseJournalEntry(user.companyId, journalId, db);

      // 2. Post the new details under the SAME journalId
      newJournalId = await AccountingEngine.postJournalEntry({
        companyId: user.companyId,
        journalId: journalId, // Force the original journal_id
        entryDate,
        refType: 'Manual',
        refNo: 'MANUAL',
        description,
        operator: user.username,
        lines: lines.map((l: any) => ({
          accountCode: l.accountCode,
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
          notes: l.notes || '',
          currencyCode: l.currencyCode || 'ILS',
          exchangeRate: l.exchangeRate !== undefined ? Number(l.exchangeRate) : 1.0,
          originalDebit: l.originalDebit !== undefined ? Number(l.originalDebit) : (Number(l.debit) || 0),
          originalCredit: l.originalCredit !== undefined ? Number(l.originalCredit) : (Number(l.credit) || 0)
        }))
      }, db);

      await db.commit();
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

    return NextResponse.json({
      message: 'Journal entry updated successfully / تم تحديث القيد المحاسبي بنجاح',
      journalId: newJournalId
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
    console.error('API Error in vouchers/jv/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// DELETE delete journal entries (soft delete + cascade recycle bin)
export async function DELETE(req: NextRequest) { return withContext(req, (context) => DELETE_handler(req, context)); }
async function DELETE_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Journal_Entries', 'delete');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية حذف القيود اليومية' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const deleteOption = searchParams.get('deleteOption'); // 'only_jv' | 'full_source'
    const reason = searchParams.get('reason') || '';

    if (!id) {
      return NextResponse.json(
        { message: 'Journal ID is required. / يرجى تحديد القيد المحاسبي المطلوب حذفه' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check if the original journal entry exists
    const existing = await db.query<any>(
      `SELECT * FROM journal_entries WHERE journal_id = ? AND company_id = ?`,
      [id, user.companyId]
    );

    if (existing.length === 0) {
      return NextResponse.json(
        { message: 'Journal entry not found. / لم يتم العثور على القيد المحاسبي' },
        { status: 404 }
      );
    }

    const jv = existing[0];

    // Check if the entry is manual. If not, only Admin can delete
    if (jv.ref_type !== 'Manual' && user.role !== 'Administrator') {
      return NextResponse.json(
        { message: 'Cannot delete automatic journal entries. / لا يمكن حذف القيود التلقائية الناتجة من الفواتير أو السندات' },
        { status: 403 }
      );
    }

    // Detect linked source document
    let isLinked = false;
    let sourceModule = '';
    let sourceId = '';
    let sourceTable = '';

    if (jv.ref_no) {
      const refNo = jv.ref_no;
      
      // Check sales invoices
      const sales = await db.query<any>('SELECT invoice_no FROM sales_invoices WHERE invoice_no = ? AND company_id = ?', [refNo, user.companyId]);
      if (sales.length > 0) {
        isLinked = true;
        sourceModule = 'Sales Invoice';
        sourceId = refNo;
        sourceTable = 'sales_invoices';
      } else {
        // Check purchase invoices
        const purchase = await db.query<any>('SELECT invoice_no FROM purchase_invoices WHERE invoice_no = ? AND company_id = ?', [refNo, user.companyId]);
        if (purchase.length > 0) {
          isLinked = true;
          sourceModule = 'Purchase Invoice';
          sourceId = refNo;
          sourceTable = 'purchase_invoices';
        } else {
          // Check expenses
          const expense = await db.query<any>('SELECT voucher_no FROM expenses WHERE voucher_no = ? AND company_id = ?', [refNo, user.companyId]);
          if (expense.length > 0) {
            isLinked = true;
            sourceModule = 'Expense';
            sourceId = refNo;
            sourceTable = 'expenses';
          } else {
            // Check cashbox transactions
            const cashbox = await db.query<any>('SELECT ref_no, transaction_type FROM cashbox_transactions WHERE ref_no = ? AND company_id = ?', [refNo, user.companyId]);
            if (cashbox.length > 0) {
              isLinked = true;
              sourceModule = cashbox[0].transaction_type; // 'Receipt' or 'Payment'
              sourceId = refNo;
              sourceTable = 'cashbox_transactions';
            } else if (refNo.startsWith('WST-')) {
              isLinked = true;
              sourceModule = 'Waste';
              sourceId = refNo.replace('WST-', '');
              sourceTable = 'waste_transactions';
            } else if (refNo.startsWith('ADV-')) {
              isLinked = true;
              sourceModule = 'Employee Advance';
              sourceId = refNo.replace('ADV-', '');
              sourceTable = 'employee_advances';
            } else if (refNo.startsWith('PAY-')) {
              isLinked = true;
              sourceModule = 'Payroll';
              sourceId = refNo.replace('PAY-', '');
              sourceTable = 'payroll_runs';
            } else if (refNo.startsWith('FA-')) {
              isLinked = true;
              sourceModule = 'Fixed Asset';
              sourceId = refNo.replace('FA-PUR-', '').replace('FA-DISP-', '');
              sourceTable = 'fixed_assets';
            }
          }
        }
      }
    }

    // Prompt warning if linked and no option was chose
    if (isLinked && !deleteOption) {
      return NextResponse.json({
        isLinked: true,
        sourceModule,
        sourceId
      });
    }

    if (!reason) {
      return NextResponse.json(
        { message: 'Delete reason is required. / سبب الحذف مطلوب' },
        { status: 400 }
      );
    }

    await db.beginTransaction();
    try {
      // 1. Fetch lines for JSON snapshot
      const lines = await db.query<any>('SELECT * FROM journal_entry_lines WHERE journal_id = ?', [id]);
      const snapshot = JSON.stringify({ header: jv, lines });

      // 2. Reverse balance adjustments on accounts (ledger updates)
      for (const line of lines) {
        const accounts = await db.query<any>(
          `SELECT nature, current_balance FROM accounts WHERE account_code = ? AND company_id = ?`,
          [line.account_code, user.companyId]
        );
        if (accounts.length > 0) {
          const account = accounts[0];
          let reversalAdjustment = 0;
          if (account.nature.toLowerCase() === 'debit') {
            reversalAdjustment = line.credit - line.debit;
          } else {
            reversalAdjustment = line.debit - line.credit;
          }
          await db.execute(
            `UPDATE accounts SET current_balance = current_balance + ? WHERE account_code = ? AND company_id = ?`,
            [reversalAdjustment, line.account_code, user.companyId]
          );
        }
      }

      // 3. Mark JV as deleted
      await db.execute(
        `UPDATE journal_entries 
         SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? 
         WHERE journal_id = ? AND company_id = ?`,
        [user.username, reason, id, user.companyId]
      );
      await db.execute(
        `UPDATE journal_entry_lines 
         SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? 
         WHERE journal_id = ?`,
        [user.username, reason, id]
      );

      // 4. Insert JV record into Recycle Bin
      await db.execute(
        `INSERT INTO deleted_records (company_id, record_type, source_table, source_id, record_number, description, deleted_by, deleted_at, delete_reason, restore_deadline, original_module, json_snapshot)
         VALUES (?, 'journal_entry', 'journal_entries', ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP + INTERVAL '45 days', 'Journal Entries', ?)`,
        [user.companyId, id, id, jv.description, user.username, reason, snapshot]
      );

      // 5. Cascade source transaction deletion if selected
      if (deleteOption === 'full_source' && isLinked) {
        if (sourceModule === 'Sales Invoice') {
          await db.execute('UPDATE sales_invoices SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? WHERE invoice_no = ? AND company_id = ?', [user.username, reason, sourceId, user.companyId]);
          await db.execute('UPDATE sales_invoice_items SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? WHERE invoice_no = ?', [user.username, reason, sourceId]);
          
          // Reverse customer balance
          const inv = await db.query<any>('SELECT customer_id, payment_type, remaining_amount, exchange_rate FROM sales_invoices WHERE invoice_no = ? AND company_id = ?', [sourceId, user.companyId]);
          if (inv.length > 0 && inv[0].payment_type === 'Credit') {
            await db.execute('UPDATE customers SET current_balance = current_balance - ? WHERE id = ? AND company_id = ?', [Number(inv[0].remaining_amount || 0) * Number(inv[0].exchange_rate || 1), inv[0].customer_id, user.companyId]);
          }

          // Reverse inventory movements
          const movements = await db.query<any>('SELECT product_id, quantity FROM inventory_movements WHERE ref_no = ? AND company_id = ?', [sourceId, user.companyId]);
          for (const m of movements) {
            await db.execute('UPDATE products SET current_stock = current_stock + ? WHERE id = ? AND company_id = ?', [m.quantity, m.product_id, user.companyId]);
          }
          await db.execute('UPDATE inventory_movements SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? WHERE ref_no = ? AND company_id = ?', [user.username, reason, sourceId, user.companyId]);

          // Insert into Recycle Bin
          const items = await db.query('SELECT * FROM sales_invoice_items WHERE invoice_no = ?', [sourceId]);
          await db.execute(
            `INSERT INTO deleted_records (company_id, record_type, source_table, source_id, record_number, description, deleted_by, deleted_at, delete_reason, restore_deadline, original_module, json_snapshot)
             VALUES (?, 'sales_invoice', 'sales_invoices', ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP + INTERVAL '45 days', 'Sales Invoice', ?)`,
            [user.companyId, sourceId, sourceId, `Sales Invoice Ref: ${sourceId}`, user.username, reason, JSON.stringify({ header: inv[0], items })]
          );
        }
        else if (sourceModule === 'Purchase Invoice') {
          await db.execute('UPDATE purchase_invoices SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? WHERE invoice_no = ? AND company_id = ?', [user.username, reason, sourceId, user.companyId]);
          await db.execute('UPDATE purchase_invoice_items SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? WHERE invoice_no = ?', [user.username, reason, sourceId]);
          
          // Reverse supplier balance
          const inv = await db.query<any>('SELECT supplier_id, payment_type, remaining_amount, exchange_rate FROM purchase_invoices WHERE invoice_no = ? AND company_id = ?', [sourceId, user.companyId]);
          if (inv.length > 0 && inv[0].payment_type === 'Credit') {
            await db.execute('UPDATE suppliers SET current_balance = current_balance - ? WHERE id = ? AND company_id = ?', [Number(inv[0].remaining_amount || 0) * Number(inv[0].exchange_rate || 1), inv[0].supplier_id, user.companyId]);
          }

          // Reverse inventory movements
          const movements = await db.query<any>('SELECT product_id, quantity FROM inventory_movements WHERE ref_no = ? AND company_id = ?', [sourceId, user.companyId]);
          for (const m of movements) {
            const stockUpdate = await db.execute('UPDATE products SET current_stock = current_stock - ? WHERE id = ? AND company_id = ? AND current_stock >= ?', [m.quantity, m.product_id, user.companyId, m.quantity]);
            if (stockUpdate.rowsAffected === 0) {
              throw new Error(`Insufficient stock to delete purchase invoice ${sourceId}.`);
            }
          }
          await db.execute('UPDATE inventory_movements SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? WHERE ref_no = ? AND company_id = ?', [user.username, reason, sourceId, user.companyId]);

          // Insert into Recycle Bin
          const items = await db.query('SELECT * FROM purchase_invoice_items WHERE invoice_no = ?', [sourceId]);
          await db.execute(
            `INSERT INTO deleted_records (company_id, record_type, source_table, source_id, record_number, description, deleted_by, deleted_at, delete_reason, restore_deadline, original_module, json_snapshot)
             VALUES (?, 'purchase_invoice', 'purchase_invoices', ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP + INTERVAL '45 days', 'Purchase Invoice', ?)`,
            [user.companyId, sourceId, sourceId, `Purchase Invoice Ref: ${sourceId}`, user.username, reason, JSON.stringify({ header: inv[0], items })]
          );
        }
        else if (sourceModule === 'Receipt' || sourceModule === 'Payment') {
          await db.execute('UPDATE cashbox_transactions SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? WHERE ref_no = ? AND company_id = ?', [user.username, reason, sourceId, user.companyId]);
          const trans = await db.query<any>('SELECT *, exchange_rate FROM cashbox_transactions WHERE ref_no = ? AND company_id = ?', [sourceId, user.companyId]);
          
          // Reverse customer/supplier balance
          if (trans.length > 0 && trans[0].party_id) {
            if (sourceModule === 'Receipt') {
              await db.execute('UPDATE customers SET current_balance = current_balance + ? WHERE id = ? AND company_id = ?', [Number(trans[0].amount || 0) * Number(trans[0].exchange_rate || 1), trans[0].party_id, user.companyId]);
            } else {
              await db.execute('UPDATE suppliers SET current_balance = current_balance + ? WHERE id = ? AND company_id = ?', [Number(trans[0].amount || 0) * Number(trans[0].exchange_rate || 1), trans[0].party_id, user.companyId]);
            }
          }

          // Insert into Recycle Bin
          await db.execute(
            `INSERT INTO deleted_records (company_id, record_type, source_table, source_id, record_number, description, deleted_by, deleted_at, delete_reason, restore_deadline, original_module, json_snapshot)
             VALUES (?, ?, 'cashbox_transactions', ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP + INTERVAL '45 days', ?, ?)`,
            [user.companyId, sourceModule, sourceId, sourceId, `Cashbox Transaction ${sourceId}`, user.username, reason, sourceModule, JSON.stringify(trans[0])]
          );
        }
        else if (sourceModule === 'Expense') {
          await db.execute('UPDATE expenses SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? WHERE voucher_no = ? AND company_id = ?', [user.username, reason, sourceId, user.companyId]);
          const exp = await db.query<any>('SELECT * FROM expenses WHERE voucher_no = ?', [sourceId]);
          await db.execute(
            `INSERT INTO deleted_records (company_id, record_type, source_table, source_id, record_number, description, deleted_by, deleted_at, delete_reason, restore_deadline, original_module, json_snapshot)
             VALUES (?, 'Expense', 'expenses', ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP + INTERVAL '45 days', 'Expense', ?)`,
            [user.companyId, sourceId, sourceId, `Expense Voucher ${sourceId}`, user.username, reason, JSON.stringify(exp[0])]
          );
        }
        else if (sourceModule === 'Waste') {
          await db.execute('UPDATE waste_transactions SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? WHERE id = ? AND company_id = ?', [user.username, reason, sourceId, user.companyId]);
          const waste = await db.query<any>('SELECT * FROM waste_transactions WHERE id = ? AND company_id = ?', [sourceId, user.companyId]);
          
          // Reverse stock level
          if (waste.length > 0) {
            await db.execute('UPDATE products SET current_stock = current_stock + ? WHERE id = ? AND company_id = ?', [waste[0].quantity, waste[0].product_id, user.companyId]);
          }

          // Delete inventory movement
          await db.execute('UPDATE inventory_movements SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? WHERE ref_no = ? AND company_id = ?', [user.username, reason, 'WST-' + sourceId, user.companyId]);

          // Insert into Recycle Bin
          await db.execute(
            `INSERT INTO deleted_records (company_id, record_type, source_table, source_id, record_number, description, deleted_by, deleted_at, delete_reason, restore_deadline, original_module, json_snapshot)
             VALUES (?, 'Waste', 'waste_transactions', ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP + INTERVAL '45 days', 'Waste', ?)`,
            [user.companyId, sourceId, 'WST-' + sourceId, `Waste Transaction ${sourceId}`, user.username, reason, JSON.stringify(waste[0])]
          );
        }
        else if (sourceModule === 'Payroll') {
          await db.execute('UPDATE payroll_runs SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? WHERE id = ? AND company_id = ?', [user.username, reason, sourceId, user.companyId]);
          await db.execute('UPDATE payroll_items SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? WHERE payroll_run_id = ?', [user.username, reason, sourceId]);
          const run = await db.query<any>('SELECT * FROM payroll_runs WHERE id = ?', [sourceId]);
          const items = await db.query('SELECT * FROM payroll_items WHERE payroll_run_id = ?', [sourceId]);
          await db.execute(
            `INSERT INTO deleted_records (company_id, record_type, source_table, source_id, record_number, description, deleted_by, deleted_at, delete_reason, restore_deadline, original_module, json_snapshot)
             VALUES (?, 'payroll', 'payroll_runs', ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP + INTERVAL '45 days', 'Payroll', ?)`,
            [user.companyId, sourceId, sourceId, `Payroll Run Ref: ${sourceId}`, user.username, reason, JSON.stringify({ header: run[0], items })]
          );
        }
        else if (sourceModule === 'Fixed Asset') {
          await db.execute('UPDATE fixed_assets SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, delete_reason = ? WHERE id = ? AND company_id = ?', [user.username, reason, sourceId, user.companyId]);
          await db.execute('UPDATE asset_depreciation_schedule SET status = ? WHERE asset_id = ? AND status = ?', ['Cancelled', sourceId, 'Planned']);
          const asset = await db.query<any>('SELECT * FROM fixed_assets WHERE id = ?', [sourceId]);
          const schedule = await db.query<any>('SELECT * FROM asset_depreciation_schedule WHERE asset_id = ?', [sourceId]);
          await db.execute(
            `INSERT INTO deleted_records (company_id, record_type, source_table, source_id, record_number, description, deleted_by, deleted_at, delete_reason, restore_deadline, original_module, json_snapshot)
             VALUES (?, 'fixed_asset', 'fixed_assets', ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP + INTERVAL '45 days', 'Fixed Asset', ?)`,
            [user.companyId, sourceId, sourceId, `Fixed Asset Ref: ${sourceId}`, user.username, reason, JSON.stringify({ header: asset[0], schedule })]
          );
        }
      }

      // 6. Log to Audit Trail
      await db.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details) 
         VALUES (?, ?, ?, ?);`,
        [user.companyId, user.username, 'Delete Record', `Deleted Journal entry ${id} | Reason: ${reason} | Cascade option: ${deleteOption || 'None'}`]
      );

      await db.commit();
      return NextResponse.json({
        message: 'Journal entry deleted successfully / تم حذف السجل بنجاح'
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
    console.error('API Error in vouchers/jv/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
