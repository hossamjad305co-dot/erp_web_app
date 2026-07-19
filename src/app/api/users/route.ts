import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import bcrypt from 'bcryptjs';

// GET all users
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    // Accessible only to Administrators
    if (user.role !== 'Administrator') {
      return NextResponse.json(
        { message: 'Access Denied: Admin permissions required. / غير مصرح لغير مسؤولي النظام' },
        { status: 403 }
      );
    }

    const db = await getDb();
    const rows = await db.query<any>(
      `SELECT id, username, fullname, role, status, phone, email, notes, last_login, force_password_change, created_at 
       FROM users 
       WHERE company_id = ? 
       ORDER BY id ASC`,
      [user.companyId]
    );

    return NextResponse.json({ users: rows });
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
    console.error('API Error in users/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST create a new user
export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const operatorUser = await getRequestUser(req);
    if (!operatorUser) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    if (operatorUser.role !== 'Administrator') {
      return NextResponse.json(
        { message: 'Access Denied: Admin permissions required. / غير مصرح لغير مسؤولي النظام' },
        { status: 403 }
      );
    }

    const {
      username,
      fullname,
      password,
      role,
      phone,
      email,
      notes,
      status,
      forcePasswordChange
    } = await req.json();

    if (!username || !fullname || !password || !role) {
      return NextResponse.json(
        { message: 'Required fields are missing. / يرجى إدخال الحقول المطلوبة' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check duplicate username
    const duplicate = await db.query<any>(
      `SELECT id FROM users WHERE LOWER(username) = LOWER(?)`,
      [username]
    );
    if (duplicate.length > 0) {
      return NextResponse.json(
        { message: 'Username already exists. / اسم المستخدم مكرر ومستخدم بالفعل' },
        { status: 409 }
      );
    }

    const passwordHash = bcrypt.hashSync(password, 10);

    await db.beginTransaction();
    try {
      const result = await db.execute(
        `INSERT INTO users (company_id, username, password_hash, fullname, role, status, phone, email, notes, force_password_change) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          operatorUser.companyId,
          username,
          passwordHash,
          fullname,
          role,
          status || 'Active',
          phone || '',
          email || '',
          notes || '',
          forcePasswordChange ? 1 : 0
        ]
      );

      // Log in audit_logs
      await db.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details) 
         VALUES (?, ?, ?, ?);`,
        [
          operatorUser.companyId,
          operatorUser.username,
          'Create User',
          `Created new user: ${username} (${fullname}) with role ${role}`
        ]
      );

      await db.commit();

      return NextResponse.json({
        message: 'User created successfully / تم إنشاء المستخدم بنجاح',
        userId: result.lastID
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
    console.error('API Error in users/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// PUT edit user details / suspend / reset password
export async function PUT(req: NextRequest) { return withContext(req, (context) => PUT_handler(req, context)); }
async function PUT_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const operatorUser = await getRequestUser(req);
    if (!operatorUser) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    if (operatorUser.role !== 'Administrator') {
      return NextResponse.json(
        { message: 'Access Denied: Admin permissions required. / غير مصرح لغير مسؤولي النظام' },
        { status: 403 }
      );
    }

    const {
      id,
      username,
      fullname,
      password, // Optional reset
      role,
      phone,
      email,
      notes,
      status,
      forcePasswordChange
    } = await req.json();

    if (!id || !username || !fullname || !role) {
      return NextResponse.json(
        { message: 'Required fields are missing. / يرجى إدخال الحقول المطلوبة' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check user exists
    const users = await db.query<any>(
      `SELECT role, status FROM users WHERE id = ? AND company_id = ?`,
      [id, operatorUser.companyId]
    );
    if (users.length === 0) {
      return NextResponse.json(
        { message: 'User not found. / لم يتم العثور على المستخدم' },
        { status: 404 }
      );
    }

    const targetUser = users[0];

    // Security Rules validation:
    // Prevent locking the currently logged-in Administrator account
    if (Number(id) === operatorUser.userId && status === 'Suspended') {
      return NextResponse.json(
        { message: 'You cannot lock or suspend your own Administrator account. / لا يمكنك تعليق حسابك الخاص الحالي' },
        { status: 400 }
      );
    }

    // Prevent suspending the last Administrator account
    if (targetUser.role === 'Administrator' && status === 'Suspended') {
      const activeAdmins = await db.query<any>(
        `SELECT id FROM users WHERE role = 'Administrator' AND status = 'Active'`
      );
      if (activeAdmins.length === 1 && activeAdmins[0].id === Number(id)) {
        return NextResponse.json(
          { message: 'Cannot suspend the last Administrator account. / لا يمكن تعليق حساب المسؤول الأخير في النظام' },
          { status: 400 }
        );
      }
    }

    await db.beginTransaction();
    try {
      if (password) {
        // Password reset operation
        const passwordHash = bcrypt.hashSync(password, 10);
        await db.execute(
          `UPDATE users SET 
            fullname = ?, 
            role = ?, 
            phone = ?, 
            email = ?, 
            notes = ?, 
            status = ?, 
            password_hash = ?,
            force_password_change = ?
          WHERE id = ? AND company_id = ?;`,
          [
            fullname,
            role,
            phone || '',
            email || '',
            notes || '',
            status || 'Active',
            passwordHash,
            forcePasswordChange ? 1 : 0,
            id,
            operatorUser.companyId
          ]
        );

        await db.execute(
          `INSERT INTO audit_logs (company_id, operator, action_type, details) 
           VALUES (?, ?, ?, ?);`,
          [
            operatorUser.companyId,
            operatorUser.username,
            'Reset Password',
            `Changed password / details of user: ${username}`
          ]
        );
      } else {
        // Standard details update
        await db.execute(
          `UPDATE users SET 
            fullname = ?, 
            role = ?, 
            phone = ?, 
            email = ?, 
            notes = ?, 
            status = ?,
            force_password_change = ?
          WHERE id = ? AND company_id = ?;`,
          [
            fullname,
            role,
            phone || '',
            email || '',
            notes || '',
            status || 'Active',
            forcePasswordChange ? 1 : 0,
            id,
            operatorUser.companyId
          ]
        );

        await db.execute(
          `INSERT INTO audit_logs (company_id, operator, action_type, details) 
           VALUES (?, ?, ?, ?);`,
          [
            operatorUser.companyId,
            operatorUser.username,
            'Edit User',
            `Updated profile details of user: ${username} (Status: ${status}, Role: ${role})`
          ]
        );
      }

      await db.commit();
      return NextResponse.json({ message: 'User updated successfully / تم تعديل بيانات المستخدم بنجاح' });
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
    console.error('API Error in users/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// DELETE delete user
export async function DELETE(req: NextRequest) { return withContext(req, (context) => DELETE_handler(req, context)); }
async function DELETE_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const operatorUser = await getRequestUser(req);
    if (!operatorUser) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    if (operatorUser.role !== 'Administrator') {
      return NextResponse.json(
        { message: 'Access Denied: Admin permissions required. / غير مصرح لغير مسؤولي النظام' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ message: 'User ID is required. / المعرف مطلوب' }, { status: 400 });
    }

    const db = await getDb();

    // Check user exists
    const users = await db.query<any>(
      `SELECT username, role FROM users WHERE id = ? AND company_id = ?`,
      [id, operatorUser.companyId]
    );

    if (users.length === 0) {
      return NextResponse.json(
        { message: 'User not found. / لم يتم العثور على المستخدم' },
        { status: 404 }
      );
    }

    const targetUser = users[0];

    // Security check: cannot delete self
    if (Number(id) === operatorUser.userId) {
      return NextResponse.json(
        { message: 'You cannot delete your own Administrator account. / لا يمكنك حذف حسابك المسؤول الحالي' },
        { status: 400 }
      );
    }

    // Security check: cannot delete last Admin
    if (targetUser.role === 'Administrator') {
      const activeAdmins = await db.query<any>(
        `SELECT id FROM users WHERE role = 'Administrator'`
      );
      if (activeAdmins.length === 1) {
        return NextResponse.json(
          { message: 'Cannot delete the last Administrator account. / لا يمكن حذف المسؤول الأخير في النظام' },
          { status: 400 }
        );
      }
    }

    await db.beginTransaction();
    try {
      await db.execute(`DELETE FROM users WHERE id = ? AND company_id = ?`, [id, operatorUser.companyId]);

      await db.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details) 
         VALUES (?, ?, ?, ?);`,
        [
          operatorUser.companyId,
          operatorUser.username,
          'Delete User',
          `Deleted user account: ${targetUser.username}`
        ]
      );

      await db.commit();
      return NextResponse.json({ message: 'User deleted successfully / تم حذف المستخدم بنجاح' });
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
    console.error('API Error in users/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
