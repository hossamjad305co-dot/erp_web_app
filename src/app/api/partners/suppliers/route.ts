import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';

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
    
    let baseSql = `
      WITH invoice_totals AS (
        SELECT supplier_id, SUM(grand_total) as total_purchases
        FROM purchase_invoices
        WHERE company_id = ? AND deleted_at IS NULL
        GROUP BY supplier_id
      ),
      payment_totals AS (
        SELECT party_id as supplier_id, SUM(amount) as total_payments
        FROM cashbox_transactions
        WHERE party_type = 'Supplier' AND transaction_type = 'Payment' AND deleted_at IS NULL
        GROUP BY party_id
      ),
      receipt_totals AS (
        SELECT party_id as supplier_id, SUM(amount) as total_receipts
        FROM cashbox_transactions
        WHERE party_type = 'Supplier' AND transaction_type = 'Receipt' AND deleted_at IS NULL
        GROUP BY party_id
      )
      SELECT 
        s.id, s.code, s.name, s.phone, s.address, s.tax_number, s.payment_terms, s.opening_balance, s.notes,
        (
          COALESCE(s.opening_balance, 0) +
          COALESCE(i.total_purchases, 0) -
          COALESCE(p.total_payments, 0) +
          COALESCE(r.total_receipts, 0)
        ) AS current_balance
      FROM suppliers s
      LEFT JOIN invoice_totals i ON s.id = i.supplier_id
      LEFT JOIN payment_totals p ON s.id = p.supplier_id
      LEFT JOIN receipt_totals r ON s.id = r.supplier_id
      WHERE s.company_id = ? AND s.deleted_at IS NULL
    `;
    const params: any[] = [user.companyId, user.companyId];

    if (search) {
      baseSql += ` AND (LOWER(s.code) LIKE LOWER(?) OR LOWER(s.name) LIKE LOWER(?))`;
      const searchLike = `%${search}%`;
      params.push(searchLike, searchLike);
    }

    baseSql += ` ORDER BY s.code ASC LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    const rows = await db.query<any>(baseSql, params);

    // Get total count for frontend pagination state
    let countSql = `SELECT COUNT(*) as total FROM suppliers WHERE company_id = ? AND deleted_at IS NULL`;
    const countParams: any[] = [user.companyId];
    if (search) {
      countSql += ` AND (LOWER(code) LIKE LOWER(?) OR LOWER(name) LIKE LOWER(?))`;
      countParams.push(`%${search}%`, `%${search}%`);
    }
    const countRows = await db.query<any>(countSql, countParams);
    const totalCount = Number(countRows[0]?.total || 0);

    return NextResponse.json({ suppliers: rows, totalCount });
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
    console.error('API Error in partners/suppliers/route.ts:', err);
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

    const isAuthorized = await hasApiPermission(user, 'Suppliers', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية إضافة موردين' },
        { status: 403 }
      );
    }

    const {
      code,
      name,
      phone,
      address,
      taxNumber,
      paymentTerms,
      openingBalance,
      notes,
    } = await req.json();

    if (!code || !name) {
      return NextResponse.json(
        { message: 'Supplier Code and Name are required. / رمز واسم المورد حقول مطلوبة' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check duplicate code
    const duplicate = await db.query<any>(
      `SELECT code FROM suppliers WHERE code = ? AND company_id = ?`,
      [code, user.companyId]
    );

    if (duplicate.length > 0) {
      return NextResponse.json(
        { message: 'Supplier code already exists. / رمز المورد مكرر ومستخدم بالفعل' },
        { status: 409 }
      );
    }

    // Insert Supplier
    await db.execute(
      `INSERT INTO suppliers (
        company_id, code, name, phone, address, tax_number, payment_terms, opening_balance, current_balance, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        user.companyId,
        code,
        name,
        phone || '',
        address || '',
        taxNumber || '',
        paymentTerms || 'Net 30',
        openingBalance || 0,
        openingBalance || 0, // Current balance initially equals opening balance
        notes || '',
      ]
    );

    return NextResponse.json({
      message: 'Supplier created successfully / تم إضافة المورد بنجاح',
      supplier: { code, name },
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
    console.error('API Error in partners/suppliers/route.ts:', err);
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

    const isAuthorized = await hasApiPermission(user, 'Suppliers', 'edit');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية تعديل موردين' },
        { status: 403 }
      );
    }

    const {
      id,
      code,
      name,
      phone,
      address,
      taxNumber,
      paymentTerms,
      openingBalance,
      currentBalance,
      notes,
    } = await req.json();

    if (!id || !code || !name) {
      return NextResponse.json(
        { message: 'Supplier ID, Code and Name are required. / حقول المعرف والرمز والاسم مطلوبة' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check duplicate code (excluding current supplier)
    const duplicate = await db.query<any>(
      `SELECT code FROM suppliers WHERE code = ? AND company_id = ? AND id != ?`,
      [code, user.companyId, id]
    );

    if (duplicate.length > 0) {
      return NextResponse.json(
        { message: 'Supplier code already exists. / رمز المورد مكرر ومستخدم بالفعل' },
        { status: 409 }
      );
    }

    await db.execute(
      `UPDATE suppliers SET 
        code = ?, 
        name = ?, 
        phone = ?, 
        address = ?, 
        tax_number = ?, 
        payment_terms = ?, 
        opening_balance = ?, 
        current_balance = ?, 
        notes = ?
      WHERE id = ? AND company_id = ?;`,
      [
        code,
        name,
        phone || '',
        address || '',
        taxNumber || '',
        paymentTerms || 'Net 30',
        openingBalance || 0,
        currentBalance !== undefined ? currentBalance : (openingBalance || 0),
        notes || '',
        id,
        user.companyId
      ]
    );

    return NextResponse.json({
      message: 'Supplier updated successfully / تم تعديل المورد بنجاح',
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
    console.error('API Error in partners/suppliers/route.ts:', err);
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

    const isAuthorized = await hasApiPermission(user, 'Suppliers', 'delete');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية حذف موردين' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { message: 'Supplier ID is required. / يرجى تحديد المورد المطلوب حذفه' },
        { status: 400 }
      );
    }

    const db = await getDb();
    
    // Check if supplier is used in any transactions (like purchase_invoices)
    const invoices = await db.query<any>(
      `SELECT invoice_no FROM purchase_invoices WHERE supplier_id = ? AND company_id = ? LIMIT 1`,
      [id, user.companyId]
    );
    if (invoices.length > 0) {
      return NextResponse.json(
        { message: 'Cannot delete supplier. Transactions exist. / لا يمكن حذف المورد لوجود فواتير شراء مسجلة عليه' },
        { status: 409 }
      );
    }

    const result = await db.execute(
      `DELETE FROM suppliers WHERE id = ? AND company_id = ?;`,
      [id, user.companyId]
    );

    if (result.rowsAffected === 0) {
      return NextResponse.json(
        { message: 'Supplier not found. / لم يتم العثور على المورد' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: 'Supplier deleted successfully / تم حذف المورد بنجاح',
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
    console.error('API Error in partners/suppliers/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

