import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { AccountingEngine } from '@/services/accounting-engine';

// Helper to get settings
async function getSetting(db: any, name: string, companyId: number): Promise<string> {
  const rows = await db.query('SELECT value FROM settings WHERE name = ? AND company_id = ?', [name, companyId]);
  return rows.length > 0 ? rows[0].value : '';
}

// GET employees list, profile details, or advances
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Employees', 'view');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية استعراض الموظفين' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const type = searchParams.get('type'); // 'advances'
    const search = searchParams.get('search');

    const db = await getDb();

    if (id) {
      // Fetch details of a single employee
      const employeeRows = await db.query<any>(
        `SELECT * FROM employees WHERE id = ? AND company_id = ?`,
        [Number(id), user.companyId]
      );

      if (employeeRows.length === 0) {
        return NextResponse.json(
          { message: 'Employee not found. / لم يتم العثور على الموظف' },
          { status: 404 }
        );
      }

      // Fetch advances history
      const advances = await db.query<any>(
        `SELECT * FROM employee_advances WHERE employee_id = ? AND company_id = ? ORDER BY advance_date DESC`,
        [Number(id), user.companyId]
      );

      // Calculate advance balance (total - settled)
      const balanceRows = await db.query<any>(
        `SELECT SUM(amount - settled_amount) as balance FROM employee_advances 
         WHERE employee_id = ? AND company_id = ? AND status != 'Settled'`,
        [Number(id), user.companyId]
      );
      const balanceRow = balanceRows[0];

      return NextResponse.json({
        employee: employeeRows[0],
        advances,
        advanceBalance: balanceRow?.balance || 0
      });
    }

    if (type === 'advances') {
      // List all employee advances
      const advances = await db.query<any>(
        `SELECT ea.*, e.name_ar, e.name_en, e.code as employee_code 
         FROM employee_advances ea
         INNER JOIN employees e ON ea.employee_id = e.id
         WHERE ea.company_id = ? 
         ORDER BY ea.advance_date DESC`,
        [user.companyId]
      );
      return NextResponse.json({ advances });
    }

    // List all employees
    let sql = `SELECT * FROM employees WHERE company_id = ?`;
    const params: any[] = [user.companyId];

    if (search) {
      sql += ` AND (name_ar LIKE ? OR name_en LIKE ? OR code LIKE ? OR department LIKE ? OR position LIKE ?)`;
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    sql += ` ORDER BY code ASC`;
    const employees = await db.query<any>(sql, params);

    return NextResponse.json({ employees });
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
    console.error('API Error in employees/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST create employee or record employee advance
export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Employees', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية إضافة موظفين/سلف' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const db = await getDb();

    // Action 1: Create Employee Advance
    if (body.action === 'advance') {
      const { employeeId, advanceDate, amount, notes, paidFromAccount } = body;

      if (!employeeId || !advanceDate || !amount || amount <= 0) {
        return NextResponse.json(
          { message: 'Employee, Date, and positive Amount are required. / تفاصيل السلفة غير كاملة' },
          { status: 400 }
        );
      }

      // Check if employee exists
      const empRows = await db.query<any>(
        `SELECT name_ar, name_en FROM employees WHERE id = ? AND company_id = ?`,
        [Number(employeeId), user.companyId]
      );
      if (empRows.length === 0) {
        return NextResponse.json({ message: 'Employee not found. / الموظف غير موجود' }, { status: 404 });
      }
      const employeeName = empRows[0].name_ar;

      await db.beginTransaction();
      try {
        // Insert Advance
        const result = await db.execute(
          `INSERT INTO employee_advances (company_id, employee_id, advance_date, amount, settled_amount, status, notes) 
           VALUES (?, ?, ?, ?, 0, 'Pending', ?);`,
          [user.companyId, Number(employeeId), advanceDate, Number(amount), notes || '']
        );
        const advanceId = result.lastID;

        // Post Journal Entry if paidFromAccount is provided
        let journalId = null;
        if (paidFromAccount) {
          const advanceAccount = await getSetting(db, 'Employee Advances Account', user.companyId) || '1201';
          journalId = await AccountingEngine.postJournalEntry({
            companyId: user.companyId,
            entryDate: advanceDate,
            refType: 'Voucher',
            refNo: `ADV-${advanceId}`,
            description: `سلفة موظف: ${employeeName} / Employee Advance: ${employeeName}`,
            operator: user.username,
            lines: [
              { accountCode: advanceAccount, debit: Number(amount), credit: 0, notes: notes || '' },
              { accountCode: paidFromAccount, debit: 0, credit: Number(amount), notes: notes || '' }
            ]
          }, db);
        }

        await db.commit();
        return NextResponse.json({
          message: 'Advance recorded successfully / تم تسجيل سلفة الموظف بنجاح',
          advanceId,
          journalId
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
    }

    // Action 2: Add Employee
    const {
      code,
      nameAr,
      nameEn,
      nationalId,
      phone,
      address,
      position,
      department,
      hireDate,
      salaryType,
      basicSalary,
      weeklySalary,
      allowances,
      deductions,
      status,
      notes,
      photoPath
    } = body;

    if (!code || !nameAr || !nameEn || !salaryType) {
      return NextResponse.json(
        { message: 'Employee Code, Arabic Name, English Name, and Salary Type are required. / حقول الموظف الأساسية مطلوبة' },
        { status: 400 }
      );
    }

    // Check code duplication
    const existing = await db.query<any>(
      `SELECT id FROM employees WHERE code = ? AND company_id = ?`,
      [code, user.companyId]
    );
    if (existing.length > 0) {
      return NextResponse.json({ message: 'Employee code already exists. / كود الموظف مستخدم مسبقاً' }, { status: 409 });
    }

    const result = await db.execute(
      `INSERT INTO employees (
        company_id, code, name_ar, name_en, national_id, phone, address, 
        position, department, hire_date, salary_type, basic_salary, weekly_salary, 
        allowances, deductions, status, photo_path, notes, current_balance
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.0);`,
      [
        user.companyId,
        code,
        nameAr,
        nameEn,
        nationalId || null,
        phone || null,
        address || null,
        position || null,
        department || null,
        hireDate || null,
        salaryType,
        Number(basicSalary) || 0,
        Number(weeklySalary) || 0,
        Number(allowances) || 0,
        Number(deductions) || 0,
        status || 'Active',
        photoPath || null,
        notes || ''
      ]
    );

    return NextResponse.json({
      message: 'Employee added successfully / تم إضافة الموظف بنجاح',
      employeeId: result.lastID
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
    console.error('API Error in employees/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// PUT edit employee
export async function PUT(req: NextRequest) { return withContext(req, (context) => PUT_handler(req, context)); }
async function PUT_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Employees', 'edit');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية تعديل بيانات الموظف' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const {
      id,
      code,
      nameAr,
      nameEn,
      nationalId,
      phone,
      address,
      position,
      department,
      hireDate,
      salaryType,
      basicSalary,
      weeklySalary,
      allowances,
      deductions,
      status,
      notes,
      photoPath,
      currentBalance
    } = body;

    if (!id || !code || !nameAr || !nameEn || !salaryType) {
      return NextResponse.json(
        { message: 'Missing required parameters. / البيانات المدخلة غير كاملة' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check code duplication
    const existing = await db.query<any>(
      `SELECT id FROM employees WHERE code = ? AND company_id = ? AND id != ?`,
      [code, user.companyId, Number(id)]
    );
    if (existing.length > 0) {
      return NextResponse.json({ message: 'Employee code already exists. / كود الموظف مستخدم مسبقاً' }, { status: 409 });
    }

    await db.execute(
      `UPDATE employees SET 
        code = ?, name_ar = ?, name_en = ?, national_id = ?, phone = ?, address = ?,
        position = ?, department = ?, hire_date = ?, salary_type = ?, basic_salary = ?, weekly_salary = ?,
        allowances = ?, deductions = ?, status = ?, photo_path = ?, notes = ?, current_balance = ?
       WHERE id = ? AND company_id = ?`,
      [
        code,
        nameAr,
        nameEn,
        nationalId || null,
        phone || null,
        address || null,
        position || null,
        department || null,
        hireDate || null,
        salaryType,
        Number(basicSalary) || 0,
        Number(weeklySalary) || 0,
        Number(allowances) || 0,
        Number(deductions) || 0,
        status,
        photoPath || null,
        notes || '',
        Number(currentBalance !== undefined ? currentBalance : 0),
        Number(id),
        user.companyId
      ]
    );

    return NextResponse.json({ message: 'Employee updated successfully / تم تحديث بيانات الموظف بنجاح' });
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
    console.error('API Error in employees/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// DELETE employee
export async function DELETE(req: NextRequest) { return withContext(req, (context) => DELETE_handler(req, context)); }
async function DELETE_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Employees', 'delete');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية حذف الموظف' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ message: 'Employee ID is required. / يرجى تحديد الموظف للحذف' }, { status: 400 });
    }

    const db = await getDb();

    // Check if employee has payroll runs
    const payrolls = await db.query<any>(
      `SELECT id FROM payroll_items WHERE employee_id = ? LIMIT 1`,
      [Number(id)]
    );

    if (payrolls.length > 0) {
      return NextResponse.json(
        { message: 'Cannot delete employee with payroll history. / لا يمكن حذف موظف لديه سجل رواتب مفعل' },
        { status: 409 }
      );
    }

    // Delete employee advances
    await db.execute(`DELETE FROM employee_advances WHERE employee_id = ? AND company_id = ?`, [Number(id), user.companyId]);

    // Delete employee
    await db.execute(`DELETE FROM employees WHERE id = ? AND company_id = ?`, [Number(id), user.companyId]);

    return NextResponse.json({ message: 'Employee deleted successfully / تم حذف الموظف بنجاح' });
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
    console.error('API Error in employees/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
