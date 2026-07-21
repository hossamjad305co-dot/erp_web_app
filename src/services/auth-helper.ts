import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

// --- SECURITY: Never use a fallback secret in production ---
// Set JWT_SECRET in your environment (Vercel Dashboard → Environment Variables)
function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim() === '') {
    // In production, a missing secret is a fatal misconfiguration.
    // In development it throws at startup, not silently at runtime.
    throw new Error(
      'FATAL: JWT_SECRET environment variable is not set. ' +
      'Set it in your .env file (dev) or Vercel Dashboard (production).'
    );
  }
  return secret;
}

export interface UserSession {
  userId: number;
  companyId: number;
  username: string;
  fullname: string;
  role: string;
  tenantId: string;
  version: number;
  isSupportImpersonating?: boolean;
  ticketReference?: string;
}

// Decoded shape of the JWT payload
interface JwtPayload {
  userId: number;
  companyId: number;
  username: string;
  fullname: string;
  role: string;
  tenantId: string;
  version: number;
  isSupportImpersonating?: boolean;
  ticketReference?: string;
  iat?: number;
  exp?: number;
}

export class AuthHelper {
  static hashPassword(password: string): string {
    return bcrypt.hashSync(password, 10);
  }

  static verifyPassword(password: string, hash: string): boolean {
    return bcrypt.compareSync(password, hash);
  }

  static signToken(user: UserSession, expiresIn: string = '7d'): string {
    return jwt.sign(
      {
        userId: user.userId,
        companyId: user.companyId,
        username: user.username,
        fullname: user.fullname,
        role: user.role,
        tenantId: user.tenantId,
        version: user.version,
        isSupportImpersonating: user.isSupportImpersonating,
        ticketReference: user.ticketReference,
      },
      getJwtSecret(),
      { expiresIn } as any
    );
  }

  static verifyToken(token: string): UserSession | null {
    try {
      const decoded = jwt.verify(token, getJwtSecret()) as JwtPayload;
      return {
        userId: decoded.userId,
        companyId: decoded.companyId,
        username: decoded.username,
        fullname: decoded.fullname,
        role: decoded.role,
        tenantId: decoded.tenantId,
        version: decoded.version,
        isSupportImpersonating: decoded.isSupportImpersonating,
        ticketReference: decoded.ticketReference,
      };
    } catch {
      return null;
    }
  }
}

