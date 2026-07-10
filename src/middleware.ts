import { NextRequest, NextResponse } from 'next/server';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, Map<string, RateLimitEntry>>();

let lastCleanup = Date.now();
function cleanupStore() {
  const now = Date.now();
  if (now - lastCleanup < 5 * 60 * 1000) return;
  lastCleanup = now;

  for (const [ip, ipMap] of rateLimitStore.entries()) {
    for (const [limitKey, entry] of ipMap.entries()) {
      if (now > entry.resetAt) {
        ipMap.delete(limitKey);
      }
    }
    if (ipMap.size === 0) {
      rateLimitStore.delete(ip);
    }
  }
}

export function middleware(req: NextRequest) {
  if (process.env.RUNNING_E2E_TESTS === 'true') {
    return NextResponse.next();
  }

  const pathname = req.nextUrl.pathname;

  // 1. Host-based redirection for production domains
  const host = req.headers.get('host');
  if (
    host &&
    host !== 'localhost:3000' &&
    host !== '127.0.0.1:3000' &&
    host !== 'erp-web-app-8jyb.vercel.app' &&
    !host.includes('localhost') &&
    !host.includes('127.0.0.1') &&
    !host.endsWith('.vercel.app')
  ) {
    const newUrl = new URL(
      pathname + req.nextUrl.search,
      'https://erp-web-app-8jyb.vercel.app'
    );
    return NextResponse.redirect(newUrl, 301);
  }

  // 2. Only rate limit API routes
  if (!pathname.startsWith('/api')) {
    return NextResponse.next();
  }

  cleanupStore();

  const ip =
    req.headers.get('x-real-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';

  const method = req.method;
  const isPostOrWrite = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
  const isLogin = pathname === '/api/auth/login';
  const isAuth = pathname.startsWith('/api/auth');
  const isReport =
    pathname.startsWith('/api/reports') ||
    req.nextUrl.searchParams.get('type') === 'report';
  const isSearch = req.nextUrl.searchParams.has('search');

  let limitKey = '';
  let maxAttempts = 0;
  const windowMs = 15 * 60 * 1000; // 15 minutes window
  let errorMessage = '';

  if (isLogin) {
    limitKey = 'login';
    maxAttempts = 5;
    errorMessage =
      'Too many login attempts. Please wait 15 minutes and try again. / محاولات تسجيل دخول كثيرة، يرجى الانتظار 15 دقيقة.';
  } else if (isAuth) {
    limitKey = 'auth';
    maxAttempts = 30;
    errorMessage =
      'Too many authentication requests. Please wait 15 minutes. / محاولات مصادقة كثيرة، يرجى الانتظار 15 دقيقة.';
  } else if (isReport) {
    limitKey = 'report';
    maxAttempts = 60;
    errorMessage =
      'Too many report generation requests. Please wait 15 minutes. / طلبات تقارير كثيرة، يرجى الانتظار 15 دقيقة.';
  } else if (isPostOrWrite) {
    limitKey = 'crud_write';
    maxAttempts = 300;
    errorMessage =
      'Too many database write operations. Please wait 15 minutes. / عمليات كتابة كثيرة على قاعدة البيانات، يرجى الانتظار 15 دقيقة.';
  } else if (isSearch) {
    limitKey = 'search';
    maxAttempts = 100;
    errorMessage =
      'Too many search requests. Please wait 15 minutes. / طلبات بحث كثيرة، يرجى الانتظار 15 دقيقة.';
  }

  if (limitKey) {
    const now = Date.now();
    let ipMap = rateLimitStore.get(ip);
    if (!ipMap) {
      ipMap = new Map<string, RateLimitEntry>();
      rateLimitStore.set(ip, ipMap);
    }

    const entry = ipMap.get(limitKey);

    if (!entry || now > entry.resetAt) {
      ipMap.set(limitKey, { count: 1, resetAt: now + windowMs });
    } else {
      if (entry.count >= maxAttempts) {
        return new NextResponse(
          JSON.stringify({ message: errorMessage }),
          {
            status: 429,
            headers: {
              'Content-Type': 'application/json',
              'Retry-After': Math.ceil((entry.resetAt - now) / 1000).toString(),
            },
          }
        );
      }
      entry.count++;
    }
  }

  const requestId = crypto.randomUUID();
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-request-id', requestId);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set('x-request-id', requestId);
  return response;
}

export const config = {
  matcher: [
    '/api/:path*',
    '/',
    '/login'
  ],
};
