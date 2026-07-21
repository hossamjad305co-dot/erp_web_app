// src/services/support-service.ts
import { getDb } from './db';
import { AuthHelper, UserSession } from './auth-helper';
import crypto from 'crypto';

export class SupportService {
  static async startImpersonation(
    agentUserId: number,
    targetTenantId: string,
    ticketReference: string,
    reason: string,
    ipAddress: string,
    userAgent: string,
    emergencyOverride?: boolean
  ) {
    const db = await getDb();

    // 1. Validate operator user role
    const op = await db.query<any>(
      `SELECT u.username, u.fullname, tm.role FROM users u
       JOIN tenant_memberships tm ON tm.user_id = u.id
       WHERE u.id = ? AND tm.status = 'Active' AND (tm.role = 'PlatformOperator' OR tm.role = 'SupportAgent')`,
      [agentUserId]
    );
    if (op.length === 0) {
      throw new Error('Forbidden: Impersonation restricted to Platform Operators or Support Agents.');
    }
    const agent = op[0];

    // 2. Validate target tenant status
    const tenant = await db.query<any>(
      "SELECT code, name, support_access_allowed_until FROM tenants WHERE id = ? AND status = 'Active'",
      [targetTenantId]
    );
    if (tenant.length === 0) {
      throw new Error('Forbidden: Target tenant is inactive or does not exist.');
    }
    const tenantData = tenant[0];

    // 3. Tenant Consent check vs Emergency Override
    let finalDurationMs = 15 * 60 * 1000; // Default 15 minutes
    let isEmergency = false;

    if (emergencyOverride) {
      // Emergency override requires PlatformOperator role
      if (agent.role !== 'PlatformOperator') {
        throw new Error('Forbidden: Emergency override requires Platform Operator privilege.');
      }
      isEmergency = true;
      finalDurationMs = 5 * 60 * 1000; // Emergency session is 5 minutes max
    } else {
      // Validate consent column
      const consentUntil = tenantData.support_access_allowed_until ? new Date(tenantData.support_access_allowed_until) : null;
      if (!consentUntil || consentUntil.getTime() < Date.now()) {
        throw new Error('ConsentRequired: Active tenant consent was not found or has expired.');
      }
    }

    // 4. Generate support session identity
    const sessionId = crypto.randomUUID();
    const issuedAt = new Date();
    const expiresAt = new Date(issuedAt.getTime() + finalDurationMs);

    const sessionObj: UserSession = {
      userId: agentUserId,
      companyId: 0, // Bypass default company constraint
      username: agent.username,
      fullname: agent.fullname,
      role: agent.role,
      tenantId: targetTenantId,
      version: 1,
      isSupportImpersonating: true,
      ticketReference
    };

    const token = AuthHelper.signToken(sessionObj, isEmergency ? '5m' : '15m');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    // 5. Insert immutable support session record
    const approvedReason = isEmergency ? `[EMERGENCY OVERRIDE] ${reason}` : reason;
    await db.execute(
      `INSERT INTO support_sessions (
         id, support_agent_id, target_tenant_id, support_ticket_id, approved_reason,
         permitted_scopes, issued_at, expires_at, ip_address, user_agent, token_hash
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sessionId,
        agentUserId,
        targetTenantId,
        ticketReference,
        approvedReason,
        ['read:metadata', 'read:settings'],
        issuedAt,
        expiresAt,
        ipAddress,
        userAgent,
        tokenHash
      ]
    );

    // 6. Log start audit event
    await db.execute(
      `INSERT INTO audit_events (
         tenant_id, actor_type, actor_username, action, entity_type, entity_id, result, correlation_id
       ) VALUES (?, 'Operator', ?, ?, 'SupportSession', ?, 'Success', ?)`,
      [
        targetTenantId,
        agent.username,
        isEmergency ? 'Emergency Impersonation Override' : 'Start Support Impersonation',
        sessionId,
        crypto.randomUUID()
      ]
    );

    return { token, expiresAt };
  }

  static async terminateImpersonation(agentUserId: number, targetTenantId: string) {
    const db = await getDb();

    // Find active support session that is not expired and not revoked
    const active = await db.query<any>(
      `SELECT id, support_ticket_id FROM support_sessions 
       WHERE support_agent_id = ? AND target_tenant_id = ? AND revoked_at IS NULL AND expires_at > CURRENT_TIMESTAMP`,
      [agentUserId, targetTenantId]
    );

    if (active.length > 0) {
      const sessionId = active[0].id;

      // Revoke the session
      await db.execute(
        `UPDATE support_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [sessionId]
      );

      // Log termination audit event
      const agentRes = await db.query<any>("SELECT username FROM users WHERE id = ?", [agentUserId]);
      const agentUsername = agentRes[0]?.username || 'support_agent';

      await db.execute(
        `INSERT INTO audit_events (
           tenant_id, actor_type, actor_username, action, entity_type, entity_id, result, correlation_id
         ) VALUES (?, 'Operator', ?, 'End Support Impersonation', 'SupportSession', ?, 'Success', ?)`,
        [
          targetTenantId,
          agentUsername,
          sessionId,
          crypto.randomUUID()
        ]
      );
    }
  }

  static async cleanupExpiredSessions() {
    const db = await getDb();
    // Support sessions are immutable audit records and cannot be DELETED.
    // Cleanup marks expired sessions where revoked_at is still NULL.
    const expired = await db.query<any>(
      `SELECT id, target_tenant_id, expires_at FROM support_sessions
       WHERE revoked_at IS NULL AND expires_at <= CURRENT_TIMESTAMP`
    );

    for (const sess of expired) {
      try {
        await db.execute(
          `UPDATE support_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL`,
          [sess.expires_at, sess.id]
        );
      } catch (err: unknown) {
        // Idempotent exception handling for concurrent updates
      }
    }
    return expired.length;
  }

  static async grantTenantConsent(tenantId: string, durationHours: number = 2) {
    const db = await getDb();
    const until = new Date(Date.now() + durationHours * 60 * 60 * 1000);
    await db.execute(
      `UPDATE tenants SET support_access_allowed_until = ? WHERE id = ?`,
      [until, tenantId]
    );
    return until;
  }
}
