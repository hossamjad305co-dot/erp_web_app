import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';

async function syncNotifications(db: any, companyId: number) {
  const today = new Date();
  const format = (d: Date) => d.toISOString().split('T')[0];

  const d30 = format(new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000));
  const ago30 = format(new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000));
  const todayStr = format(today);

  // 1. Sync Low Stock alerts
  const lowStockProducts = await db.query(
    `SELECT id, code, name_ar, name_en, current_stock, min_stock_level 
     FROM products 
     WHERE company_id = ? AND current_stock <= min_stock_level`,
    [companyId]
  );

  const activeLowStockIds: string[] = [];
  for (const p of lowStockProducts) {
    const notifId = `low-stock-${p.id}`;
    activeLowStockIds.push(notifId);

    const existing = await db.query('SELECT id FROM notifications WHERE id = ?', [notifId]);
    if (existing.length === 0) {
      await db.execute(
        `INSERT INTO notifications (id, company_id, type, title_ar, title_en, message_ar, message_en, target_module, target_id, target_url, severity)
         VALUES (?, ?, 'Low Stock', 'تنبيه مخزون منخفض', 'Low Stock Alert', ?, ?, 'products', ?, ?, 'Medium')`,
        [
          notifId,
          companyId,
          `المنتج ${p.name_ar} شارف على النفاد (المتبقي: ${p.current_stock})`,
          `Product ${p.name_en} is running low on stock (Remaining: ${p.current_stock})`,
          p.id.toString(),
          `?tab=products&id=${p.id}`,
        ]
      );
    }
  }

  // 2. Sync Expiry Alerts
  const expiringItems = await db.query(
    `SELECT DISTINCT p.id, p.code, p.name_ar, p.name_en, im.batch_no, im.expiry_date, p.current_stock
     FROM inventory_movements im
     INNER JOIN products p ON im.product_id = p.id
     WHERE im.company_id = ? AND im.expiry_date IS NOT NULL AND im.expiry_date != ''
       AND im.expiry_date <= ? AND p.current_stock > 0`,
    [companyId, d30]
  );

  const activeExpiryIds: string[] = [];
  for (const item of expiringItems) {
    const notifId = `expiry-${item.id}-${item.batch_no.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    activeExpiryIds.push(notifId);

    const existing = await db.query('SELECT id FROM notifications WHERE id = ?', [notifId]);
    if (existing.length === 0) {
      const isExpired = item.expiry_date < todayStr;
      const titleAr = isExpired ? 'منتج منتهي الصلاحية' : 'تنبيه انتهاء الصلاحية قريب';
      const titleEn = isExpired ? 'Expired Product Alert' : 'Expiring Product Warning';
      const severity = isExpired ? 'Critical' : 'High';

      await db.execute(
        `INSERT INTO notifications (id, company_id, type, title_ar, title_en, message_ar, message_en, target_module, target_id, target_url, severity)
         VALUES (?, ?, 'Expiring Product', ?, ?, ?, ?, 'products', ?, ?, ?)`,
        [
          notifId,
          companyId,
          titleAr,
          titleEn,
          `الدفعة ${item.batch_no} من المنتج ${item.name_ar} تنتهي في ${item.expiry_date}`,
          `Batch ${item.batch_no} of ${item.name_en} expires on ${item.expiry_date}`,
          item.id.toString(),
          `?tab=products&id=${item.id}&batch=${item.batch_no}`,
          severity,
        ]
      );
    }
  }

  // Get settings for payment notifications
  const getSettingVal = async (name: string, def: string) => {
    const rows = await db.query('SELECT value FROM settings WHERE name = ? AND company_id = ?', [name, companyId]);
    return rows.length > 0 ? rows[0].value : def;
  };

  const custOverdueDays = Number(await getSettingVal('Customer Overdue Days Threshold', '30')) || 30;
  const suppOverdueDays = Number(await getSettingVal('Supplier Overdue Days Threshold', '30')) || 30;
  const showUnpaid = (await getSettingVal('Show Unpaid Invoices', 'Yes')) === 'Yes';
  const showPartial = (await getSettingVal('Show Partial Invoices', 'Yes')) === 'Yes';
  const showCreditLimit = (await getSettingVal('Show Credit Limit Warnings', 'Yes')) === 'Yes';
  const enablePaymentNotifs = (await getSettingVal('Enable Payment Notifications', 'Yes')) === 'Yes';

  // 3. Customer Receivables & Overdue Payment Notifications
  const activeCustomerIds: string[] = [];
  if (enablePaymentNotifs && showCreditLimit) {
    const customersLimit = await db.query(
      `SELECT id, name, code, credit_limit, current_balance 
       FROM customers 
       WHERE company_id = ? AND credit_limit > 0 AND current_balance > credit_limit`,
      [companyId]
    );
    for (const c of customersLimit) {
      const notifId = `customer-limit-${c.id}`;
      activeCustomerIds.push(notifId);
      
      const existing = await db.query('SELECT id FROM notifications WHERE id = ?', [notifId]);
      if (existing.length === 0) {
        await db.execute(
          `INSERT INTO notifications (id, company_id, type, title_ar, title_en, message_ar, message_en, target_module, target_id, target_url, severity)
           VALUES (?, ?, 'Credit Limit Warning', 'تجاوز الحد الائتماني للعميل', 'Customer Credit Limit Exceeded', ?, ?, 'partners', ?, ?, 'High')`,
          [
            notifId,
            companyId,
            `العميل ${c.name} (${c.code}) تجاوز الحد الائتماني (الرصيد: ${c.current_balance} ₪، الحد: ${c.credit_limit} ₪)`,
            `Customer ${c.name} (${c.code}) exceeded credit limit (Balance: ${c.current_balance} ILS, Limit: ${c.credit_limit} ILS)`,
            c.id.toString(),
            `?tab=partners&type=customer&id=${c.id}`,
          ]
        );
      }
    }
  }

  // 4. Overdue/unpaid customer invoices
  const activeCustomerInvoiceIds: string[] = [];
  if (enablePaymentNotifs) {
    const salesInvoices = await db.query(
      `SELECT i.invoice_no, i.invoice_date, i.grand_total, i.paid_amount, i.remaining_amount, c.name as customer_name, i.customer_id
       FROM sales_invoices i
       INNER JOIN customers c ON i.customer_id = c.id
       WHERE i.company_id = ? AND i.remaining_amount > 0`,
      [companyId]
    );

    const todayMs = new Date().getTime();
    for (const inv of salesInvoices) {
      const invDate = (inv.invoice_date instanceof Date) ? inv.invoice_date : new Date(String(inv.invoice_date).split(' ')[0]);
      const daysDiff = Math.floor((todayMs - invDate.getTime()) / (24 * 60 * 60 * 1000));
      const isOverdue = daysDiff > custOverdueDays;
      const isUnpaid = inv.paid_amount === 0;
      const isPartial = inv.paid_amount > 0 && inv.remaining_amount > 0;

      if ((isUnpaid && showUnpaid) || (isPartial && showPartial) || isOverdue) {
        const notifId = `cust-invoice-due-${inv.invoice_no}`;
        activeCustomerInvoiceIds.push(notifId);

        const existing = await db.query('SELECT id FROM notifications WHERE id = ?', [notifId]);
        if (existing.length === 0) {
          let titleAr = 'فاتورة عميل غير مدفوعة';
          let titleEn = 'Unpaid Customer Invoice';
          let severity = 'Medium';

          if (isOverdue) {
            titleAr = 'فاتورة عميل متأخرة الدفع';
            titleEn = 'Overdue Customer Invoice';
            severity = 'High';
          } else if (isPartial) {
            titleAr = 'فاتورة عميل مدفوعة جزئياً';
            titleEn = 'Partially Paid Customer Invoice';
          }

          await db.execute(
            `INSERT INTO notifications (id, company_id, type, title_ar, title_en, message_ar, message_en, target_module, target_id, target_url, severity)
             VALUES (?, ?, 'Customer Receivable', ?, ?, ?, ?, 'invoices', ?, ?, ?)`,
            [
              notifId,
              companyId,
              titleAr,
              titleEn,
              `الفاتورة رقم ${inv.invoice_no} للزبون ${inv.customer_name} ${isOverdue ? `متأخرة بـ ${daysDiff} يوم` : 'غير مدفوعة'} (المتبقي: ${inv.remaining_amount} ₪)`,
              `Invoice ${inv.invoice_no} for ${inv.customer_name} is ${isOverdue ? `overdue by ${daysDiff} days` : 'unpaid'} (Remaining: ${inv.remaining_amount} ILS)`,
              inv.invoice_no,
              `?tab=invoices&type=Sales&invoiceNo=${inv.invoice_no}`,
              severity,
            ]
          );
        }
      }
    }
  }

  // 5. Overdue/unpaid supplier invoices
  const activeSupplierInvoiceIds: string[] = [];
  if (enablePaymentNotifs) {
    const purchaseInvoices = await db.query(
      `SELECT i.invoice_no, i.invoice_date, i.grand_total, i.paid_amount, i.remaining_amount, s.name as supplier_name, i.supplier_id
       FROM purchase_invoices i
       INNER JOIN suppliers s ON i.supplier_id = s.id
       WHERE i.company_id = ? AND i.remaining_amount > 0`,
      [companyId]
    );

    const todayMs = new Date().getTime();
    for (const inv of purchaseInvoices) {
      const invDate = (inv.invoice_date instanceof Date) ? inv.invoice_date : new Date(String(inv.invoice_date).split(' ')[0]);
      const daysDiff = Math.floor((todayMs - invDate.getTime()) / (24 * 60 * 60 * 1000));
      const isOverdue = daysDiff > suppOverdueDays;
      const isUnpaid = inv.paid_amount === 0;
      const isPartial = inv.paid_amount > 0 && inv.remaining_amount > 0;

      if ((isUnpaid && showUnpaid) || (isPartial && showPartial) || isOverdue) {
        const notifId = `supp-invoice-due-${inv.invoice_no}`;
        activeSupplierInvoiceIds.push(notifId);

        const existing = await db.query('SELECT id FROM notifications WHERE id = ?', [notifId]);
        if (existing.length === 0) {
          let titleAr = 'فاتورة مورد مستحقة الدفع';
          let titleEn = 'Supplier Invoice Payable';
          let severity = 'Medium';

          if (isOverdue) {
            titleAr = 'فاتورة مورد متأخرة ومستحقة';
            titleEn = 'Overdue Supplier Invoice';
            severity = 'High';
          } else if (isPartial) {
            titleAr = 'فاتورة مورد مدفوعة جزئياً';
            titleEn = 'Partially Paid Supplier Invoice';
          }

          await db.execute(
            `INSERT INTO notifications (id, company_id, type, title_ar, title_en, message_ar, message_en, target_module, target_id, target_url, severity)
             VALUES (?, ?, 'Supplier Payable', ?, ?, ?, ?, 'invoices', ?, ?, ?)`,
            [
              notifId,
              companyId,
              titleAr,
              titleEn,
              `الفاتورة رقم ${inv.invoice_no} للمورد ${inv.supplier_name} ${isOverdue ? `متأخرة بـ ${daysDiff} يوم` : 'مستحقة'} (المتبقي: ${inv.remaining_amount} ₪)`,
              `Invoice ${inv.invoice_no} for ${inv.supplier_name} is ${isOverdue ? `overdue by ${daysDiff} days` : 'due'} (Remaining: ${inv.remaining_amount} ILS)`,
              inv.invoice_no,
              `?tab=invoices&type=Purchase&invoiceNo=${inv.invoice_no}`,
              severity,
            ]
          );
        }
      }
    }
  }

  // Clear stale dynamic notifications that are no longer true
  const allNotifications = await db.query('SELECT id, type FROM notifications WHERE company_id = ?', [companyId]);
  for (const n of allNotifications) {
    if (n.type === 'Low Stock' && !activeLowStockIds.includes(n.id)) {
      await db.execute('DELETE FROM notifications WHERE id = ?', [n.id]);
    }
    if (n.type === 'Expiring Product' && !activeExpiryIds.includes(n.id)) {
      await db.execute('DELETE FROM notifications WHERE id = ?', [n.id]);
    }
    if (n.type === 'Credit Limit Warning' && !activeCustomerIds.includes(n.id)) {
      await db.execute('DELETE FROM notifications WHERE id = ?', [n.id]);
    }
    if (n.type === 'Customer Receivable' && !activeCustomerInvoiceIds.includes(n.id)) {
      await db.execute('DELETE FROM notifications WHERE id = ?', [n.id]);
    }
    if (n.type === 'Supplier Payable' && !activeSupplierInvoiceIds.includes(n.id)) {
      await db.execute('DELETE FROM notifications WHERE id = ?', [n.id]);
    }
    if (n.type === 'Invoice Due') {
      await db.execute('DELETE FROM notifications WHERE id = ?', [n.id]);
    }
  }
}

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const db = await getDb();
    await syncNotifications(db, user.companyId);

    const rows = await db.query<any>(
      `SELECT * FROM notifications 
       WHERE company_id = ? AND deleted_at IS NULL
       ORDER BY created_at DESC`,
      [user.companyId]
    );

    return NextResponse.json({ notifications: rows });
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
    console.error('API Error in notifications/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const { action, id } = await req.json();
    const db = await getDb();

    if (action === 'read') {
      await db.execute('UPDATE notifications SET is_read = 1 WHERE id = ? AND company_id = ?', [id, user.companyId]);
      return NextResponse.json({ message: 'Notification marked as read / تم فتح تفاصيل الإشعار' });
    }

    if (action === 'dismiss') {
      if (user.role !== 'Admin' && user.role !== 'Manager') {
        return NextResponse.json({ message: 'Unauthorized: Only administrators or managers can dismiss alerts. / غير مصرح: للمشرفين والمدراء فقط.' }, { status: 403 });
      }
      await db.execute('UPDATE notifications SET deleted_at = CURRENT_TIMESTAMP WHERE id = ? AND company_id = ?', [id, user.companyId]);
      return NextResponse.json({ message: 'Notification dismissed / تم استبعاد التنبيه بنجاح' });
    }

    if (action === 'read_all') {
      await db.execute('UPDATE notifications SET is_read = 1 WHERE company_id = ? AND deleted_at IS NULL', [user.companyId]);
      return NextResponse.json({ message: 'All notifications marked as read' });
    }

    return NextResponse.json({ message: 'Invalid action' }, { status: 400 });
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
    console.error('API Error in notifications/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
