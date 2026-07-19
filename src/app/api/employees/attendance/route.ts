import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';

// GET attendance records
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Employees', 'view');
    if (!isAuthorized) {
      return NextResponse.json({ message: 'Access Denied / لا تملك الصلاحية' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const employeeId = searchParams.get('employeeId');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    const db = await getDb();
    let sql = `
      SELECT ea.*, e.name_ar, e.name_en, e.code as employee_code, e.weekly_salary
      FROM employee_attendance ea
      INNER JOIN employees e ON ea.employee_id = e.id
      WHERE ea.company_id = ?
    `;
    const params: any[] = [user.companyId];

    if (employeeId) {
      sql += ` AND ea.employee_id = ?`;
      params.push(Number(employeeId));
    }
    if (startDate) {
      sql += ` AND ea.date >= ?`;
      params.push(startDate);
    }
    if (endDate) {
      sql += ` AND ea.date <= ?`;
      params.push(endDate);
    }

    sql += ` ORDER BY ea.date DESC, e.code ASC`;
    const logs = await db.query<any>(sql, params);

    return NextResponse.json({ logs });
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
    console.error('API Error in employees/attendance/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST upload/import attendance records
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
      return NextResponse.json({ message: 'Access Denied / لا تملك الصلاحية' }, { status: 403 });
    }

    const { records } = await req.json(); // Array of { employeeCode, date, checkIn, checkOut, hoursWorked, status }
    if (!records || !Array.isArray(records)) {
      return NextResponse.json({ message: 'Invalid records format / تنسيق السجلات غير صالح' }, { status: 400 });
    }

    const db = await getDb();
    await db.beginTransaction();
    let importedCount = 0;

    try {
      for (const record of records) {
        const { employeeCode, date, checkIn, checkOut, hoursWorked, status, notes } = record;
        if (!employeeCode || !date) continue;

        // Resolve employee code to ID
        const empRows = await db.query<any>(
          `SELECT id FROM employees WHERE (code = ? OR name_ar = ? OR name_en = ?) AND company_id = ?`,
          [employeeCode, employeeCode, employeeCode, user.companyId]
        );

        if (empRows.length === 0) continue; // Skip if employee doesn't exist
        const employeeId = empRows[0].id;

        // Calculate hours worked if checkIn and checkOut are provided and hoursWorked is missing
        let computedHours = Number(hoursWorked) || 0;
        if (!computedHours && checkIn && checkOut) {
          const [h1, m1] = checkIn.split(':').map(Number);
          const [h2, m2] = checkOut.split(':').map(Number);
          if (!isNaN(h1) && !isNaN(h2)) {
            const minutes = (h2 * 60 + m2) - (h1 * 60 + m1);
            computedHours = Math.max(0, Number((minutes / 60).toFixed(2)));
          }
        }

        // Insert or overwrite attendance for the day
        const existing = await db.query<any>(
          `SELECT id FROM employee_attendance WHERE employee_id = ? AND date = ? AND company_id = ?`,
          [employeeId, date, user.companyId]
        );

        if (existing.length > 0) {
          await db.execute(
            `UPDATE employee_attendance 
             SET check_in = ?, check_out = ?, hours_worked = ?, status = ?, notes = ? 
             WHERE id = ?`,
            [checkIn || null, checkOut || null, computedHours, status || 'Present', notes || null, existing[0].id]
          );
        } else {
          await db.execute(
            `INSERT INTO employee_attendance (company_id, employee_id, date, check_in, check_out, hours_worked, status, notes) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
            [user.companyId, employeeId, date, checkIn || null, checkOut || null, computedHours, status || 'Present', notes || null]
          );
        }
        importedCount++;
      }

      await db.commit();
      return NextResponse.json({ message: `Successfully imported ${importedCount} records / تم استيراد ${importedCount} سجل حضور بنجاح` });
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
    console.error('API Error in employees/attendance/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
