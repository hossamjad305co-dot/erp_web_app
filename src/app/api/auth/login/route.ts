import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/services/db';
import { AuthHelper } from '@/services/auth-helper';
import { handleApiRoute } from '@/services/route-helper';
import { LoginSchema } from '@/services/validation';

export const POST = handleApiRoute(
  {
    requireAuth: false,
    schema: LoginSchema,
  },
  async (req, { body }) => {
    const { username, password } = body;
    const db = await getDb();
    
    // Find user in database
    const users = await db.query<{ id: number; username: string; password_hash: string; fullname: string; role: string; status: string; company_id: number; force_password_change: number; company_name: string }>(
      `SELECT u.id, u.username, u.password_hash, u.fullname, u.role, u.status, u.company_id, u.force_password_change, c.name_ar as company_name 
       FROM users u 
       INNER JOIN companies c ON u.company_id = c.id
       WHERE LOWER(u.username) = LOWER(?)`,
      [username]
    );

    if (users.length === 0) {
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

    // Get active tenant memberships for identity
    const memberships = await db.query<{ tenant_id: string; role: string; version: number }>(
      `SELECT tenant_id, role, version FROM tenant_memberships
       WHERE user_id = ? AND status = 'Active' 
         AND start_date <= CURRENT_TIMESTAMP 
         AND (expiration_date IS NULL OR expiration_date > CURRENT_TIMESTAMP)
       ORDER BY created_at ASC`,
      [user.id]
    );

    if (memberships.length === 0) {
      return NextResponse.json(
        { message: 'Active tenant membership not found. / لم يتم العثور على اشتراك نشط للمستأجر' },
        { status: 403 }
      );
    }

    let membership: { tenant_id: string; role: string; version: number } | undefined;
    const reqBody = body as { tenantId?: string; tenant_id?: string };
    const requestedTenantId = reqBody.tenantId || reqBody.tenant_id;

    if (requestedTenantId) {
      membership = memberships.find(m => m.tenant_id === requestedTenantId);
      if (!membership) {
        return NextResponse.json(
          { message: 'Requested tenant membership is invalid or inactive. / عضوية المستأجر المطلوبة غير صالحة أو غير نشطة' },
          { status: 403 }
        );
      }
    } else if (memberships.length === 1) {
      membership = memberships[0];
    } else {
      return NextResponse.json(
        {
          message: 'Multiple active memberships found. Explicit tenant selection required. / توجد عضويات متعددة. يلزم تحديد المستأجر الصريح',
          requiresTenantSelection: true,
          availableTenants: memberships.map(m => ({ tenant_id: m.tenant_id, role: m.role }))
        },
        { status: 400 }
      );
    }

    // Sign session token
    const token = AuthHelper.signToken({
      userId: user.id,
      companyId: user.company_id,
      username: user.username,
      fullname: user.fullname,
      role: user.role,
      tenantId: membership.tenant_id,
      version: membership.version,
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
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60, // 7 days
      path: '/',
    });

    return response;
  }
);


