import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

const JWT_SECRET = process.env.JWT_SECRET || 'erp-web-app-secured-secret-key- PalestinianShekelILS-2026';

export interface UserSession {
  userId: number;
  companyId: number;
  username: string;
  fullname: string;
  role: string;
}

export class AuthHelper {
  static hashPassword(password: string): string {
    return bcrypt.hashSync(password, 10);
  }

  static verifyPassword(password: string, hash: string): boolean {
    return bcrypt.compareSync(password, hash);
  }

  static signToken(user: UserSession): string {
    return jwt.sign(
      {
        userId: user.userId,
        companyId: user.companyId,
        username: user.username,
        fullname: user.fullname,
        role: user.role,
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
  }

  static verifyToken(token: string): UserSession | null {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      return {
        userId: decoded.userId,
        companyId: decoded.companyId,
        username: decoded.username,
        fullname: decoded.fullname,
        role: decoded.role,
      };
    } catch (err) {
      return null;
    }
  }
}
