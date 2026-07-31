// src/services/privacy-support-service.ts
import { Pool } from 'pg';
import crypto from 'crypto';

export interface SupportAccessRequest {
  id: string;
  tenantId: string;
  requestedBySuperAdminId: string;
  reason: string;
  requestedDurationMinutes: number;
  status: string;
  approvedByUserId?: number | null;
  approvedAt?: Date | null;
  expiresAt?: Date | null;
  createdAt: Date;
}

export interface SupportAccessSession {
  id: string;
  requestId: string;
  tenantId: string;
  superAdminId: string;
  sessionToken: string;
  startedAt: Date;
  expiresAt: Date;
  endedAt?: Date | null;
  status: string;
}

export class PrivacySupportService {
  private pool: Pool;

  constructor(pool?: Pool) {
    if (pool) {
      this.pool = pool;
    } else {
      const connStr = process.env.DATABASE_URL;
      if (!connStr) throw new Error('DATABASE_URL is not set');
      this.pool = new Pool({ connectionString: connStr, ssl: { rejectUnauthorized: false } });
    }
  }

  async requestSupportAccess(
    superAdminId: string,
    tenantId: string,
    reason: string,
    durationMinutes: number = 120
  ): Promise<SupportAccessRequest> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `INSERT INTO support_access_requests (tenant_id, requested_by_super_admin_id, reason, requested_duration_minutes, status)
         VALUES ($1, $2, $3, $4, 'Pending')
         RETURNING id, tenant_id as "tenantId", requested_by_super_admin_id as "requestedBySuperAdminId", reason, requested_duration_minutes as "requestedDurationMinutes", status, approved_by_user_id as "approvedByUserId", approved_at as "approvedAt", expires_at as "expiresAt", created_at as "createdAt"`,
        [tenantId, superAdminId, reason, durationMinutes]
      );
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async approveSupportAccess(requestId: string, tenantUserId: number): Promise<{ request: SupportAccessRequest; session: SupportAccessSession }> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const reqRes = await client.query(
        `SELECT id, tenant_id as "tenantId", requested_by_super_admin_id as "requestedBySuperAdminId", requested_duration_minutes as "requestedDurationMinutes", status FROM support_access_requests WHERE id = $1`,
        [requestId]
      );
      if (reqRes.rows.length === 0) {
        throw new Error('SUPPORT_REQUEST_NOT_FOUND');
      }
      const req = reqRes.rows[0];
      if (req.status !== 'Pending') {
        throw new Error('SUPPORT_REQUEST_NOT_PENDING');
      }

      const expiresAt = new Date(Date.now() + req.requestedDurationMinutes * 60 * 1000);
      const sessionToken = crypto.randomBytes(32).toString('hex');

      await client.query('BEGIN;');

      const updatedReqRes = await client.query(
        `UPDATE support_access_requests
         SET status = 'Approved', approved_by_user_id = $2, approved_at = NOW(), expires_at = $3
         WHERE id = $1
         RETURNING id, tenant_id as "tenantId", requested_by_super_admin_id as "requestedBySuperAdminId", reason, requested_duration_minutes as "requestedDurationMinutes", status, approved_by_user_id as "approvedByUserId", approved_at as "approvedAt", expires_at as "expiresAt", created_at as "createdAt"`,
        [requestId, tenantUserId, expiresAt]
      );

      const sessionRes = await client.query(
        `INSERT INTO support_access_sessions (request_id, tenant_id, super_admin_id, session_token, expires_at, status)
         VALUES ($1, $2, $3, $4, $5, 'Active')
         RETURNING id, request_id as "requestId", tenant_id as "tenantId", super_admin_id as "superAdminId", session_token as "sessionToken", started_at as "startedAt", expires_at as "expiresAt", ended_at as "endedAt", status`,
        [requestId, req.tenantId, req.requestedBySuperAdminId, sessionToken, expiresAt]
      );

      await client.query(
        `INSERT INTO platform_audit_logs (super_admin_id, target_tenant_id, action, details)
         VALUES ($1, $2, 'SUPPORT_ACCESS_APPROVED', $3)`,
        [req.requestedBySuperAdminId, req.tenantId, JSON.stringify({ requestId, approvedByUserId: tenantUserId, expiresAt: expiresAt.toISOString() })]
      );

      await client.query('COMMIT;');

      return { request: updatedReqRes.rows[0], session: sessionRes.rows[0] };
    } catch (e) {
      await client.query('ROLLBACK;');
      throw e;
    } finally {
      client.release();
    }
  }

  async rejectSupportAccess(requestId: string, tenantUserId: number): Promise<SupportAccessRequest> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `UPDATE support_access_requests
         SET status = 'Rejected', approved_by_user_id = $2, approved_at = NOW()
         WHERE id = $1 AND status = 'Pending'
         RETURNING id, tenant_id as "tenantId", requested_by_super_admin_id as "requestedBySuperAdminId", reason, requested_duration_minutes as "requestedDurationMinutes", status, approved_by_user_id as "approvedByUserId", approved_at as "approvedAt", expires_at as "expiresAt", created_at as "createdAt"`,
        [requestId, tenantUserId]
      );
      if (res.rows.length === 0) {
        throw new Error('SUPPORT_REQUEST_NOT_FOUND_OR_NOT_PENDING');
      }
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async validateSupportSession(sessionToken: string): Promise<SupportAccessSession> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `SELECT id, request_id as "requestId", tenant_id as "tenantId", super_admin_id as "superAdminId", session_token as "sessionToken", started_at as "startedAt", expires_at as "expiresAt", ended_at as "endedAt", status
         FROM support_access_sessions WHERE session_token = $1`,
        [sessionToken]
      );

      if (res.rows.length === 0) {
        throw new Error('SUPPORT_SESSION_INVALID');
      }

      const session = res.rows[0];
      if (session.status !== 'Active') {
        throw new Error('SUPPORT_SESSION_NOT_ACTIVE');
      }

      if (new Date() > new Date(session.expiresAt)) {
        await client.query(`UPDATE support_access_sessions SET status = 'Expired' WHERE id = $1`, [session.id]);
        throw new Error('SUPPORT_SESSION_EXPIRED');
      }

      return session;
    } finally {
      client.release();
    }
  }

  async endSupportSession(sessionToken: string): Promise<SupportAccessSession> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `UPDATE support_access_sessions
         SET status = 'Ended', ended_at = NOW()
         WHERE session_token = $1 AND status = 'Active'
         RETURNING id, request_id as "requestId", tenant_id as "tenantId", super_admin_id as "superAdminId", session_token as "sessionToken", started_at as "startedAt", expires_at as "expiresAt", ended_at as "endedAt", status`,
        [sessionToken]
      );
      if (res.rows.length === 0) {
        throw new Error('SUPPORT_SESSION_NOT_FOUND_OR_INACTIVE');
      }
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async revokeSupportSession(sessionId: string, tenantUserId?: number): Promise<SupportAccessSession> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `UPDATE support_access_sessions
         SET status = 'Revoked', ended_at = NOW()
         WHERE id = $1 AND status = 'Active'
         RETURNING id, request_id as "requestId", tenant_id as "tenantId", super_admin_id as "superAdminId", session_token as "sessionToken", started_at as "startedAt", expires_at as "expiresAt", ended_at as "endedAt", status`,
        [sessionId]
      );
      if (res.rows.length === 0) {
        throw new Error('SUPPORT_SESSION_NOT_FOUND_OR_INACTIVE');
      }
      return res.rows[0];
    } finally {
      client.release();
    }
  }
}
