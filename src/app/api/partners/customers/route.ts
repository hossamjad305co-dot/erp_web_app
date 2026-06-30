import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission } from '@/services/api-guard';
import { getDb } from '@/services/db';

export async function GET(req: NextRequest) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const db = await getDb();
    const rows = await db.query<any>(
      `SELECT 
        c.id, c.code, c.name, c.phone, c.address, c.tax_number, c.sales_rep, c.credit_limit, c.payment_terms, c.opening_balance, c.notes,
        (
          COALESCE(c.opening_balance, 0) +
          COALESCE((SELECT SUM(grand_total) FROM sales_invoices WHERE customer_id = c.id AND deleted_at IS NULL), 0) -
          COALESCE((SELECT SUM(amount) FROM cashbox_transactions WHERE party_type = 'Customer' AND party_id = c.id AND transaction_type = 'Receipt' AND deleted_at IS NULL), 0) +
          COALESCE((SELECT SUM(amount) FROM cashbox_transactions WHERE party_type = 'Customer' AND party_id = c.id AND transaction_type = 'Payment' AND deleted_at IS NULL), 0)
        ) AS current_balance
      FROM customers c
      WHERE c.company_id = ? AND c.deleted_at IS NULL
      ORDER BY c.code ASC`,
      [user.companyId]
    );

    return NextResponse.json({ customers: rows });
  } catch (err) {
    console.error('API Error in partners/customers/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    // Reuse Accountant permission validation for client directory adding
    const isAuthorized = await hasApiPermission(user, 'Customers', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية إضافة عملاء' },
        { status: 403 }
      );
    }

    const {
      code,
      name,
      phone,
      address,
      taxNumber,
      salesRep,
      creditLimit,
      paymentTerms,
      openingBalance,
      notes,
    } = await req.json();

    if (!code || !name) {
      return NextResponse.json(
        { message: 'Customer Code and Name are required. / رمز واسم العميل حقول مطلوبة' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check duplicate code
    const duplicate = await db.query<any>(
      `SELECT code FROM customers WHERE code = ? AND company_id = ?`,
      [code, user.companyId]
    );

    if (duplicate.length > 0) {
      return NextResponse.json(
        { message: 'Customer code already exists. / رمز العميل مكرر ومستخدم بالفعل' },
        { status: 409 }
      );
    }

    // Insert Customer
    await db.execute(
      `INSERT INTO customers (
        company_id, code, name, phone, address, tax_number, sales_rep, credit_limit, payment_terms, opening_balance, current_balance, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        user.companyId,
        code,
        name,
        phone || '',
        address || '',
        taxNumber || '',
        salesRep || 'Unassigned',
        creditLimit || 0,
        paymentTerms || 'COD',
        openingBalance || 0,
        openingBalance || 0, // Current balance initially equals opening balance
        notes || '',
      ]
    );

    return NextResponse.json({
      message: 'Customer created successfully / تم إضافة العميل بنجاح',
      customer: { code, name },
    });
  } catch (err) {
    console.error('API Error in partners/customers/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Customers', 'edit');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية تعديل عملاء' },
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
      salesRep,
      creditLimit,
      paymentTerms,
      openingBalance,
      currentBalance,
      notes,
    } = await req.json();

    if (!id || !code || !name) {
      return NextResponse.json(
        { message: 'Customer ID, Code and Name are required. / حقول المعرف والرمز والاسم مطلوبة' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check duplicate code (excluding current customer)
    const duplicate = await db.query<any>(
      `SELECT code FROM customers WHERE code = ? AND company_id = ? AND id != ?`,
      [code, user.companyId, id]
    );

    if (duplicate.length > 0) {
      return NextResponse.json(
        { message: 'Customer code already exists. / رمز العميل مكرر ومستخدم بالفعل' },
        { status: 409 }
      );
    }

    await db.execute(
      `UPDATE customers SET 
        code = ?, 
        name = ?, 
        phone = ?, 
        address = ?, 
        tax_number = ?, 
        sales_rep = ?, 
        credit_limit = ?, 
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
        salesRep || 'Unassigned',
        creditLimit || 0,
        paymentTerms || 'COD',
        openingBalance || 0,
        currentBalance !== undefined ? currentBalance : (openingBalance || 0),
        notes || '',
        id,
        user.companyId
      ]
    );

    return NextResponse.json({
      message: 'Customer updated successfully / تم تعديل العميل بنجاح',
    });
  } catch (err) {
    console.error('API Error in partners/customers/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Customers', 'delete');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية حذف عملاء' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { message: 'Customer ID is required. / يرجى تحديد العميل المطلوب حذفه' },
        { status: 400 }
      );
    }

    const db = await getDb();
    
    // Check if customer is used in any transactions (like sales_invoices)
    const invoices = await db.query<any>(
      `SELECT invoice_no FROM sales_invoices WHERE customer_id = ? AND company_id = ? LIMIT 1`,
      [id, user.companyId]
    );
    if (invoices.length > 0) {
      return NextResponse.json(
        { message: 'Cannot delete customer. Transactions exist. / لا يمكن حذف العميل لوجود فواتير مسجلة عليه' },
        { status: 409 }
      );
    }

    const result = await db.execute(
      `DELETE FROM customers WHERE id = ? AND company_id = ?;`,
      [id, user.companyId]
    );

    if (result.rowsAffected === 0) {
      return NextResponse.json(
        { message: 'Customer not found. / لم يتم العثور على العميل' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: 'Customer deleted successfully / تم حذف العميل بنجاح',
    });
  } catch (err) {
    console.error('API Error in partners/customers/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

