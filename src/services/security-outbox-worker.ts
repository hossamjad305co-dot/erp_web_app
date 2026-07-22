// src/services/security-outbox-worker.ts
// Phase 8 Security Audit Worker & Outbox Delivery Engine

import { getClient } from './db/postgres-service';

export interface OutboxProcessSummary {
  claimedCount: number;
  processedCount: number;
  failedCount: number;
}

export class SecurityOutboxWorker {
  /**
   * Processes a batch of pending security outbox events atomically.
   */
  static async processBatch(workerId: string = 'worker-node-1', batchSize: number = 50): Promise<OutboxProcessSummary> {
    const client = await getClient();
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
           AND next_attempt_at <= CURRENT_TIMESTAMP
           ORDER BY id ASC
           FOR UPDATE SKIP LOCKED
           LIMIT $2
         )
         RETURNING *;`,
        [workerId, batchSize]
      );

      claimedCount = claimRes.rows.length;

      for (const row of claimRes.rows) {
        try {
          // Deliver idempotently to immutable audit_events
          await client.query(
            `INSERT INTO public.audit_events (
               event_id, tenant_id, legal_company_id, actor_type, actor_username, action, entity_type, entity_id, result, correlation_id, safe_metadata
             ) VALUES ($1, $2, $3, 'SystemWorker', 'security_outbox_worker', $4, 'SECURITY_OUTBOX', $5, 'Success', gen_random_uuid(), $6)
             ON CONFLICT (event_id) DO NOTHING;`,
            [
              row.event_id,
              row.tenant_id,
              row.legal_company_id,
              row.event_type,
              String(row.id),
              row.redacted_metadata
            ]
          );

          // Mark PROCESSED
          await client.query(
            `UPDATE public.security_event_outbox 
             SET status = 'PROCESSED', processed_at = CURRENT_TIMESTAMP, locked_at = NULL, locked_by = NULL
             WHERE id = $1;`,
            [row.id]
          );

          processedCount++;
        } catch (err: any) {
          failedCount++;
          const nextAttempt = new Date(Date.now() + Math.pow(2, row.attempt_count) * 1000);
          const newStatus = row.attempt_count >= 5 ? 'DEAD_LETTER' : 'FAILED';

          await client.query(
            `UPDATE public.security_event_outbox 
             SET status = $1, last_error = $2, next_attempt_at = $3, locked_at = NULL, locked_by = NULL
             WHERE id = $4;`,
            [newStatus, err.message || 'Processing failure', nextAttempt, row.id]
          );
        }
      }

      await client.query('COMMIT;');
      return { claimedCount, processedCount, failedCount };
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }
}
