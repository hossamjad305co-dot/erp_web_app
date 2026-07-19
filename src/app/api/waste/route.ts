import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { AccountingEngine } from '@/services/accounting-engine';
import { InventoryEngine } from '@/services/inventory-engine';


// Helper to get settings
async function getSetting(db: any, name: string, companyId: number): Promise<string> {
  const rows = await db.query('SELECT value FROM settings WHERE name = ? AND company_id = ?', [name, companyId]);
  return rows.length > 0 ? rows[0].value : '';
}

// GET waste transactions and expiry alerts
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Products', 'view');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية استعراض تقارير التالف' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type'); // 'alerts', 'report', or empty
    const search = searchParams.get('search');
    const reason = searchParams.get('reason');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    const db = await getDb();

    const id = searchParams.get('id');
    if (id) {
      const rows = await db.query<any>(
        `SELECT wt.*, p.name_ar as product_name_ar, p.name_en as product_name_en, p.code as product_code, p.purchase_price
         FROM waste_transactions wt
         INNER JOIN products p ON wt.product_id = p.id
         WHERE wt.id = ? AND wt.company_id = ?`,
        [Number(id), user.companyId]
      );
      if (rows.length === 0) {
        return NextResponse.json({ message: 'Waste transaction not found' }, { status: 404 });
      }
      return NextResponse.json({ wasteTransaction: rows[0] });
    }

    // 1. Expiry & Low Stock Alerts
    if (type === 'alerts') {
      const today = new Date();
      const format = (d: Date) => d.toISOString().split('T')[0];

      const d30 = format(new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000));
      const d15 = format(new Date(today.getTime() + 15 * 24 * 60 * 60 * 1000));
      const d7 = format(new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000));
      const todayStr = format(today);

      // Query products with active batch details close to expiry or expired
      // In a real database we query inventory movements or sales items with batch/expiry
      // Let's check inventory_movements or purchase items that have batch/expiry and positive stock
      const expiringItems = await db.query<any>(
        `SELECT DISTINCT p.id, p.code, p.name_ar, p.name_en, im.batch_no, im.expiry_date, p.current_stock
         FROM inventory_movements im
         INNER JOIN products p ON im.product_id = p.id
         WHERE im.company_id = ? AND im.expiry_date IS NOT NULL AND im.expiry_date != ''
           AND im.expiry_date <= ? AND p.current_stock > 0
         ORDER BY im.expiry_date ASC`,
        [user.companyId, d30]
      );

      // Distribute into expired, close (7 days, 15 days, 30 days)
      const alerts = expiringItems.map(item => {
        const expDate = item.expiry_date;
        let alertStatus = '30 Days';
        if (expDate < todayStr) {
          alertStatus = 'Expired';
        } else if (expDate <= d7) {
          alertStatus = '7 Days';
        } else if (expDate <= d15) {
          alertStatus = '15 Days';
        }

        return {
          ...item,
          status: alertStatus
        };
      });

      // Low Stock items
      const lowStock = await db.query<any>(
        `SELECT id, code, name_ar, name_en, current_stock, min_stock_level 
         FROM products 
         WHERE company_id = ? AND current_stock <= min_stock_level`,
        [user.companyId]
      );

      return NextResponse.json({
        alerts,
        lowStock
      });
    }

    // 2. Default List of Waste Transactions
    const warehouseId = searchParams.get('warehouseId');

    let sql = `
      SELECT wt.*, p.name_ar as product_name_ar, p.name_en as product_name_en, p.code as product_code, p.purchase_price,
             w.warehouse_name_ar, w.warehouse_name_en, w.warehouse_code
      FROM waste_transactions wt
      INNER JOIN products p ON wt.product_id = p.id
      LEFT JOIN warehouses w ON wt.warehouse_id = w.id
      WHERE wt.company_id = ?
    `;
    const params: any[] = [user.companyId];

    if (warehouseId) {
      sql += ` AND wt.warehouse_id = ?`;
      params.push(Number(warehouseId));
    }

    if (reason) {
      sql += ` AND wt.reason = ?`;
      params.push(reason);
    }

    if (startDate) {
      sql += ` AND wt.transaction_date >= ?`;
      params.push(`${startDate} 00:00:00`);
    }
    if (endDate) {
      sql += ` AND wt.transaction_date <= ?`;
      params.push(`${endDate} 23:59:59`);
    }

    if (search) {
      sql += ` AND (p.name_ar LIKE ? OR p.name_en LIKE ? OR p.code LIKE ? OR wt.notes LIKE ?)`;
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern);
    }

    sql += ` ORDER BY wt.transaction_date DESC, wt.id DESC`;

    const wasteTransactions = await db.query<any>(sql, params);

    return NextResponse.json({ wasteTransactions });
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
    console.error('API Error in waste/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST create waste transaction, adjust stock, create movement & JV
export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Products', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية تسجيل تالف ومفقودات' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { productId, warehouseId, batchNo, quantity, unit, reason, transactionDate, notes } = body;

    if (!productId || !quantity || quantity <= 0 || !reason || !transactionDate) {
      return NextResponse.json(
        { message: 'Product, positive Quantity, Reason, and Date are required. / تفاصيل التالف غير كاملة' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Resolve warehouse ID
    let resolvedWarehouseId: number | undefined = warehouseId ? Number(warehouseId) : undefined;
    if (!resolvedWarehouseId) {
      const defaultWh = await db.query<any>(
        `SELECT id FROM warehouses WHERE company_id = ? AND is_default = 1 AND is_active = 1`,
        [user.companyId]
      );
      if (defaultWh.length > 0) {
        resolvedWarehouseId = defaultWh[0].id;
      } else {
        const anyWh = await db.query<any>(
          `SELECT id FROM warehouses WHERE company_id = ? AND is_active = 1 LIMIT 1`,
          [user.companyId]
        );
        if (anyWh.length > 0) {
          resolvedWarehouseId = anyWh[0].id;
        } else {
          return NextResponse.json({ message: 'No active warehouse found. Please define a warehouse first. / لا يوجد مستودع نشط.' }, { status: 400 });
        }
      }
    }

    // Fetch Product Details
    const productRows = await db.query<any>(
      `SELECT * FROM products WHERE id = ? AND company_id = ?`,
      [Number(productId), user.companyId]
    );
    if (productRows.length === 0) {
      return NextResponse.json({ message: 'Product not found. / المنتج غير موجود' }, { status: 404 });
    }
    const product = productRows[0];

    // Calculate stock reduction quantity
    let qtyInBase = Number(quantity);
    if (unit && unit !== product.base_unit) {
      if (unit === product.purchase_unit) {
        qtyInBase = Number(quantity) * (product.conversion_factor || 1);
      }
    }

    await db.beginTransaction();
    try {
      // 1. Insert Waste Transaction
      const result = await db.execute(
        `INSERT INTO waste_transactions (
          company_id, product_id, warehouse_id, batch_no, quantity, unit, reason, transaction_date, notes, approved_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          user.companyId,
          Number(productId),
          resolvedWarehouseId || null,
          batchNo || null,
          Number(quantity),
          unit || product.base_unit,
          reason,
          transactionDate,
          notes || '',
          user.fullname
        ]
      );
      const wasteId = result.lastID;

      // 2. Reduce Stock and log movement via InventoryEngine
      const mvtId = await InventoryEngine.recordMovement({
        companyId: user.companyId,
        productId: product.id,
        warehouseId: resolvedWarehouseId,
        movementType: 'Waste',
        refNo: `WST-${wasteId}`,
        quantity: Number(quantity),
        unitUsed: unit || product.base_unit,
        costPrice: product.purchase_price,
        salesPrice: 0,
        notes: `${reason}: ${notes || ''}`,
        operator: user.username
      }, db);

      // Update the movement with batch and expiry date if provided
      if (batchNo || body.expiryDate) {
        await db.execute(
          `UPDATE inventory_movements 
           SET batch_no = ?, expiry_date = ? 
           WHERE id = ?`,
          [batchNo || null, body.expiryDate || null, mvtId]
        );
      }

      const stockRows = await db.query<any>(
        `SELECT current_stock FROM products WHERE id = ? AND company_id = ?`,
        [product.id, user.companyId]
      );
      const newStock = stockRows.length > 0 ? stockRows[0].current_stock : 0;

      // 4. Create Accounting Journal Entry (JV)
      const totalCost = qtyInBase * product.purchase_price;
      let journalId = null;

      if (totalCost > 0) {
        const lossAccount = await getSetting(db, 'Inventory Loss Expense Account', user.companyId) || '5110';
        const inventoryAccount = '1300'; // Default Inventory asset account code

        journalId = await AccountingEngine.postJournalEntry({
          companyId: user.companyId,
          entryDate: transactionDate,
          refType: 'Voucher',
          refNo: `WST-${wasteId}`,
          description: `تسجيل تالف/فاقد مخزون: ${product.name_ar} - الكمية: ${quantity} ${unit || product.base_unit} (السبب: ${reason}) / Record Inventory Waste: ${product.name_en} (Reason: ${reason})`,
          operator: user.username,
          lines: [
            { accountCode: lossAccount, debit: totalCost, credit: 0, notes: notes || '' },
            { accountCode: inventoryAccount, debit: 0, credit: totalCost, notes: notes || '' }
          ]
        }, db);
      }

      // 5. Create Audit Log
      await db.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details)
         VALUES (?, ?, ?, ?);`,
        [
          user.companyId,
          user.username,
          'Inventory Waste',
          `Logged inventory waste/damage. Product: ${product.name_en} (${product.code}), Quantity: ${quantity} ${unit}, Reason: ${reason}, Journal ID: ${journalId || 'N/A'}`
        ]
      );

      await db.commit();
      return NextResponse.json({
        message: 'Waste transaction posted successfully / تم تسجيل وإتلاف المخزون بنجاح',
        wasteId,
        journalId,
        newStock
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
    console.error('API Error in waste/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) { return withContext(req, (context) => PUT_handler(req, context)); }
async function PUT_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Products', 'edit');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية تعديل التالف' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { id, productId, batchNo, quantity, unit, reason, transactionDate, notes } = body;

    if (!id || !productId || !quantity || quantity <= 0 || !reason || !transactionDate) {
      return NextResponse.json(
        { message: 'Transaction ID, Product, positive Quantity, Reason, and Date are required. / تفاصيل التعديل غير كاملة' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Resolve new warehouse ID
    let resolvedNewWarehouseId: number | undefined = body.warehouseId ? Number(body.warehouseId) : undefined;
    if (!resolvedNewWarehouseId) {
      const defaultWh = await db.query<any>(
        `SELECT id FROM warehouses WHERE company_id = ? AND is_default = 1 AND is_active = 1`,
        [user.companyId]
      );
      if (defaultWh.length > 0) {
        resolvedNewWarehouseId = defaultWh[0].id;
      } else {
        const anyWh = await db.query<any>(
          `SELECT id FROM warehouses WHERE company_id = ? AND is_active = 1 LIMIT 1`,
          [user.companyId]
        );
        if (anyWh.length > 0) {
          resolvedNewWarehouseId = anyWh[0].id;
        } else {
          return NextResponse.json({ message: 'No active warehouse found. Please define a warehouse first. / لا يوجد مستودع نشط.' }, { status: 400 });
        }
      }
    }

    // Fetch the existing transaction
    const existingTransactions = await db.query<any>(
      `SELECT * FROM waste_transactions WHERE id = ? AND company_id = ?`,
      [Number(id), user.companyId]
    );
    if (existingTransactions.length === 0) {
      return NextResponse.json({ message: 'Waste transaction not found. / حركة التالف غير موجودة' }, { status: 404 });
    }
    const existingTx = existingTransactions[0];

    // Fetch original product details
    const origProductRows = await db.query<any>(
      `SELECT * FROM products WHERE id = ? AND company_id = ?`,
      [existingTx.product_id, user.companyId]
    );
    if (origProductRows.length === 0) {
      return NextResponse.json({ message: 'Original product not found. / المنتج الأصلي غير موجود' }, { status: 404 });
    }
    const origProduct = origProductRows[0];

    // Calculate original quantity in base unit
    let origQtyInBase = Number(existingTx.quantity);
    if (existingTx.unit && existingTx.unit !== origProduct.base_unit) {
      if (existingTx.unit === origProduct.purchase_unit) {
        origQtyInBase = Number(existingTx.quantity) * (origProduct.conversion_factor || 1);
      }
    }

    // Fetch new product details
    const newProductRows = await db.query<any>(
      `SELECT * FROM products WHERE id = ? AND company_id = ?`,
      [Number(productId), user.companyId]
    );
    if (newProductRows.length === 0) {
      return NextResponse.json({ message: 'New product not found. / المنتج الجديد غير موجود' }, { status: 404 });
    }
    const newProduct = newProductRows[0];

    // Calculate new quantity in base unit
    let newQtyInBase = Number(quantity);
    if (unit && unit !== newProduct.base_unit) {
      if (unit === newProduct.purchase_unit) {
        newQtyInBase = Number(quantity) * (newProduct.conversion_factor || 1);
      }
    }

    await db.beginTransaction();
    try {
      // Reverse original Journal Entry if it exists
      const jvs = await db.query<any>(
        `SELECT journal_id FROM journal_entries WHERE ref_no = ? AND ref_type = 'Voucher' AND company_id = ?`,
        [`WST-${existingTx.id}`, user.companyId]
      );
      if (jvs.length > 0) {
        await AccountingEngine.reverseJournalEntry(user.companyId, jvs[0].journal_id, db);
      }

      // Revert stock of the original product in the original warehouse
      await db.execute(
        `INSERT INTO product_warehouse_stock (company_id, product_id, warehouse_id, quantity_on_hand, average_cost, inventory_value)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (company_id, product_id, warehouse_id) DO UPDATE 
         SET quantity_on_hand = product_warehouse_stock.quantity_on_hand + ?,
             inventory_value = (product_warehouse_stock.quantity_on_hand + ?) * product_warehouse_stock.average_cost`,
        [user.companyId, origProduct.id, existingTx.warehouse_id, origQtyInBase, origProduct.purchase_price, origQtyInBase * origProduct.purchase_price, origQtyInBase, origQtyInBase]
      );

      // Revert stock of the original product globally
      await db.execute(
        `UPDATE products SET current_stock = current_stock + ? WHERE id = ? AND company_id = ?`,
        [origQtyInBase, origProduct.id, user.companyId]
      );

      // Update Waste Transaction
      await db.execute(
        `UPDATE waste_transactions 
         SET product_id = ?, warehouse_id = ?, batch_no = ?, quantity = ?, unit = ?, reason = ?, transaction_date = ?, notes = ?
         WHERE id = ? AND company_id = ?`,
         [
           Number(productId),
           resolvedNewWarehouseId,
           batchNo || null,
           Number(quantity),
           unit || newProduct.base_unit,
           reason,
           transactionDate,
           notes || '',
           Number(id),
           user.companyId
         ]
      );

      // Revert/delete the old movement
      await db.execute(
        `DELETE FROM inventory_movements WHERE ref_no = ? AND company_id = ?`,
        [`WST-${id}`, user.companyId]
      );

      // Record new movement using InventoryEngine (it will check negative stock and handle warehouse stock adjustments)
      const mvtId = await InventoryEngine.recordMovement({
        companyId: user.companyId,
        productId: newProduct.id,
        warehouseId: resolvedNewWarehouseId,
        movementType: 'Waste',
        refNo: `WST-${id}`,
        quantity: Number(quantity),
        unitUsed: unit || newProduct.base_unit,
        costPrice: newProduct.purchase_price,
        salesPrice: 0,
        notes: `${reason}: ${notes || ''}`,
        operator: user.username
      }, db);

      // Update the movement with batch and expiry date if provided
      if (batchNo || body.expiryDate) {
        await db.execute(
          `UPDATE inventory_movements 
           SET batch_no = ?, expiry_date = ? 
           WHERE id = ?`,
          [batchNo || null, body.expiryDate || null, mvtId]
        );
      }

      // Log edit action
      await db.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details)
         VALUES (?, ?, ?, ?);`,
        [
          user.companyId,
          user.username,
          'Inventory Waste Edit',
          `Edited waste log. ID: ${id}, Product: ${newProduct.name_en}, Qty: ${quantity} ${unit}, Reason: ${reason}`
        ]
      );

      // Post new balanced JV
      const totalCost = newQtyInBase * newProduct.purchase_price;
      let newJournalId = null;

      if (totalCost > 0) {
        const lossAccount = await getSetting(db, 'Inventory Loss Expense Account', user.companyId) || '5110';
        const inventoryAccount = '1300';

        newJournalId = await AccountingEngine.postJournalEntry({
          companyId: user.companyId,
          entryDate: transactionDate,
          refType: 'Voucher',
          refNo: `WST-${id}`,
          description: `تعديل تسجيل تالف/فاقد مخزون رقم ${id}: ${newProduct.name_ar} - الكمية: ${quantity} ${unit || newProduct.base_unit} (السبب: ${reason}) / Edit Waste: ${newProduct.name_en}`,
          operator: user.username,
          lines: [
            { accountCode: lossAccount, debit: totalCost, credit: 0, notes: notes || '' },
            { accountCode: inventoryAccount, debit: 0, credit: totalCost, notes: notes || '' }
          ]
        }, db);
      }

      await db.commit();

      return NextResponse.json({
        message: 'Waste transaction updated successfully / تم تعديل حركة التالف بنجاح',
        wasteId: id,
        journalId: newJournalId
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
    console.error('API Error in waste/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
