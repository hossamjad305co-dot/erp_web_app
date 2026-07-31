// src/services/subscription-lifecycle-service.ts
import type { Pool, PoolClient } from 'pg';
import crypto from 'crypto';

export interface CreateSubscriptionInput {
  tenantId: string;
  planCode: string;
  planVersionId?: string;
  performedByUserId?: number;
}

export class SubscriptionLifecycleService {
  public static VALID_STATES = ['Pending', 'Trial', 'Active', 'GracePeriod', 'Suspended', 'Cancelled', 'Expired'];

  public static VALID_TRANSITIONS: Record<string, string[]> = {
    Pending: ['Trial', 'Active', 'Cancelled'],
    Trial: ['Active', 'GracePeriod', 'Expired', 'Suspended', 'Cancelled'],
    Active: ['GracePeriod', 'Suspended', 'Cancelled', 'Active'],
    GracePeriod: ['Active', 'Suspended', 'Expired', 'Cancelled'],
    Suspended: ['Active', 'Cancelled', 'Expired'],
    Cancelled: ['Active'],
    Expired: ['Active', 'Trial']
  };

  public async createTenantSubscription(pool: Pool, input: CreateSubscriptionInput): Promise<any> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SET LOCAL app.bypass_rls = 'true';");

      const existingSub = await client.query('SELECT status FROM tenant_subscriptions WHERE tenant_id = $1', [input.tenantId]);
      const initialStatus = input.planCode === 'TRIAL' ? 'Trial' : 'Active';

      if (existingSub.rows.length > 0) {
        const fromState = existingSub.rows[0].status;
        const allowed = SubscriptionLifecycleService.VALID_TRANSITIONS[fromState] || [];
        if (!allowed.includes(initialStatus)) {
          throw new Error(`INVALID_TRANSITION: Cannot transition subscription from ${fromState} to ${initialStatus}.`);
        }
      }

      const planRes = await client.query(`
        SELECT p.id as plan_id, v.id as plan_version_id, v.trial_period_days
        FROM subscription_plans p
        JOIN subscription_plan_versions v ON p.id = v.plan_id
        WHERE p.code = $1 ORDER BY v.version_number DESC LIMIT 1;
      `, [input.planCode || 'TRIAL']);

      if (planRes.rows.length === 0) {
        throw new Error(`SUBSCRIPTION_ERROR: Plan ${input.planCode} not found.`);
      }

      const plan = planRes.rows[0];
      const versionId = input.planVersionId || plan.plan_version_id;
      const now = new Date();
      const trialEnd = new Date(now.getTime() + (plan.trial_period_days || 14) * 24 * 60 * 60 * 1000);

      const subId = crypto.randomUUID();

      const insSub = await client.query(`
        INSERT INTO tenant_subscriptions (
          id, tenant_id, plan_id, plan_version_id, status,
          current_period_start, current_period_end, trial_start, trial_end
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (tenant_id) DO UPDATE SET
          plan_id = EXCLUDED.plan_id,
          plan_version_id = EXCLUDED.plan_version_id,
          status = EXCLUDED.status,
          current_period_start = EXCLUDED.current_period_start,
          current_period_end = EXCLUDED.current_period_end,
          trial_start = EXCLUDED.trial_start,
          trial_end = EXCLUDED.trial_end,
          updated_at = NOW()
        RETURNING *;
      `, [
        subId, input.tenantId, plan.plan_id, versionId, initialStatus,
        now, trialEnd, now, trialEnd
      ]);

      const sub = insSub.rows[0];

      await client.query(`
        INSERT INTO subscription_history (tenant_id, subscription_id, from_status, to_status, reason, performed_by)
        VALUES ($1, $2, NULL, $3, $4, $5);
      `, [input.tenantId, sub.id, initialStatus, 'Initial subscription provisioning', input.performedByUserId || null]);

      await client.query('COMMIT;');
      return sub;
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }

  public async transitionSubscriptionState(pool: Pool, tenantId: string, toState: string, reason?: string, performedByUserId?: number): Promise<any> {
    if (!SubscriptionLifecycleService.VALID_STATES.includes(toState)) {
      throw new Error(`INVALID_TRANSITION: Target state ${toState} is invalid.`);
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SET LOCAL app.bypass_rls = 'true';");

      const subRes = await client.query('SELECT * FROM tenant_subscriptions WHERE tenant_id = $1', [tenantId]);
      if (subRes.rows.length === 0) {
        throw new Error(`SUBSCRIPTION_ERROR: Tenant ${tenantId} subscription not found.`);
      }

      const sub = subRes.rows[0];
      const fromState = sub.status;

      const allowed = SubscriptionLifecycleService.VALID_TRANSITIONS[fromState] || [];
      if (!allowed.includes(toState)) {
        throw new Error(`INVALID_TRANSITION: Cannot transition subscription from ${fromState} to ${toState}.`);
      }

      let extraUpdate = '';
      const params: any[] = [toState, tenantId];

      if (toState === 'Suspended') {
        extraUpdate = ', suspended_at = NOW(), suspension_reason = $3';
        params.push(reason || 'Administrative suspension');
      } else if (toState === 'Cancelled') {
        extraUpdate = ', cancelled_at = NOW(), cancellation_requested_at = NOW()';
      } else if (toState === 'GracePeriod') {
        extraUpdate = ', grace_period_start = NOW(), grace_period_end = NOW() + INTERVAL \'7 days\'';
      }

      const updRes = await client.query(`
        UPDATE tenant_subscriptions
        SET status = $1, updated_at = NOW() ${extraUpdate}
        WHERE tenant_id = $2 RETURNING *;
      `, params);

      await client.query(`
        INSERT INTO subscription_history (tenant_id, subscription_id, from_status, to_status, reason, performed_by)
        VALUES ($1, $2, $3, $4, $5, $6);
      `, [tenantId, sub.id, fromState, toState, reason || null, performedByUserId || null]);

      await client.query('COMMIT;');
      return updRes.rows[0];
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }

  public async getSubscriptionStatus(pool: Pool, tenantId: string): Promise<any> {
    const res = await pool.query('SELECT * FROM tenant_subscriptions WHERE tenant_id = $1', [tenantId]);
    if (res.rows.length === 0) return null;
    const sub = res.rows[0];

    const now = new Date();
    if (sub.status === 'Trial' && sub.trial_end && new Date(sub.trial_end) < now) {
      return { ...sub, isExpired: true, effectiveStatus: 'Expired' };
    }
    if (sub.status === 'Suspended') {
      return { ...sub, isSuspended: true, effectiveStatus: 'Suspended' };
    }
    return { ...sub, isExpired: false, effectiveStatus: sub.status };
  }

  public async startTrial(pool: Pool, tenantId: string, versionId?: string): Promise<any> {
    return this.createTenantSubscription(pool, { tenantId, planCode: 'TRIAL', planVersionId: versionId });
  }

  public async activateSubscription(pool: Pool, tenantId: string): Promise<any> {
    return this.transitionSubscriptionState(pool, tenantId, 'Active', 'Subscription activation');
  }

  public async enterGracePeriod(pool: Pool, tenantId: string): Promise<any> {
    return this.transitionSubscriptionState(pool, tenantId, 'GracePeriod', 'Entering grace period');
  }

  public async suspendSubscription(pool: Pool, tenantId: string, reason?: string): Promise<any> {
    return this.transitionSubscriptionState(pool, tenantId, 'Suspended', reason || 'Administrative suspension');
  }

  public async reactivateSubscription(pool: Pool, tenantId: string): Promise<any> {
    return this.transitionSubscriptionState(pool, tenantId, 'Active', 'Reactivation');
  }

  public async cancelSubscription(pool: Pool, tenantId: string, reason?: string): Promise<any> {
    return this.transitionSubscriptionState(pool, tenantId, 'Cancelled', reason || 'User cancellation');
  }

  public async getTenantSubscription(pool: Pool, tenantId: string): Promise<any> {
    return this.getSubscriptionStatus(pool, tenantId);
  }
}
