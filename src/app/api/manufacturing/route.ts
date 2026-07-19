import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { InventoryEngine } from '@/services/inventory-engine';
import { AccountingEngine } from '@/services/accounting-engine';

// GET formulas or operations
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Manufacturing', 'view');
    if (!isAuthorized) {
      return NextResponse.json({ message: 'Access Denied / لا تملك الصلاحية' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type') || 'formulas'; // 'formulas', 'operations', 'formula-details'
    const id = searchParams.get('id');

    const db = await getDb();

    if (type === 'formula-details' && id) {
      const formulaRows = await db.query<any>(
        `SELECT f.*, p.name_ar as finished_name_ar, p.name_en as finished_name_en, p.code as finished_code
         FROM bom_formulas f
         INNER JOIN products p ON f.finished_product_id = p.id
         WHERE f.id = ? AND f.company_id = ?`,
        [Number(id), user.companyId]
      );
      if (formulaRows.length === 0) {
        return NextResponse.json({ message: 'Formula not found / لم يتم العثور على المعادلة' }, { status: 404 });
      }

      const items = await db.query<any>(
        `SELECT bi.*, p.name_ar, p.name_en, p.code, p.current_stock, p.base_unit, p.purchase_price
         FROM bom_items bi
         INNER JOIN products p ON bi.raw_product_id = p.id
         WHERE bi.bom_formula_id = ?`,
        [Number(id)]
      );

      return NextResponse.json({ formula: formulaRows[0], items });
    }

    if (type === 'operations') {
      const operations = await db.query<any>(
        `SELECT o.*, f.name_ar as formula_name_ar, f.name_en as formula_name_en,
                p.name_ar as product_name_ar, p.name_en as product_name_en, p.code as product_code, p.base_unit
         FROM manufacturing_operations o
         INNER JOIN bom_formulas f ON o.bom_formula_id = f.id
         INNER JOIN products p ON o.finished_product_id = p.id
         WHERE o.company_id = ?
         ORDER BY o.operation_date DESC, o.created_at DESC`,
        [user.companyId]
      );
      return NextResponse.json({ operations });
    }

    // Default: list all formulas
    const formulas = await db.query<any>(
      `SELECT f.*, p.name_ar as finished_name_ar, p.name_en as finished_name_en, p.code as finished_code, p.base_unit
       FROM bom_formulas f
       INNER JOIN products p ON f.finished_product_id = p.id
       WHERE f.company_id = ?
       ORDER BY f.created_at DESC`,
      [user.companyId]
    );

    return NextResponse.json({ formulas });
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
    console.error('API Error in manufacturing/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST create formula or post operation
export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Manufacturing', 'add');
    if (!isAuthorized) {
      return NextResponse.json({ message: 'Access Denied / لا تملك الصلاحية' }, { status: 403 });
    }

    const body = await req.json();
    const db = await getDb();

    // 1. ACTION: Save/Create BOM Formula
    if (body.action === 'save-formula') {
      const { id, nameAr, nameEn, finishedProductId, productionQuantity, notes, items } = body;

      if (!nameAr || !nameEn || !finishedProductId || !productionQuantity || !items || items.length === 0) {
        return NextResponse.json({ message: 'All fields are required. / جميع الحقول مطلوبة للمسودة' }, { status: 400 });
      }

      await db.beginTransaction();
      try {
        let formulaId = id;
        if (id) {
          // Update
          await db.execute(
            `UPDATE bom_formulas SET name_ar = ?, name_en = ?, finished_product_id = ?, production_quantity = ?, notes = ?
             WHERE id = ? AND company_id = ?`,
            [nameAr, nameEn, Number(finishedProductId), Number(productionQuantity), notes || '', Number(id), user.companyId]
          );
          // Clear old items
          await db.execute(`DELETE FROM bom_items WHERE bom_formula_id = ?`, [Number(id)]);
        } else {
          // Create
          const result = await db.execute(
            `INSERT INTO bom_formulas (company_id, finished_product_id, production_quantity, name_ar, name_en, notes)
             VALUES (?, ?, ?, ?, ?, ?);`,
            [user.companyId, Number(finishedProductId), Number(productionQuantity), nameAr, nameEn, notes || '']
          );
          formulaId = result.lastID;
        }

        // Insert new items
        for (const item of items) {
          await db.execute(
            `INSERT INTO bom_items (bom_formula_id, raw_product_id, quantity)
             VALUES (?, ?, ?);`,
            [formulaId, Number(item.rawProductId), Number(item.quantity)]
          );
        }

        await db.commit();
        return NextResponse.json({ message: 'BOM Formula saved successfully / تم حفظ معادلة التصنيع بنجاح', formulaId });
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

    // 2. ACTION: Post Manufacturing Operation
    if (body.action === 'post-operation') {
      const { bomFormulaId, quantityProduced, operationDate, notes } = body;

      if (!bomFormulaId || !quantityProduced || quantityProduced <= 0 || !operationDate) {
        return NextResponse.json({ message: 'Formula ID, Date, and positive quantity are required. / المدخلات غير كاملة' }, { status: 400 });
      }

      // Fetch BOM
      const formulaRows = await db.query<any>(
        `SELECT * FROM bom_formulas WHERE id = ? AND company_id = ?`,
        [Number(bomFormulaId), user.companyId]
      );
      if (formulaRows.length === 0) {
        return NextResponse.json({ message: 'Formula not found. / معادلة غير موجودة' }, { status: 404 });
      }
      const formula = formulaRows[0];

      // Fetch recipe items
      const rawItems = await db.query<any>(
        `SELECT bi.*, p.name_ar, p.code, p.current_stock, p.base_unit, p.purchase_price
         FROM bom_items bi
         INNER JOIN products p ON bi.raw_product_id = p.id
         WHERE bi.bom_formula_id = ?`,
        [formula.id]
      );

      if (rawItems.length === 0) {
        return NextResponse.json({ message: 'BOM has no ingredients. / لا توجد مواد أولية في هذه المعادلة' }, { status: 400 });
      }

      // 1. Verify stock of all raw items
      const requiredItems = [];
      let totalCostILS = 0;

      for (const item of rawItems) {
        // neededQty = (item.quantity / formula.production_quantity) * quantityProduced
        const neededQty = (Number(item.quantity) / Number(formula.production_quantity)) * Number(quantityProduced);
        
        if (item.current_stock < neededQty) {
          return NextResponse.json(
            { message: `Insufficient stock for raw material ${item.name_ar || item.code}. Available: ${item.current_stock}, Needed: ${neededQty} / لا يوجد كمية كافية` },
            { status: 400 }
          );
        }

        const costILS = neededQty * (item.purchase_price || 0);
        totalCostILS += costILS;

        requiredItems.push({
          rawProductId: item.raw_product_id,
          rawCode: item.code,
          name: item.name_ar,
          neededQty,
          baseUnit: item.base_unit,
          purchasePrice: item.purchase_price || 0
        });
      }

      await db.beginTransaction();
      try {
        // 2. Insert into manufacturing_operations
        const opResult = await db.execute(
          `INSERT INTO manufacturing_operations (company_id, bom_formula_id, finished_product_id, quantity_produced, operation_date, notes, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?);`,
          [user.companyId, formula.id, formula.finished_product_id, Number(quantityProduced), operationDate, notes || '', user.username]
        );
        const operationId = opResult.lastID;

        // 3. Deduct raw materials stock
        for (const req of requiredItems) {
          await InventoryEngine.recordMovement({
            companyId: user.companyId,
            productId: req.rawProductId,
            movementType: 'Adjustment Out',
            refNo: `MFG-${operationId}`,
            quantity: req.neededQty,
            unitUsed: req.baseUnit,
            costPrice: req.purchasePrice,
            salesPrice: 0,
            notes: `Consumed in manufacturing operation MFG-${operationId} / استهلاك مواد أولية للتصنيع`,
            operator: user.username
          }, db);
        }

        // 4. Add finished product quantity to stock
        const finProd = await db.query<any>(
          `SELECT base_unit FROM products WHERE id = ? AND company_id = ?`,
          [formula.finished_product_id, user.companyId]
        );
        const finBaseUnit = finProd.length > 0 ? finProd[0].base_unit : 'حبة / Pcs';

        await InventoryEngine.recordMovement({
          companyId: user.companyId,
          productId: formula.finished_product_id,
          movementType: 'Adjustment In',
          refNo: `MFG-${operationId}`,
          quantity: Number(quantityProduced),
          unitUsed: finBaseUnit,
          costPrice: totalCostILS / Number(quantityProduced), // average unit cost based on ingredients
          salesPrice: 0,
          notes: `Produced in manufacturing operation MFG-${operationId} / إنتاج صنف تام الصنع`,
          operator: user.username
        }, db);

        // 5. Post Journal Entry (Finished Goods Inventory Debit vs. Raw Materials Credit)
        // Inventory account code is '1300'
        if (totalCostILS > 0) {
          await AccountingEngine.postJournalEntry({
            companyId: user.companyId,
            entryDate: operationDate,
            refType: 'Voucher',
            refNo: `MFG-${operationId}`,
            description: `قيد عملية التصنيع رقم MFG-${operationId} - إنتاج صنف تام الصنع`,
            operator: user.username,
            lines: [
              // Debit Finished Goods Inventory
              {
                accountCode: '1300',
                debit: totalCostILS,
                credit: 0,
                notes: `إنتاج صنف تام الصنع بموجب عملية تصنيع MFG-${operationId}`
              },
              // Credit Raw Materials Inventory
              {
                accountCode: '1300',
                debit: 0,
                credit: totalCostILS,
                notes: `استهلاك خامات ومواد أولية في عملية تصنيع MFG-${operationId}`
              }
            ]
          }, db);
        }

        await db.commit();
        return NextResponse.json({
          message: 'Manufacturing operation posted successfully / تم ترحيل عملية التصنيع وحفظ الحركات بنجاح',
          operationId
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
    console.error('API Error in manufacturing/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
