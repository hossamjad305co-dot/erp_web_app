// src/services/audit-service.ts
import { getDb } from './db';
import { getActiveContext } from './context-store';

export interface AuditLogParams {
  action: string;
  entityType: string;
  entityId: string;
  result: 'Success' | 'Failure' | 'Denied';
  denialReasonCode?: string;
  metadata?: Record<string, any>;
  correlationId?: string;
  requestId?: string;
  sourceIp?: string;
  userAgent?: string;
}

/**
 * Sanitizes sensitive key-values from audit log metadata to prevent leakages of credentials,
 * banking details, salaries, or cookies.
 */
export function sanitizeMetadata(data: Record<string, any> | undefined): Record<string, any> {
  if (!data) return {};

  const sensitiveKeys = [
    'password', 'passwd', 'token', 'jwt', 'secret', 'cookie', 'session',
    'auth', 'authorization', 'key', 'database_url', 'db_url', 'salary',
    'bank_account', 'credit_card', 'payload', 'body', 'card_number'
  ];

  const sanitized: Record<string, any> = {};

  for (const [k, v] of Object.entries(data)) {
    const lowerKey = k.toLowerCase();
    const isSensitive = sensitiveKeys.some(sk => lowerKey.includes(sk));

    if (isSensitive) {
      sanitized[k] = '[REDACTED / تم الحجب]';
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      sanitized[k] = sanitizeMetadata(v);
    } else {
      sanitized[k] = v;
    }
  }

  return sanitized;
}

/**
 * Inserts a record into the immutable audit_events ledger.
 */
export async function logAuditEvent(params: AuditLogParams): Promise<string> {
  const db = await getDb();
  const context = getActiveContext();

  if (!context) {
    throw new Error('Database tenant context is missing. Cannot write audit log.');
  }

  const tenantId = context.tenantId;
  const companyId = context.companyId ? Number(context.companyId) : null;
  const branchId = context.branchId ? Number(context.branchId) : null;
  const userId = context.userId ? Number(context.userId) : null;

  // Resolve current username from DB or fallback
  let username = 'System';
  if (userId) {
    const userRows = await db.query<any>('SELECT username FROM users WHERE id = ?', [userId]);
    if (userRows.length > 0) {
      username = userRows[0].username;
    }
  }
  const actorType = userId ? 'User' : 'System';

  const correlationId = params.correlationId || crypto.randomUUID();
  const sanitizedMeta = sanitizeMetadata(params.metadata);

  const query = `
    INSERT INTO audit_events (
      tenant_id, legal_company_id, branch_id, user_id,
      actor_type, actor_username, action, entity_type, entity_id,
      result, denial_reason_code, request_id, correlation_id,
      source_ip, user_agent, safe_metadata
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb)
    RETURNING event_id;
  `;

  const values = [
    tenantId,
    companyId,
    branchId,
    userId,
    actorType,
    username,
    params.action,
    params.entityType,
    params.entityId,
    params.result,
    params.denialReasonCode || null,
    params.requestId ? params.requestId : null,
    correlationId,
    params.sourceIp || null,
    params.userAgent || null,
    JSON.stringify(sanitizedMeta)
  ];

  const result = await db.execute(query, values);
  return String(result.lastID);
}
