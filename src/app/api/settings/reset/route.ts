import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { AuthHelper } from '@/services/auth-helper';

export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    // Must be Administrator
    if (user.role !== 'Administrator') {
      return NextResponse.json(
        { message: 'Access Denied: Admin permissions required. / لا تملك صلاحيات مدير النظام' },
        { status: 403 }
      );
    }

    const { confirmationText, password, resetStock } = await req.json();

    if (confirmationText !== 'RESET') {
      return NextResponse.json(
        { message: 'Invalid confirmation text. / نص التأكيد غير صحيح' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Verify password
    const userRows = await db.query<any>(
      `SELECT password_hash FROM users WHERE id = ?`,
      [user.userId]
    );

    if (userRows.length === 0) {
      return NextResponse.json({ message: 'User not found' }, { status: 404 });
    }

    const isMatch = AuthHelper.verifyPassword(password, userRows[0].password_hash);
    if (!isMatch) {
      return NextResponse.json(
        { message: 'Invalid admin password. / كلمة مرور مدير النظام غير صحيحة' },
        { status: 401 }
      );
    }

    // 1. Create backup automatically before reset
    const backupName = 'Auto_Backup_Before_Reset_' + Math.floor(Math.random() * 9000 + 1000);
    const filePath = await db.backup(backupName);
    
    // Log backup in table
    let fileSize = 0;
    try {
      const fs = require('fs');
      const stats = fs.statSync(filePath);
      fileSize = stats.size;
    } catch (e) {
    if (e && ((e as any).name === 'MaintenanceModeError' || (e as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (e as any).messageAr || (e as any).message,
        messageEn: (e as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }}

    await db.execute(
      `INSERT INTO backups (company_id, backup_name, backup_date, file_path, file_size, status, created_by, notes) 
       VALUES (?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?);`,
      [user.companyId, 'قبل تصفير العمليات', filePath, fileSize, 'Success', user.username, 'نسخة احتياطية تلقائية تم إنشاؤها قبل تصفير العمليات']
    );

    // 2. Perform transactional deletions
    await db.beginTransaction();
    try {
      // Clear operational transactions
      await db.execute(`DELETE FROM sales_invoices WHERE company_id = ?`, [user.companyId]);
      await db.execute(`DELETE FROM sales_invoice_items WHERE invoice_no NOT IN (SELECT invoice_no FROM sales_invoices)`);
      
      await db.execute(`DELETE FROM purchase_invoices WHERE company_id = ?`, [user.companyId]);
      await db.execute(`DELETE FROM purchase_invoice_items WHERE invoice_no NOT IN (SELECT invoice_no FROM purchase_invoices)`);

      await db.execute(`DELETE FROM sales_returns WHERE company_id = ?`, [user.companyId]);
      await db.execute(`DELETE FROM sales_return_items WHERE return_no NOT IN (SELECT return_no FROM sales_returns)`);

      await db.execute(`DELETE FROM purchase_returns WHERE company_id = ?`, [user.companyId]);
      await db.execute(`DELETE FROM purchase_return_items WHERE return_no NOT IN (SELECT return_no FROM purchase_returns)`);

      await db.execute(`DELETE FROM journal_entries WHERE company_id = ?`, [user.companyId]);
      await db.execute(`DELETE FROM journal_entry_lines WHERE journal_id NOT IN (SELECT journal_id FROM journal_entries)`);

      await db.execute(`DELETE FROM cashbox_transactions WHERE company_id = ?`, [user.companyId]);
      await db.execute(`DELETE FROM expenses WHERE company_id = ?`, [user.companyId]);
      await db.execute(`DELETE FROM inventory_movements WHERE company_id = ?`, [user.companyId]);
      await db.execute(`DELETE FROM waste_transactions WHERE company_id = ?`, [user.companyId]);

      await db.execute(`DELETE FROM payroll_runs WHERE company_id = ?`, [user.companyId]);
      await db.execute(`DELETE FROM payroll_items WHERE company_id = ?`, [user.companyId]);
      await db.execute(`DELETE FROM employee_advances WHERE company_id = ?`, [user.companyId]);

      await db.execute(`DELETE FROM asset_transactions WHERE company_id = ?`, [user.companyId]);
      await db.execute(`DELETE FROM asset_depreciation_schedule WHERE company_id = ?`, [user.companyId]);

      await db.execute(`DELETE FROM deleted_records WHERE company_id = ?`, [user.companyId]);
      await db.execute(`DELETE FROM print_logs WHERE company_id = ?`, [user.companyId]);
      await db.execute(`DELETE FROM backups WHERE company_id = ?`, [user.companyId]);

      // 3. Reset balances and counters
      await db.execute(
        `UPDATE accounts SET current_balance = 0, opening_balance = 0 WHERE company_id = ?`,
        [user.companyId]
      );
      await db.execute(
        `UPDATE customers SET current_balance = 0, opening_balance = 0 WHERE company_id = ?`,
        [user.companyId]
      );
      await db.execute(
        `UPDATE suppliers SET current_balance = 0, opening_balance = 0 WHERE company_id = ?`,
        [user.companyId]
      );

      // Reset product stock if confirmed
      if (resetStock) {
        await db.execute(
          `UPDATE products SET current_stock = 0 WHERE company_id = ?`,
          [user.companyId]
        );
      }

      // Reset fixed assets accumulated depreciation
      await db.execute(
        `UPDATE fixed_assets SET accumulated_depreciation = 0, net_book_value = purchase_cost WHERE company_id = ?`,
        [user.companyId]
      );

      // Clear notifications too
      await db.execute(`DELETE FROM notifications WHERE company_id = ?`, [user.companyId]);

      // 4. Log operation in audit_logs
      await db.execute(`DELETE FROM audit_logs WHERE company_id = ?`, [user.companyId]);
      await db.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details) 
         VALUES (?, ?, 'System Reset', ?)`,
        [user.companyId, user.username, 'تم تصفير جميع العمليات والقيود المالية وإعادة تهيئة الحسابات والأرصدة إلى الصفر']
      );

      await db.commit();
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

    return NextResponse.json({
      message: 'System transactions reset completed successfully. / تم تصفير جميع العمليات بنجاح'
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
    console.error('API Error in settings/reset/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
