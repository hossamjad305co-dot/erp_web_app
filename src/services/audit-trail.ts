// src/services/audit-trail.ts
import { NextRequest } from 'next/server';
import { getDb } from './db';

export class AuditTrail {
  /**
   * Records an audit log entry in the audit_trail_logs table.
   * Runs inside the current active connection or initiates a new one.
   */
  static async log(
    companyId: number,
    operator: string,
    actionType: string,
    oldValues: Record<string, unknown> | null = null,
    newValues: Record<string, unknown> | null = null,
    req?: NextRequest
  ): Promise<void> {
    try {
      const db = await getDb();

      // Extract IP address
      let ipAddress = '127.0.0.1';
      if (req) {
        ipAddress = (req as any).ip || 
                    req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 
                    req.headers.get('x-real-ip') || 
                    '127.0.0.1';
      }

      // Extract User Agent / Device
      let deviceInfo = 'Unknown Device';
      if (req) {
        deviceInfo = req.headers.get('user-agent') || 'Unknown Device';
      }

      // Execute SQL insertion into audit_trail_logs
      await db.execute(
        `INSERT INTO audit_trail_logs (
          company_id, operator, action_type, old_values, new_values, ip_address, device_info, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP);`,
        [
          companyId,
          operator,
          actionType,
          oldValues ? JSON.stringify(oldValues) : null,
          newValues ? JSON.stringify(newValues) : null,
          ipAddress,
          deviceInfo
        ]
      );

      console.log(`[AUDIT LOG] ${actionType} recorded by ${operator} from IP ${ipAddress}.`);
    } catch (err) {
      console.error('AuditTrail.log failed:', err);
      // Fail silently to prevent audit logging errors from crashing core transactions
    }
  }
}
