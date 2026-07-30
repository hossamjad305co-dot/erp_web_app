// src/services/billing-boundary-service.ts
import { Pool } from 'pg';
import crypto from 'crypto';

export interface WebhookInput {
  tenantId: string;
  eventType: string;
  externalEventId: string;
  payloadSafe?: any;
}

export interface ManualOverrideInput {
  tenantId: string;
  code: string;
  overrideType?: 'Entitlement' | 'Quota';
  oldValue?: string;
  newValue?: string;
  hardLimitOverride?: number;
  reason: string;
  authorizedByUserId: number;
  durationDays?: number;
}

export class BillingBoundaryService {
  public async processBillingWebhook(pool: Pool, input: WebhookInput): Promise<any> {
    if (!input.externalEventId) {
      throw new Error('BILLING_ERROR: Missing required externalEventId.');
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SET LOCAL app.bypass_rls = 'true';");

      const idempRes = await client.query('SELECT * FROM billing_events WHERE external_event_id = $1', [input.externalEventId]);
      if (idempRes.rows.length > 0) {
        await client.query('COMMIT;');
        return { event: idempRes.rows[0], replayed: true };
      }

      const eventId = crypto.randomUUID();
      const insRes = await client.query(`
        INSERT INTO billing_events (id, tenant_id, event_type, external_event_id, payload_safe, status)
        VALUES ($1, $2, $3, $4, $5, 'Processed')
        RETURNING *;
      `, [eventId, input.tenantId, input.eventType, input.externalEventId, JSON.stringify(input.payloadSafe || {})]);

      if (input.eventType === 'invoice.payment_succeeded' || input.eventType === 'subscription.renewed') {
        await client.query(`
          UPDATE tenant_subscriptions
          SET status = 'Active', current_period_end = NOW() + INTERVAL '30 days', updated_at = NOW()
          WHERE tenant_id = $1;
        `, [input.tenantId]);
      } else if (input.eventType === 'invoice.payment_failed') {
        await client.query(`
          UPDATE tenant_subscriptions
          SET status = 'GracePeriod', grace_period_start = NOW(), grace_period_end = NOW() + INTERVAL '7 days', updated_at = NOW()
          WHERE tenant_id = $1;
        `, [input.tenantId]);
      }

      await client.query(`
        INSERT INTO security_audit_events (
          tenant_id, user_id, actor_type, actor_username, action, entity_type, entity_id, result, correlation_id, safe_metadata, occurred_at
        ) VALUES ($1, NULL, 'System', 'billing_webhook', 'BillingEventProcessed', 'billing_events', $2, 'Success', gen_random_uuid(), $3, NOW());
      `, [input.tenantId, eventId, JSON.stringify({ externalEventId: input.externalEventId, eventType: input.eventType })]);

      await client.query('COMMIT;');
      return { event: insRes.rows[0], replayed: false };
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }

  public async applyManualOverride(pool: Pool, input: ManualOverrideInput): Promise<any> {
    if (!input.reason) {
      throw new Error('MANUAL_ADMIN_ERROR: Reason is mandatory for manual entitlement/quota overrides.');
    }
    if (!input.authorizedByUserId) {
      throw new Error('MANUAL_ADMIN_ERROR: Authorized platform user ID is mandatory.');
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SET LOCAL app.bypass_rls = 'true';");

      const ovId = crypto.randomUUID();
      const expiryDate = input.durationDays ? new Date(Date.now() + input.durationDays * 24 * 60 * 60 * 1000) : null;

      const insRes = await client.query(`
        INSERT INTO entitlement_overrides (
          id, tenant_id, feature_or_quota_code, override_type, old_value, new_value,
          hard_limit_override, reason, authorized_by_user_id, expiry_date, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'Active')
        RETURNING *;
      `, [
        ovId, input.tenantId, input.code, input.overrideType || 'Quota',
        input.oldValue || null, input.newValue || null, input.hardLimitOverride || null,
        input.reason, input.authorizedByUserId, expiryDate
      ]);

      await client.query(`
        INSERT INTO security_audit_events (
          tenant_id, user_id, actor_type, actor_username, action, entity_type, entity_id, result, correlation_id, safe_metadata, occurred_at
        ) VALUES ($1, $2, 'User', 'platform_admin', 'EntitlementOverrideGranted', 'entitlement_overrides', $3, 'Success', gen_random_uuid(), $4, NOW());
      `, [input.tenantId, input.authorizedByUserId, ovId, JSON.stringify({ code: input.code, hardLimitOverride: input.hardLimitOverride, reason: input.reason })]);

      await client.query('COMMIT;');
      return insRes.rows[0];
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }
}
