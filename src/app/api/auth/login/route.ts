import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/services/db';
import { AuthHelper } from '@/services/auth-helper';

export async function POST(req: NextRequest) {
  try {
    const { username, password } = await req.json();

    if (!username || !password) {
      return NextResponse.json(
        { message: 'Username and password are required. / يرجى إدخال اسم المستخدم وكلمة المرور' },
        { status: 400 }
      );
    }

    const db = await getDb();
    
    // Find user in database
    const users = await db.query<any>(
      `SELECT u.id, u.username, u.password_hash, u.fullname, u.role, u.status, u.company_id, u.force_password_change, c.name_ar as company_name 
       FROM users u 
       INNER JOIN companies c ON u.company_id = c.id
       WHERE LOWER(u.username) = LOWER(?)`,
      [username]
    );

    if (users.length === 0) {
      // Run dummy password verification to match timing (prevents user enumeration timing attacks)
      AuthHelper.verifyPassword(password, '$2a$10$2H7Yq3Y3y3Y3y3Y3y3Y3yO.333333333333333333333333333333');
      return NextResponse.json(
        { message: 'Invalid username or password. / اسم المستخدم أو كلمة المرور غير صحيحة' },
        { status: 401 }
      );
    }

    const user = users[0];

    // Check account status
    if (user.status !== 'Active') {
      return NextResponse.json(
        { message: 'This account has been deactivated or suspended. / تم إلغاء تفعيل أو تعليق هذا الحساب' },
        { status: 403 }
      );
    }

    // Verify password hash
    const isMatch = AuthHelper.verifyPassword(password, user.password_hash);
    if (!isMatch) {
      return NextResponse.json(
        { message: 'Invalid username or password. / اسم المستخدم أو كلمة المرور غير صحيحة' },
        { status: 401 }
      );
    }

    // Update last login
    await db.execute(
      `UPDATE users SET last_login = ? WHERE id = ?`,
      [new Date().toISOString(), user.id]
    );

    // Sign session token
    const token = AuthHelper.signToken({
      userId: user.id,
      companyId: user.company_id,
      username: user.username,
      fullname: user.fullname,
      role: user.role,
    });

    const response = NextResponse.json({
      message: 'Success / تم تسجيل الدخول بنجاح',
      mustChangePassword: user.force_password_change === 1,
      user: {
        userId: user.id,
        companyId: user.company_id,
        username: user.username,
        fullname: user.fullname,
        role: user.role,
        companyName: user.company_name,
      },
    });

    // Set HTTP-only Cookie
    response.cookies.set('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60, // 7 days
      path: '/',
    });

    return response;
  } catch (err: any) {
    console.error('Login error:', err);
    return NextResponse.json({ message: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
