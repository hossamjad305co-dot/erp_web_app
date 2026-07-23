// src/services/security-outbox-worker.ts
// Phase 8 Security Audit Worker & Outbox Delivery Engine

import { Client } from 'pg';

export interface OutboxProcessSummary {
  claimedCount: number;
  processedCount: number;
  failedCount: number;
}

export class SecurityOutboxWorker {
  /**
   * Processes a batch of pending security outbox events atomically using a dedicated connection.
   */
  static async processBatch(workerId: string = 'worker-node-1', batchSize: number = 50): Promise<OutboxProcessSummary> {
    const connectionString = process.env.DATABASE_URL ? process.env.DATABASE_URL.replace(/\?sslmode=require$/, '') : undefined;
    const client = new Client({
      connectionString,
      ssl: { rejectUnauthorized: false }
    });
    await client.connect();

    let claimedCount = 0;
    let processedCount = 0;
    let failedCount = 0;

    try {
      await client.query('BEGIN;');

      // Claim pending, retryable failed, or stale processing rows with lease recovery
      const claimRes = await client.query(
        `UPDATE public.security_event_outbox
         SET status = 'PROCESSING', 
             locked_at = CURRENT_TIMESTAMP, 
             locked_by = $1, 
             attempt_count = attempt_count + 1
         WHERE id IN (
           SELECT id FROM public.security_event_outbox
           WHERE (
             status = 'PENDING' 
             OR status = 'FAILED'
             OR (status = 'PROCESSING' AND locked_at < CURRENT_TIMESTAMP - INTERVAL '5 minutes')
           )
           AND (next_attempt_at IS NULL OR next_attempt_at <= CURRENT_TIMESTAMP)
           ORDER BY id ASC
           FOR UPDATE SKIP LOCKED
           LIMIT $2
         )
         RETURNING *;`,
        [workerId, batchSize]
      );

      claimedCount = claimRes.rows.length;

      for (const row of claimRes.rows) {
        await client.query('SAVEPOINT outbox_sp;');
        try {
          const metaStr = typeof row.redacted_metadata === 'string' ? row.redacted_metadata : JSON.stringify(row.redacted_metadata || {});

          // Deliver idempotently to immutable audit_events
          await client.query(
            `INSERT INTO public.audit_events (
               event_id, tenant_id, legal_company_id, actor_type, actor_username, action, entity_type, entity_id, result, correlation_id, safe_metadata
             ) VALUES ($1, $2, $3, 'SystemWorker', 'security_outbox_worker', $4, 'SECURITY_OUTBOX', $5, 'Success', gen_random_uuid(), $6::jsonb)
             ON CONFLICT (event_id) DO NOTHING;`,
            [
              row.event_id,
              row.tenant_id,
              row.legal_company_id,
              row.event_type,
              String(row.id),
              metaStr
            ]
          );

          // Mark PROCESSED
          await client.query(
            `UPDATE public.security_event_outbox
             SET status = 'PROCESSED', processed_at = CURRENT_TIMESTAMP
             WHERE id = $1;`,
            [row.id]
          );

          await client.query('RELEASE SAVEPOINT outbox_sp;');
          processedCount++;
        } catch (err: any) {
          await client.query('ROLLBACK TO SAVEPOINT outbox_sp;').catch(() => {});
          failedCount++;
          const nextAttempt = new Date(Date.now() + Math.min(row.attempt_count * 5, 60) * 1000).toISOString();
          const newStatus = row.attempt_count >= 5 ? 'DEAD_LETTER' : 'FAILED';

          await client.query(
            `UPDATE public.security_event_outbox
             SET status = $1, last_error = $2, next_attempt_at = $3
             WHERE id = $4;`,
            [newStatus, err.message, nextAttempt, row.id]
          );
        }
      }

      await client.query('COMMIT;');
    } catch (err) {
      await client.query('ROLLBACK;').catch(() => {});
      throw err;
    } finally {
      await client.end();
    }

    return { claimedCount, processedCount, failedCount };
  }
}
