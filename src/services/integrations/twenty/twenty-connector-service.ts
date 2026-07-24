// src/services/integrations/twenty/twenty-connector-service.ts
import crypto from 'crypto';
import { Pool, PoolClient } from 'pg';

export interface TwentyWebhookPayload {
  eventId: string;
  eventType: string;
  workspaceId: string;
  data: Record<string, any>;
  timestamp: number;
}

export class TwentyConnectorService {
  constructor(private pool: Pool) {}

  verifyWebhookSignature(rawBody: string, signature: string, secret: string): boolean {
    if (!signature || !secret) return false;
    const computed = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const sigBuf = Buffer.from(signature);
    const compBuf = Buffer.from(computed);
    if (sigBuf.length !== compBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, compBuf);
  }

  async processIncomingWebhook(tenantId: string, payload: TwentyWebhookPayload, signature: string, secret: string): Promise<{ status: string; duplicate: boolean }> {
    const db = await this.pool.connect();
    try {
      await db.query('BEGIN');

      const isVerified = this.verifyWebhookSignature(JSON.stringify(payload), signature, secret);
      if (!isVerified) {
        throw new Error('Invalid Twenty webhook signature');
      }

      // Deduplication check
      const sigHash = crypto.createHash('sha256').update(signature).digest('hex');
      const dupCheck = await db.query(
        'SELECT id FROM twenty_webhook_events WHERE tenant_id = $1 AND event_id = $2 FOR UPDATE',
        [tenantId, payload.eventId]
      );

      if (dupCheck.rows.length > 0) {
        await db.query('COMMIT');
        return { status: 'Duplicate', duplicate: true };
      }

      await db.query(
        `INSERT INTO twenty_webhook_events (tenant_id, event_id, event_type, payload, signature_hash, processed_at, status)
         VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP, 'Processed')`,
        [tenantId, payload.eventId, payload.eventType, JSON.stringify(payload), sigHash]
      );

      await db.query('COMMIT');
      return { status: 'Processed', duplicate: false };
    } catch (err) {
      await db.query('ROLLBACK');
      throw err;
    } finally {
      db.release();
    }
  }

  async enqueueOutboxEvent(tenantId: string, eventType: string, payload: Record<string, any>, correlationId: string, client?: PoolClient): Promise<string> {
    const executor = client || this.pool;
    const res = await executor.query(
      `INSERT INTO twenty_outbox (tenant_id, event_type, payload, correlation_id, status)
       VALUES ($1, $2, $3, $4, 'Pending')
       RETURNING id`,
      [tenantId, eventType, JSON.stringify(payload), correlationId]
    );
    return res.rows[0].id;
  }
}
