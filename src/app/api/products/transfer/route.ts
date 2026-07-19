import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { InventoryEngine } from '@/services/inventory-engine';

export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const { productId, fromWarehouseId, toWarehouseId, quantity, notes } = await req.json();

    if (!productId || !fromWarehouseId || !toWarehouseId || !quantity || quantity <= 0) {
      return NextResponse.json({ message: 'Missing required transfer fields / بيانات التحويل غير مكتملة' }, { status: 400 });
    }

    if (Number(fromWarehouseId) === Number(toWarehouseId)) {
      return NextResponse.json({ message: 'Source and destination warehouses cannot be the same / لا يمكن التحويل لنفس المستودع' }, { status: 400 });
    }

    const db = await getDb();
    
    // Fetch product to resolve base unit
    const productRows = await db.query<any>(
      `SELECT base_unit, name_ar, name_en FROM products WHERE id = ? AND company_id = ?`,
      [Number(productId), user.companyId]
    );
    if (productRows.length === 0) {
      return NextResponse.json({ message: 'Product not found / الصنف غير موجود' }, { status: 404 });
    }
    const product = productRows[0];

    await db.beginTransaction();
    try {
      const refNo = 'TRF-' + Math.floor(100000 + Math.random() * 900000);
      const notesWithRef = notes ? `${notes} (Transfer)` : `Stock transfer ref ${refNo}`;

      // 1. Adjustment Out from source warehouse
      await InventoryEngine.recordMovement({
        companyId: user.companyId,
        productId: Number(productId),
        warehouseId: Number(fromWarehouseId),
        movementType: 'Adjustment Out',
        refNo,
        quantity: Number(quantity),
        unitUsed: product.base_unit,
        notes: `Transfer Out: ${notesWithRef}`,
        operator: user.username
      }, db);

      // 2. Adjustment In to destination warehouse
      await InventoryEngine.recordMovement({
        companyId: user.companyId,
        productId: Number(productId),
        warehouseId: Number(toWarehouseId),
        movementType: 'Adjustment In',
        refNo,
        quantity: Number(quantity),
        unitUsed: product.base_unit,
        notes: `Transfer In: ${notesWithRef}`,
        operator: user.username
      }, db);

      await db.commit();
      
      return NextResponse.json({ 
        message: 'Stock transfer posted successfully / تم ترحيل مناقلة المخزون بنجاح',
        refNo 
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
      return NextResponse.json({ message: (err as any).message || 'Transfer failed' }, { status: 400 });
    }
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
    console.error('API Error in products/transfer:', err);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}
