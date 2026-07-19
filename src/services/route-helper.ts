import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission } from './api-guard';
import { sanitizeInput } from './validation';
import { handleServerError } from './error-handler';
import { AuthError, ForbiddenError } from './errors';
import { z } from 'zod';
import { assertApplicationWritesAllowed } from './maintenance/core';

export interface ApiRouteOptions<T> {
  requireAuth?: boolean;
  requireAdmin?: boolean;
  permission?: {
    module: string;
    action: 'view' | 'add' | 'edit' | 'delete' | 'print' | 'export';
  };
  schema?: z.Schema<T>;
}

export function handleApiRoute<T>(
  options: ApiRouteOptions<T>,
  handler: (
    req: NextRequest,
    context: { user: any; body: T; searchParams: Record<string, string> }
  ) => Promise<NextResponse>
) {
  return async (req: NextRequest) => {
    const pathname = req.nextUrl.pathname;
    try {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        assertApplicationWritesAllowed();
      }
      const requireAuth = options.requireAuth ?? true;
      const requireAdmin = options.requireAdmin ?? false;

      let user: any = null;
      if (requireAuth) {
        user = await getRequestUser(req);
        if (!user) {
          throw new AuthError();
        }
        if (requireAdmin && user.role !== 'Administrator') {
          throw new ForbiddenError();
        }
        if (options.permission) {
          const authorized = await hasApiPermission(
            user,
            options.permission.module,
            options.permission.action
          );
          if (!authorized) {
            throw new ForbiddenError(
              'Access Denied: Insufficient module permissions / غير مسموح بالوصول'
            );
          }
        }
      }

      // Parse and sanitize query params
      const searchParamsObj: Record<string, string> = {};
      req.nextUrl.searchParams.forEach((value, key) => {
        searchParamsObj[key] = value;
      });
      const searchParams = sanitizeInput(searchParamsObj);

      // Parse, sanitize, and validate request body if present
      let body: any = null;
      if (
        req.method !== 'GET' &&
        req.method !== 'HEAD' &&
        req.headers.get('content-type')?.includes('application/json')
      ) {
        try {
          const rawBody = await req.json();
          body = sanitizeInput(rawBody);
          if (options.schema) {
            body = options.schema.parse(body);
          }
        } catch (e: any) {
          if (e instanceof z.ZodError) {
            throw e;
          }
          // Do not fail if request has no body/empty json, unless a schema is required
          if (options.schema) {
            throw new Error('Malformed JSON request body / طلب JSON غير صحيح');
          }
        }
      }

      return await handler(req, { user, body, searchParams });
    } catch (err) {
      return handleServerError(err, pathname);
    }
  };
}
