import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/services/db';
import { AuthHelper } from '@/services/auth-helper';

// --- Rate Limiting ---
// In-memory store: { ip -> { count, resetAt } }
// NOTE: This resets on each cold-start in Vercel serverless.
// For persistent rate limiting across instances, use Redis/Upstash.
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 5;          // max attempts
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    // First attempt or window expired — reset
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }

  if (entry.count >= RATE_LIMIT_MAX) {
    return true;
  }

  entry.count++;
  return false;
}

export async function POST(req: NextRequest) {
  try {
    // Extract client IP (Vercel provides x-real-ip, fallback to x-forwarded-for)
    const ip =
      req.headers.get('x-real-ip') ||
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown';

    if (isRateLimited(ip)) {
      return NextResponse.json(
        { message: 'Too many login attempts. Please wait 15 minutes and try again. / محاولات تسجيل دخول كثيرة، يرجى الانتظار 15 دقيقة.' },
        { status: 429 }
      );
    }

    const { username, password } = await req.json();

    if (!username || !password) {
      return NextResponse.json(
        { message: 'Username and password are required. / يرجى إدخال اسم المستخدم وكلمة المرور' },
        { status: 400 }
      );
    }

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
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60, // 7 days
      path: '/',
    });

    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('Login error:', err);
    return NextResponse.json({ message }, { status: 500 });
  }
}

