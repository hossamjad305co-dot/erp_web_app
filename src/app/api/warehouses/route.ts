import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';

// GET all warehouses for the current company
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const activeOnly = searchParams.get('activeOnly') === 'true';

    const db = await getDb();
    
    let sql = `SELECT * FROM warehouses WHERE company_id = ?`;
    const params: any[] = [user.companyId];

    if (activeOnly) {
      sql += ` AND is_active = 1`;
    }

    sql += ` ORDER BY is_default DESC, warehouse_code ASC`;

    const warehouses = await db.query<any>(sql, params);
    return NextResponse.json({ warehouses });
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
    console.error('API Error in warehouses GET:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred / حدث خطأ داخلي في الخادم.' },
      { status: 500 }
    );
  }
}

// POST create a new warehouse
export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Settings', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية إضافة مستودعات.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { code, name_ar, name_en, location, managerName, phone, isDefault } = body;

    if (!code || !name_ar || !name_en) {
      return NextResponse.json(
        { message: 'Warehouse Code, Arabic Name, and English Name are required. / رمز المستودع والاسم مطلوب.' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check for duplicate warehouse code
    const dupRows = await db.query<any>(
      `SELECT id FROM warehouses WHERE company_id = ? AND LOWER(warehouse_code) = LOWER(?)`,
      [user.companyId, code.trim()]
    );
    if (dupRows.length > 0) {
      return NextResponse.json(
        { message: `Warehouse code '${code}' already exists. / رمز المستودع مستخدم مسبقاً.` },
        { status: 400 }
      );
    }

    await db.beginTransaction();
    try {
      const isDefaultVal = isDefault ? 1 : 0;

      // If this is set as default, clear other defaults first
      if (isDefaultVal === 1) {
        await db.execute(
          `UPDATE warehouses SET is_default = 0 WHERE company_id = ?`,
          [user.companyId]
        );
      }

      const result = await db.execute(
        `INSERT INTO warehouses (company_id, warehouse_code, warehouse_name_ar, warehouse_name_en, location, manager_name, phone, is_default, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          user.companyId,
          code.trim().toUpperCase(),
          name_ar.trim(),
          name_en.trim(),
          location || null,
          managerName || null,
          phone || null,
          isDefaultVal
        ]
      );

      const warehouseId = result.lastID;

      // Automatically initialize stock records for existing products with 0 stock
      await db.execute(
        `INSERT INTO product_warehouse_stock (company_id, product_id, warehouse_id, quantity_on_hand, average_cost, inventory_value)
         SELECT company_id, id, ?, 0.0, purchase_price, 0.0 FROM products
         WHERE company_id = ? AND deleted_at IS NULL
         ON CONFLICT DO NOTHING`,
        [warehouseId, user.companyId]
      );

      // Create Audit Log
      await db.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details)
         VALUES (?, ?, ?, ?)`,
        [
          user.companyId,
          user.username,
          'Create Warehouse',
          `Created warehouse ${code.trim().toUpperCase()} (${name_en.trim()})`
        ]
      );

      await db.commit();
      return NextResponse.json({ message: 'Warehouse created successfully / تم إنشاء المستودع بنجاح.', warehouseId });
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
    console.error('API Error in warehouses POST:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred / حدث خطأ داخلي في الخادم.' },
      { status: 500 }
    );
  }
}

// PUT update warehouse details
export async function PUT(req: NextRequest) { return withContext(req, (context) => PUT_handler(req, context)); }
async function PUT_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Settings', 'edit');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية تعديل المستودعات.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { id, code, name_ar, name_en, location, managerName, phone, isDefault, isActive } = body;

    if (!id || !code || !name_ar || !name_en) {
      return NextResponse.json(
        { message: 'Warehouse ID, Code, Arabic Name, and English Name are required. / البيانات المطلوبة غير كاملة.' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check if warehouse exists
    const whRows = await db.query<any>(
      `SELECT * FROM warehouses WHERE id = ? AND company_id = ?`,
      [Number(id), user.companyId]
    );
    if (whRows.length === 0) {
      return NextResponse.json({ message: 'Warehouse not found. / المستودع غير موجود.' }, { status: 404 });
    }
    const currentWh = whRows[0];

    // Check for duplicate code (excluding current warehouse)
    const dupRows = await db.query<any>(
      `SELECT id FROM warehouses WHERE company_id = ? AND LOWER(warehouse_code) = LOWER(?) AND id != ?`,
      [user.companyId, code.trim(), Number(id)]
    );
    if (dupRows.length > 0) {
      return NextResponse.json(
        { message: `Warehouse code '${code}' is already used by another warehouse. / رمز المستودع مستخدم.` },
        { status: 400 }
      );
    }

    // Safety checks for deactivating or default settings
    const isDefaultVal = isDefault ? 1 : 0;
    const isActiveVal = isActive !== undefined ? (isActive ? 1 : 0) : currentWh.is_active;

    // 1. A default warehouse must be active
    if (isDefaultVal === 1 && isActiveVal === 0) {
      return NextResponse.json(
        { message: 'A default warehouse cannot be deactivated. / لا يمكن إلغاء تفعيل المستودع الافتراضي.' },
        { status: 400 }
      );
    }

    // 2. Cannot deactivate the default warehouse
    if (currentWh.is_default === 1 && isActiveVal === 0 && isDefaultVal === 0) {
      return NextResponse.json(
        { message: 'Cannot deactivate the default warehouse. Please set another warehouse as default first. / لا يمكن إلغاء تفعيل المستودع الافتراضي.' },
        { status: 400 }
      );
    }

    await db.beginTransaction();
    try {
      if (isDefaultVal === 1) {
        // Set all others to 0
        await db.execute(
          `UPDATE warehouses SET is_default = 0 WHERE company_id = ?`,
          [user.companyId]
        );
      }

      await db.execute(
        `UPDATE warehouses 
         SET warehouse_code = ?, warehouse_name_ar = ?, warehouse_name_en = ?, location = ?, manager_name = ?, phone = ?, is_default = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND company_id = ?`,
        [
          code.trim().toUpperCase(),
          name_ar.trim(),
          name_en.trim(),
          location || null,
          managerName || null,
          phone || null,
          isDefaultVal,
          isActiveVal,
          Number(id),
          user.companyId
        ]
      );

      // Create Audit Log
      await db.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details)
         VALUES (?, ?, ?, ?)`,
        [
          user.companyId,
          user.username,
          'Update Warehouse',
          `Updated warehouse ${code.trim().toUpperCase()} (${name_en.trim()})`
        ]
      );

      await db.commit();
      return NextResponse.json({ message: 'Warehouse updated successfully / تم تعديل المستودع بنجاح.' });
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
    console.error('API Error in warehouses PUT:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred / حدث خطأ داخلي في الخادم.' },
      { status: 500 }
    );
  }
}

// DELETE endpoint: MUST ONLY SOFT-DELETE/DEACTIVATE
export async function DELETE(req: NextRequest) { return withContext(req, (context) => DELETE_handler(req, context)); }
async function DELETE_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Settings', 'delete');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية حذف المستودعات.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ message: 'Warehouse ID is required / معرف المستودع مطلوب.' }, { status: 400 });
    }

    const db = await getDb();

    // Check if warehouse exists and if it is the default warehouse
    const whRows = await db.query<any>(
      `SELECT * FROM warehouses WHERE id = ? AND company_id = ?`,
      [Number(id), user.companyId]
    );
    if (whRows.length === 0) {
      return NextResponse.json({ message: 'Warehouse not found. / المستودع غير موجود.' }, { status: 404 });
    }
    
    const warehouse = whRows[0];
    if (warehouse.is_default === 1) {
      return NextResponse.json(
        { message: 'Cannot deactivate or delete the default warehouse. / لا يمكن حذف المستودع الافتراضي.' },
        { status: 400 }
      );
    }

    // Soft delete: Deactivate the warehouse
    await db.execute(
      `UPDATE warehouses SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND company_id = ?`,
      [Number(id), user.companyId]
    );

    // Create Audit Log
    await db.execute(
      `INSERT INTO audit_logs (company_id, operator, action_type, details)
       VALUES (?, ?, ?, ?)`,
      [
        user.companyId,
        user.username,
        'Deactivate Warehouse',
        `Deactivated/soft-deleted warehouse ${warehouse.warehouse_code} (${warehouse.warehouse_name_en})`
      ]
    );

    return NextResponse.json({ message: 'Warehouse deactivated successfully / تم تعطيل المستودع بنجاح.' });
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
    console.error('API Error in warehouses DELETE:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred / حدث خطأ داخلي في الخادم.' },
      { status: 500 }
    );
  }
}
