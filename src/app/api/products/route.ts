import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { InventoryEngine } from '@/services/inventory-engine';

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || '100');
    const offset = Number(searchParams.get('offset') || '0');

    const db = await getDb();
    let queryStr = `
      SELECT id, code, barcode, name_ar, name_en, category, brand, base_unit, purchase_unit, sales_unit, 
              conversion_factor, purchase_price, retail_price, wholesale_price, current_stock, min_stock_level, 
              track_batch, track_expiry, preferred_supplier, notes,
              purchase_carton_price, sale_carton_price, default_purchase_unit, default_sale_unit
       FROM products 
       WHERE company_id = ?
    `;
    const params: any[] = [user.companyId];

    if (search) {
      queryStr += ` AND (LOWER(code) LIKE LOWER(?) OR LOWER(barcode) LIKE LOWER(?) OR LOWER(name_ar) LIKE LOWER(?) OR LOWER(name_en) LIKE LOWER(?))`;
      const searchLike = `%${search}%`;
      params.push(searchLike, searchLike, searchLike, searchLike);
    }

    queryStr += ` ORDER BY code ASC LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    const rows = await db.query<any>(queryStr, params);

    // Get total count for pagination state
    let countSql = `SELECT COUNT(*) as total FROM products WHERE company_id = ?`;
    const countParams: any[] = [user.companyId];
    if (search) {
      countSql += ` AND (LOWER(code) LIKE LOWER(?) OR LOWER(barcode) LIKE LOWER(?) OR LOWER(name_ar) LIKE LOWER(?) OR LOWER(name_en) LIKE LOWER(?))`;
      countParams.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }
    const countRows = await db.query<any>(countSql, countParams);
    const totalCount = Number(countRows[0]?.total || 0);

    return NextResponse.json({ products: rows, totalCount });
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
    console.error('API Error in products/route.ts:', err);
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

    const isAuthorized = await hasApiPermission(user, 'Products', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية إضافة أصناف' },
        { status: 403 }
      );
    }

    const {
      code,
      barcode,
      nameAr,
      nameEn,
      category,
      brand,
      baseUnit,
      purchaseUnit,
      salesUnit,
      conversionFactor,
      purchasePrice,
      retailPrice,
      wholesalePrice,
      openingStock,
      minStockLevel,
      trackBatch,
      trackExpiry,
      preferredSupplier,
      notes,
      purchaseCartonPrice,
      saleCartonPrice,
      defaultPurchaseUnit,
      defaultSaleUnit,
    } = await req.json();

    if (!code || !nameAr || !nameEn || !baseUnit || !purchaseUnit || !salesUnit) {
      return NextResponse.json(
        { message: 'Required fields are missing. / يرجى إدخال الحقول المطلوبة للمنتج' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check duplicate code
    const duplicate = await db.query<any>(
      `SELECT code FROM products WHERE code = ? AND company_id = ?`,
      [code, user.companyId]
    );

    if (duplicate.length > 0) {
      return NextResponse.json(
        { message: 'Product code already exists. / رمز المنتج مكرر ومستخدم بالفعل' },
        { status: 409 }
      );
    }

    await db.beginTransaction();
    try {
    // Insert Product
    const result = await db.execute(
      `INSERT INTO products (
        company_id, code, barcode, name_ar, name_en, category, brand, base_unit, purchase_unit, sales_unit, 
        conversion_factor, purchase_price, retail_price, wholesale_price, current_stock, min_stock_level, 
        track_batch, track_expiry, preferred_supplier, notes,
        purchase_carton_price, sale_carton_price, default_purchase_unit, default_sale_unit
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        user.companyId,
        code,
        barcode || '',
        nameAr,
        nameEn,
        category || '',
        brand || '',
        baseUnit,
        purchaseUnit,
        salesUnit,
        conversionFactor || 1.0,
        purchasePrice || 0,
        retailPrice || 0,
        wholesalePrice || 0,
        0, // Stock updated via movement if openingStock > 0
        minStockLevel || 0,
        trackBatch ? 1 : 0,
        trackExpiry ? 1 : 0,
        preferredSupplier || '',
        notes || '',
        purchaseCartonPrice || 0,
        saleCartonPrice || 0,
        defaultPurchaseUnit || 'piece',
        defaultSaleUnit || 'piece',
      ]
    );

    const productId = result.lastID as number;

    // Seed initial stock movement if openingStock > 0
    if (openingStock && Number(openingStock) > 0) {
      await InventoryEngine.recordMovement({
        companyId: user.companyId,
        productId,
        movementType: 'Opening Stock',
        refNo: 'INIT',
        quantity: Number(openingStock),
        unitUsed: baseUnit,
        costPrice: purchasePrice || 0,
        salesPrice: wholesalePrice || 0,
        notes: 'Initial Opening Stock / رصيد بضاعة أول المدة',
        operator: user.username,
      }, db);
    }

    await db.commit();

    return NextResponse.json({
      message: 'Product created successfully / تم إنشاء المنتج بنجاح',
      product: { id: productId, code, nameAr },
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
    console.error('API Error in products/route.ts:', err);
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
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية تعديل أصناف' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const {
      id,
      code,
      barcode,
      nameAr,
      nameEn,
      category,
      brand,
      baseUnit,
      purchaseUnit,
      salesUnit,
      conversionFactor,
      purchasePrice,
      retailPrice,
      wholesalePrice,
      currentStock,
      minStockLevel,
      trackBatch,
      trackExpiry,
      preferredSupplier,
      notes,
      purchaseCartonPrice,
      saleCartonPrice,
      defaultPurchaseUnit,
      defaultSaleUnit,
    } = body;

    if (!id || !code || !nameAr || !nameEn) {
      return NextResponse.json(
        { message: 'Required fields are missing. / يرجى إدخال الحقول المطلوبة للمنتج' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check duplicate code (excluding current product)
    const duplicate = await db.query<any>(
      `SELECT code FROM products WHERE code = ? AND company_id = ? AND id != ?`,
      [code, user.companyId, id]
    );

    if (duplicate.length > 0) {
      return NextResponse.json(
        { message: 'Product code already exists. / رمز المنتج مكرر ومستخدم بالفعل' },
        { status: 409 }
      );
    }

    // Update Product
    await db.execute(
      `UPDATE products SET 
        code = ?, 
        barcode = ?, 
        name_ar = ?, 
        name_en = ?, 
        category = ?, 
        brand = ?, 
        base_unit = ?, 
        purchase_unit = ?, 
        sales_unit = ?, 
        conversion_factor = ?, 
        purchase_price = ?, 
        retail_price = ?, 
        wholesale_price = ?, 
        current_stock = ?, 
        min_stock_level = ?, 
        track_batch = ?, 
        track_expiry = ?, 
        preferred_supplier = ?, 
        notes = ?,
        purchase_carton_price = ?,
        sale_carton_price = ?,
        default_purchase_unit = ?,
        default_sale_unit = ?
      WHERE id = ? AND company_id = ?;`,
      [
        code,
        barcode || '',
        nameAr,
        nameEn,
        category || '',
        brand || '',
        baseUnit || 'حبة / Pcs',
        purchaseUnit || baseUnit || 'حبة / Pcs',
        salesUnit || baseUnit || 'حبة / Pcs',
        Number(conversionFactor || 1.0),
        purchasePrice || 0,
        retailPrice || 0,
        wholesalePrice || 0,
        currentStock || 0,
        minStockLevel || 0,
        trackBatch ? 1 : 0,
        trackExpiry ? 1 : 0,
        preferredSupplier || '',
        notes || '',
        purchaseCartonPrice || 0,
        saleCartonPrice || 0,
        defaultPurchaseUnit || 'piece',
        defaultSaleUnit || 'piece',
        id,
        user.companyId
      ]
    );

    return NextResponse.json({
      message: 'Product updated successfully / تم تعديل المنتج بنجاح',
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
    console.error('API Error in products/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) { return withContext(req, (context) => DELETE_handler(req, context)); }
async function DELETE_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Products', 'delete');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية حذف أصناف' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { message: 'Product ID is required. / يرجى تحديد رمز الصنف المطلوب حذفه' },
        { status: 400 }
      );
    }

    const db = await getDb();

    await db.beginTransaction();
    try {
      // 1. Delete stock movements associated with product
      await db.execute(`DELETE FROM inventory_movements WHERE product_id = ? AND company_id = ?`, [id, user.companyId]);
      
      // 2. Delete product
      const result = await db.execute(`DELETE FROM products WHERE id = ? AND company_id = ?`, [id, user.companyId]);

      if (result.rowsAffected === 0) {
        await db.rollback();
        return NextResponse.json(
          { message: 'Product not found or not belonging to company. / لم يتم العثور على الصنف' },
          { status: 404 }
        );
      }

      await db.commit();
      return NextResponse.json({
        message: 'Product deleted successfully / تم حذف المنتج بنجاح',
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
    console.error('API Error in products/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

