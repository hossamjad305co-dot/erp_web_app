import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { InventoryEngine } from '@/services/inventory-engine';
import { AccountingEngine } from '@/services/accounting-engine';
import { getNextDocumentNumber } from '@/services/document-numbering';

// Helper to get settings
async function getSetting(db: any, name: string, companyId: number): Promise<string> {
  const rows = await db.query('SELECT value FROM settings WHERE name = ? AND company_id = ?', [name, companyId]);
  return rows.length > 0 ? rows[0].value : '';
}

// GET tables state and orders
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Restaurant_Tables', 'view');
    if (!isAuthorized) {
      return NextResponse.json({ message: 'Access Denied / لا تملك الصلاحية' }, { status: 403 });
    }

    const db = await getDb();
    
    // Fetch table count setting
    const tableCountStr = await getSetting(db, 'Table Count', user.companyId) || '10';
    const tableCount = parseInt(tableCountStr, 10) || 10;

    // Fetch active (unpaid) orders
    const activeOrders = await db.query<any>(
      `SELECT * FROM restaurant_orders 
       WHERE company_id = ? AND status != 'Paid' AND status != 'Empty'`,
      [user.companyId]
    );

    // Map active orders by table number
    const ordersMap: Record<number, any> = {};
    for (const order of activeOrders) {
      const items = await db.query<any>(
        `SELECT roi.*, p.name_ar, p.name_en, p.code 
         FROM restaurant_order_items roi
         INNER JOIN products p ON roi.product_id = p.id
         WHERE roi.order_id = ?`,
        [order.id]
      );
      ordersMap[order.table_number] = { ...order, items };
    }

    // Build tables list
    const tables = [];
    for (let i = 1; i <= tableCount; i++) {
      const activeOrder = ordersMap[i];
      tables.push({
        tableNumber: i,
        status: activeOrder ? activeOrder.status : 'Empty', // 'Empty', 'Occupied', 'Ordered', 'Not paid'
        activeOrder: activeOrder || null
      });
    }

    return NextResponse.json({ tables, tableCount });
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
    console.error('API Error in tables/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST create/update orders, mark paid, upload receipt
export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const body = await req.json();
    const { action } = body;
    const db = await getDb();

    // ACTION 1: Save Table Order Draft
    if (action === 'save-order') {
      const isAuthorized = await hasApiPermission(user, 'Restaurant_Tables', 'add');
      if (!isAuthorized) {
        return NextResponse.json({ message: 'Access Denied / لا تملك الصلاحية' }, { status: 403 });
      }

      const { tableNumber: tNum, waiterName: wName, items: oItems, status: oStatus, subtotal: sub, discount: disc, tax: tx, grandTotal: gTotal } = body;

      if (!tNum || !wName || !oItems || oItems.length === 0) {
        return NextResponse.json({ message: 'Required fields are missing. / حقول الطلب غير كاملة' }, { status: 400 });
      }

      await db.beginTransaction();
      try {
        // Check if there is already an active order for this table
        const existingOrder = await db.query<any>(
          `SELECT id FROM restaurant_orders WHERE table_number = ? AND company_id = ? AND status != 'Paid'`,
          [Number(tNum), user.companyId]
        );

        let orderId: number;
        if (existingOrder.length > 0) {
          orderId = existingOrder[0].id;
          await db.execute(
            `UPDATE restaurant_orders 
             SET waiter_name = ?, status = ?, subtotal = ?, discount = ?, tax = ?, grand_total = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ? AND company_id = ?`,
            [wName, oStatus || 'Occupied', Number(sub || 0), Number(disc || 0), Number(tx || 0), Number(gTotal || 0), orderId, user.companyId]
          );
          // Delete old items
          await db.execute(`DELETE FROM restaurant_order_items WHERE order_id = ?`, [orderId]);
        } else {
          // Create new order
          const result = await db.execute(
            `INSERT INTO restaurant_orders (company_id, table_number, waiter_name, status, subtotal, discount, tax, grand_total)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
            [user.companyId, Number(tNum), wName, oStatus || 'Occupied', Number(sub || 0), Number(disc || 0), Number(tx || 0), Number(gTotal || 0)]
          );
          orderId = result.lastID as number;
        }

        // Insert items
        for (const item of oItems) {
          await db.execute(
            `INSERT INTO restaurant_order_items (order_id, product_id, quantity, unit_price, unit_used, subtotal)
             VALUES (?, ?, ?, ?, ?, ?);`,
            [orderId, Number(item.productId), Number(item.quantity), Number(item.unitPrice), item.unitUsed || 'حبة / Pcs', Number(item.subtotal || item.quantity * item.unitPrice)]
          );
        }

        await db.commit();
        return NextResponse.json({ message: 'Table order saved successfully / تم حفظ الطلب بنجاح', orderId });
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
    }

    // ACTION 2: Mark Table Order as Paid (Generates standard Sales Invoice)
    if (action === 'mark-paid') {
      const isAuthorized = await hasApiPermission(user, 'Table_Pay', 'edit');
      if (!isAuthorized) {
        return NextResponse.json({ message: 'Access Denied: Pay permission required / لا تملك صلاحية الدفع للطلب' }, { status: 403 });
      }

      const { orderId, paymentMethod, receiptImagePath } = body;

      if (!orderId || !paymentMethod) {
        return NextResponse.json({ message: 'Order ID and payment method are required. / حقول الدفع غير كاملة' }, { status: 400 });
      }

      // Fetch active order
      const orderRows = await db.query<any>(
        `SELECT * FROM restaurant_orders WHERE id = ? AND company_id = ? AND status != 'Paid'`,
        [Number(orderId), user.companyId]
      );
      if (orderRows.length === 0) {
        return NextResponse.json({ message: 'Active order not found / لا يوجد طلب نشط لهذه الطاولة' }, { status: 404 });
      }
      const order = orderRows[0];

      // Fetch order items
      const orderItems = await db.query<any>(
        `SELECT roi.*, p.name_ar, p.name_en, p.code, p.purchase_price, p.current_stock, p.base_unit, p.conversion_factor
         FROM restaurant_order_items roi
         INNER JOIN products p ON roi.product_id = p.id
         WHERE roi.order_id = ?`,
        [order.id]
      );

      if (orderItems.length === 0) {
        return NextResponse.json({ message: 'Order has no items. / الطلب لا يحتوي على أصناف' }, { status: 400 });
      }

      const invoiceDate = new Date().toISOString().split('T')[0];
      const walkInRows = await db.query<any>(
        `SELECT id FROM customers WHERE company_id = ? AND code = 'C1001' AND deleted_at IS NULL LIMIT 1`,
        [user.companyId]
      );

      if (walkInRows.length === 0) {
        return NextResponse.json(
          { message: 'Default walk-in customer C1001 is missing for this company. / العميل النقدي الافتراضي C1001 غير موجود لهذه الشركة' },
          { status: 400 }
        );
      }
      const customerId = walkInRows[0].id;

      // Verify stock availability
      for (const item of orderItems) {
        const factor = item.unit_used === item.base_unit ? 1.0 : (item.conversion_factor || 1.0);
        const qtyBase = Number(item.quantity) * factor;

        if (item.current_stock < qtyBase) {
          return NextResponse.json(
            { message: `Insufficient stock for product ${item.code}. Available: ${item.current_stock}, Requested: ${qtyBase} / لا توجد كمية كافية بالمخزن` },
            { status: 400 }
          );
        }
      }

      // Start transaction to execute standard sales posting
      await db.beginTransaction();
      try {
        const invoiceNo = await getNextDocumentNumber(db, user.companyId, 'TBL');
        const voucherNo = await getNextDocumentNumber(db, user.companyId, 'REC');

        // 1. Post Sales Invoice header
        await db.execute(
          `INSERT INTO sales_invoices (
            invoice_no, company_id, invoice_date, customer_id, payment_type, payment_status, currency, exchange_rate, 
            subtotal, discount, tax, tax_rate, grand_total, paid_amount, remaining_amount, payment_account, 
            payment_date, linked_receipt_voucher_id, payment_notes, notes, created_by, table_number, waiter_name
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            invoiceNo,
            user.companyId,
            invoiceDate,
            customerId,
            paymentMethod,
            'Paid', // Full payment
            'ILS',
            1.0,
            order.subtotal,
            order.discount,
            order.tax,
            0.16, // Default Palestinian tax rate
            order.grand_total,
            order.grand_total, // Paid in full
            0.0, // Remaining
            paymentMethod === 'Bank' ? '1002' : '1001',
            invoiceDate,
            voucherNo,
            `Table order payment for table ${order.table_number}`,
            `Table ${order.table_number} Order Bill / فاتورة طاولة رقم ${order.table_number}`,
            user.username,
            order.table_number,
            order.waiter_name
          ]
        );

        // 2. Post invoice items and decrement stock
        let totalCostILS = 0;
        for (const item of orderItems) {
          const factor = item.unit_used === item.base_unit ? 1.0 : (item.conversion_factor || 1.0);
          const qtyBase = Number(item.quantity) * factor;
          const costPriceILS = item.purchase_price || 0;
          const itemCostILS = qtyBase * costPriceILS;
          totalCostILS += itemCostILS;

          const itemSubtotal = Number(item.quantity) * Number(item.unit_price);
          const profitILS = itemSubtotal - itemCostILS;

          await db.execute(
            `INSERT INTO sales_invoice_items (invoice_no, product_id, quantity, unit_price, unit_used, subtotal, cost_price, profit) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
            [invoiceNo, item.product_id, item.quantity, item.unit_price, item.unit_used, itemSubtotal, costPriceILS, profitILS]
          );

          // Decrement stock
          await InventoryEngine.recordMovement({
            companyId: user.companyId,
            productId: item.product_id,
            movementType: 'Sale',
            refNo: invoiceNo,
            quantity: item.quantity,
            unitUsed: item.unit_used,
            costPrice: costPriceILS,
            salesPrice: item.unit_price,
            notes: `Sold via Table ${order.table_number} Order / مبيعات طاولة رقم ${order.table_number}`,
            operator: user.username
          }, db);
        }

        // 3. Post Invoice JV
        const jvLines = [
          // Debit Customer A/R (1200) for full invoice amount
          {
            accountCode: '1200',
            debit: order.grand_total,
            credit: 0,
            notes: `Customer A/R debit for table ${order.table_number} bill`
          },
          // Credit Sales Revenue account (4001)
          {
            accountCode: '4001',
            debit: 0,
            credit: order.subtotal - order.discount,
            notes: `Sales Revenue for table ${order.table_number} bill`
          }
        ];

        if (order.tax > 0) {
          jvLines.push({
            accountCode: '2200',
            debit: 0,
            credit: order.tax,
            notes: `VAT Tax Collected for table ${order.table_number} bill`
          });
        }

        if (totalCostILS > 0) {
          jvLines.push({
            accountCode: '5003',
            debit: totalCostILS,
            credit: 0,
            notes: `COGS for Table ${order.table_number} Bill`
          });
          jvLines.push({
            accountCode: '1300',
            debit: 0,
            credit: totalCostILS,
            notes: `Inventory reduction for Table ${order.table_number} Bill`
          });
        }

        await AccountingEngine.postJournalEntry({
          companyId: user.companyId,
          entryDate: invoiceDate,
          refType: 'Invoice',
          refNo: invoiceNo,
          description: `Sales Invoice / قيد فاتورة طاولة رقم ${order.table_number}`,
          operator: user.username,
          lines: jvLines
        }, db);

        // 4. Create Cashbox Transaction & Receipt Voucher JV
        const pAccount = paymentMethod === 'Bank' ? '1002' : '1001';
        await db.execute(
          `INSERT INTO cashbox_transactions (
            company_id, ref_no, transaction_date, account_code, party_type, party_id, amount, transaction_type, 
            notes, currency, exchange_rate, created_by, source_type, source_id, invoice_no
          ) VALUES (?, ?, ?, ?, 'Customer', ?, ?, 'Receipt', ?, 'ILS', 1.0, ?, 'Sales Invoice', ?, ?);`,
          [
            user.companyId,
            voucherNo,
            invoiceDate,
            pAccount,
            customerId,
            order.grand_total,
            `Receipt Voucher for Table ${order.table_number} order`,
            user.username,
            invoiceNo,
            invoiceNo
          ]
        );

        const voucherJvLines = [
          {
            accountCode: pAccount,
            debit: order.grand_total,
            credit: 0,
            notes: `Receipt Voucher for table ${order.table_number} bill`
          },
          {
            accountCode: '1200',
            debit: 0,
            credit: order.grand_total,
            notes: `Customer A/R settlement for table ${order.table_number} bill`
          }
        ];

        await AccountingEngine.postJournalEntry({
          companyId: user.companyId,
          entryDate: invoiceDate,
          refType: 'Voucher',
          refNo: voucherNo,
          description: `Receipt Voucher / سند طاولة رقم ${order.table_number} - فاتورة: ${invoiceNo}`,
          operator: user.username,
          lines: voucherJvLines
        }, db);

        // 5. Update restaurant table order state
        await db.execute(
          `UPDATE restaurant_orders 
           SET status = 'Paid', payment_method = ?, receipt_image_path = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = ? AND company_id = ?`,
          [paymentMethod, receiptImagePath || null, order.id, user.companyId]
        );

        // Link attachment record if receipt path is provided
        if (receiptImagePath) {
          await db.execute(
            `INSERT INTO attachments (company_id, entity_type, entity_id, file_name, file_path)
             VALUES (?, 'Invoice', ?, 'Receipt_Transfer', ?);`,
            [user.companyId, invoiceNo, receiptImagePath]
          );
        }

        await db.commit();
        return NextResponse.json({ 
          message: 'Table order billed and paid successfully / تم سداد طلب الطاولة بنجاح وتوليد الفاتورة', 
          invoiceNo,
          voucherNo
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
    }

    return NextResponse.json({ message: 'Invalid action / إجراء غير صالح' }, { status: 400 });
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
    console.error('API Error in tables/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
