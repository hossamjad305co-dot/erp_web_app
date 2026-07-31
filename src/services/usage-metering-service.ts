// src/services/usage-metering-service.ts
import type { Pool } from 'pg';
import crypto from 'crypto';

export interface UsageEventInput {
  tenantId: string;
  legalCompanyId?: number;
  accountingClientId?: number;
  metricCode: string;
  quantity?: number;
  unit?: string;
  idempotencyKey?: string;
  eventSource?: string;
  sourceRecordId?: string;
  correlationId?: string;
}

export class UsageMeteringService {
  public async recordUsageEvent(pool: Pool, input: UsageEventInput): Promise<any> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SET LOCAL app.bypass_rls = 'true';");

      if (input.idempotencyKey) {
        const idempRes = await client.query('SELECT * FROM usage_events WHERE idempotency_key = $1', [input.idempotencyKey]);
        if (idempRes.rows.length > 0) {
          await client.query('COMMIT;');
          const err: any = new Error('IDEMPOTENCY_DUPLICATE: Duplicate idempotency key');
          err.errorCode = 'IDEMPOTENCY_DUPLICATE';
          throw err;
        }
      }

      const eventId = crypto.randomUUID();
      const qty = input.quantity || 1.0;

      const insRes = await client.query(`
        INSERT INTO usage_events (
          id, tenant_id, legal_company_id, accounting_client_id, metric_code,
          quantity, unit, idempotency_key, event_source, source_record_id, correlation_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING *;
      `, [
        eventId, input.tenantId, input.legalCompanyId || null, input.accountingClientId || null,
        input.metricCode, qty, input.unit || 'COUNT', input.idempotencyKey || null,
        input.eventSource || 'API', input.sourceRecordId || null, input.correlationId || null
      ]);

      const now = new Date();
      const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

      await client.query(`
        INSERT INTO usage_counters (tenant_id, metric_code, period_start, period_end, current_usage)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (tenant_id, metric_code, period_start) DO UPDATE SET
          current_usage = usage_counters.current_usage + EXCLUDED.current_usage,
          last_reconciled_at = NOW();
      `, [input.tenantId, input.metricCode, periodStart, periodEnd, qty]);

      await client.query('COMMIT;');
      return insRes.rows[0];
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }

  public async reconcileUsageCounter(pool: Pool, tenantId: string, metricCode: string): Promise<any> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SET LOCAL app.bypass_rls = 'true';");

      const now = new Date();
      const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);

      const cntRes = await client.query(`
        SELECT current_usage FROM usage_counters
        WHERE tenant_id = $1 AND metric_code = $2 AND period_start = $3;
      `, [tenantId, metricCode, periodStart]);
      const expectedCounterVal = cntRes.rows.length > 0 ? parseFloat(cntRes.rows[0].current_usage) : 0;

      let actualSourceVal = 0;
      if (metricCode === 'active_users') {
        const uRes = await client.query('SELECT COUNT(*)::bigint as count FROM tenant_memberships WHERE tenant_id = $1 AND status = \'Active\'', [tenantId]);
        actualSourceVal = parseInt(uRes.rows[0].count, 10);
      } else if (metricCode === 'legal_companies') {
        const lcRes = await client.query('SELECT COUNT(*)::bigint as count FROM legal_companies WHERE tenant_id = $1', [tenantId]);
        actualSourceVal = parseInt(lcRes.rows[0].count, 10);
      } else if (metricCode === 'storage_bytes') {
        const docRes = await client.query('SELECT COALESCE(SUM(file_size), 0)::bigint as sum FROM documents WHERE tenant_id = $1 AND status != \'Deleted\'', [tenantId]);
        actualSourceVal = parseInt(docRes.rows[0].sum, 10);
      } else {
        const evRes = await client.query(`
          SELECT COALESCE(SUM(quantity), 0)::numeric as sum FROM usage_events
          WHERE tenant_id = $1 AND metric_code = $2;
        `, [tenantId, metricCode]);
        actualSourceVal = parseFloat(evRes.rows[0].sum);
      }

      const discrepancy = Math.abs(expectedCounterVal - actualSourceVal);
      let correctionApplied = false;

      if (discrepancy > 0.0001) {
        correctionApplied = true;
        const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
        await client.query(`
          INSERT INTO usage_counters (tenant_id, metric_code, period_start, period_end, current_usage, last_reconciled_at)
          VALUES ($1, $2, $3, $4, $5, NOW())
          ON CONFLICT (tenant_id, metric_code, period_start) DO UPDATE SET
            current_usage = EXCLUDED.current_usage,
            last_reconciled_at = NOW();
        `, [tenantId, metricCode, periodStart, periodEnd, actualSourceVal]);
      }

      const recRes = await client.query(`
        INSERT INTO usage_reconciliation_runs (
          tenant_id, metric_code, expected_counter_val, actual_source_val, discrepancy, correction_applied
        ) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *;
      `, [tenantId, metricCode, expectedCounterVal, actualSourceVal, discrepancy, correctionApplied]);

      await client.query('COMMIT;');
      return recRes.rows[0];
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }

  public async recordEvent(pool: Pool, arg1: any, arg2?: any, arg3?: any, arg4?: any, arg5?: any): Promise<any> {
    if (typeof arg1 === 'object' && arg1 !== null && arg1.tenantId) {
      return this.recordUsageEvent(pool, arg1);
    }
    const input: UsageEventInput = {
      tenantId: arg1,
      metricCode: arg2,
      quantity: typeof arg3 === 'number' ? arg3 : 1.0,
      idempotencyKey: typeof arg4 === 'string' ? arg4 : undefined
    };
    return this.recordUsageEvent(pool, input);
  }

  public async aggregateCounters(pool: Pool, tenantId: string, metricCode: string): Promise<void> {
    // Usage counters are updated in real-time on recordEvent
  }

  public async getCounter(pool: Pool, tenantId: string, metricCode: string): Promise<number> {
    const res = await pool.query('SELECT current_usage FROM usage_counters WHERE tenant_id = $1 AND metric_code = $2 ORDER BY period_start DESC LIMIT 1', [tenantId, metricCode]);
    return res.rows.length > 0 ? parseFloat(res.rows[0].current_usage) : 0;
  }

  public async runReconciliation(pool: Pool, tenantId: string, metricCode: string): Promise<any> {
    return this.reconcileUsageCounter(pool, tenantId, metricCode);
  }
}
