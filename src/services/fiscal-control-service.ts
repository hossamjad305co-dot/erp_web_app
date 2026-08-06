// src/services/fiscal-control-service.ts
import { PoolClient } from 'pg';

export class FiscalControlService {
  /**
   * Creates a fiscal year with strict date range & overlap validation.
   */
  static async createFiscalYear(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    fiscalCode: string,
    startDate: Date | string,
    endDate: Date | string,
    isDefault: boolean = false
  ) {
    const sDate = new Date(startDate);
    const eDate = new Date(endDate);

    if (isNaN(sDate.getTime()) || isNaN(eDate.getTime()) || sDate >= eDate) {
      throw new Error(`INVALID_DATE_RANGE: Fiscal year start date must precede end date.`);
    }

    // Check overlap
    const overlapRes = await client.query(
      `SELECT id FROM fiscal_years
       WHERE tenant_id = $1 AND legal_company_id = $2
         AND status != 'Archived'
         AND (start_date, end_date) OVERLAPS ($3::date, $4::date)`,
      [tenantId, legalCompanyId, sDate.toISOString().split('T')[0], eDate.toISOString().split('T')[0]]
    );

    if (overlapRes.rows.length > 0) {
      throw new Error(`FISCAL_YEAR_OVERLAP: Fiscal year dates overlap with an existing fiscal year.`);
    }

    const res = await client.query(
      `INSERT INTO fiscal_years (tenant_id, legal_company_id, fiscal_code, start_date, end_date, status, is_default)
       VALUES ($1, $2, $3, $4, $5, 'Draft', $6)
       RETURNING id, tenant_id, legal_company_id, fiscal_code, start_date, end_date, status, is_default`,
      [tenantId, legalCompanyId, fiscalCode, sDate.toISOString().split('T')[0], eDate.toISOString().split('T')[0], isDefault]
    );

    const fy = res.rows[0];
    await this.generatePeriods(client, tenantId, legalCompanyId, fy.id, sDate, eDate);

    return fy;
  }

  /**
   * Generates 12 monthly accounting periods + 1 closing period.
   */
  static async generatePeriods(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    fiscalYearId: number,
    startDate: Date,
    endDate: Date
  ) {
    const periodMonths = 12;
    for (let i = 1; i <= periodMonths; i++) {
      const pStart = new Date(startDate);
      pStart.setMonth(pStart.getMonth() + (i - 1));
      const pEnd = new Date(pStart);
      pEnd.setMonth(pEnd.getMonth() + 1);
      pEnd.setDate(pEnd.getDate() - 1);
      if (pEnd > endDate) {
        pEnd.setTime(endDate.getTime());
      }

      await client.query(
        `INSERT INTO accounting_periods (
          tenant_id, legal_company_id, fiscal_year_id, period_number, name_ar, name_en,
          start_date, end_date, status, is_closing_period
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Open', false)
        ON CONFLICT DO NOTHING`,
        [
          tenantId,
          legalCompanyId,
          fiscalYearId,
          i,
          `الفترة ${i}`,
          `Period ${i}`,
          pStart.toISOString().split('T')[0],
          pEnd.toISOString().split('T')[0]
        ]
      );
    }

    // Period 13: Closing Period
    await client.query(
      `INSERT INTO accounting_periods (
        tenant_id, legal_company_id, fiscal_year_id, period_number, name_ar, name_en,
        start_date, end_date, status, is_closing_period
      ) VALUES ($1, $2, $3, 13, 'فترة الإقفال', 'Closing Period', $4, $4, 'Open', true)
      ON CONFLICT DO NOTHING`,
      [tenantId, legalCompanyId, fiscalYearId, endDate.toISOString().split('T')[0]]
    );
  }

  /**
   * Validates if a date falls in an open period.
   */
  static async validatePostingDate(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    postingDate: Date | string
  ) {
    const pDate = new Date(postingDate).toISOString().split('T')[0];

    const periodRes = await client.query(
      `SELECT ap.id, ap.period_number, ap.status, fy.status as fy_status
       FROM accounting_periods ap
       JOIN fiscal_years fy ON fy.id = ap.fiscal_year_id
       WHERE ap.tenant_id = $1 AND ap.legal_company_id = $2
         AND $3::date BETWEEN ap.start_date AND ap.end_date
         AND ap.is_closing_period = false`,
      [tenantId, legalCompanyId, pDate]
    );

    if (periodRes.rows.length === 0) {
      throw new Error(`FISCAL_PERIOD_NOT_FOUND: No accounting period found for date '${pDate}'.`);
    }

    const period = periodRes.rows[0];
    if (period.status !== 'Open' && period.status !== 'Reopened') {
      throw new Error(`FISCAL_PERIOD_CLOSED: Posting date '${pDate}' falls within a ${period.status} period (Period ${period.period_number}).`);
    }

    return { valid: true, periodId: period.id, periodNumber: period.period_number };
  }

  /**
   * Updates period status (Locking / Reopening). Reopening requires reason and audit logging.
   */
  static async setPeriodStatus(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    periodId: number,
    newStatus: 'Open' | 'SoftClosed' | 'HardClosed' | 'Reopened',
    userId: string,
    reopenReason?: string
  ) {
    if (newStatus === 'Reopened' && (!reopenReason || reopenReason.trim().length === 0)) {
      throw new Error(`FISCAL_REOPEN_NOT_AUTHORIZED: Reopening a period requires an explicit audit reason.`);
    }

    const currentRes = await client.query(
      `SELECT status FROM accounting_periods WHERE id = $1 AND tenant_id = $2 AND legal_company_id = $3`,
      [periodId, tenantId, legalCompanyId]
    );

    if (currentRes.rows.length === 0) {
      throw new Error(`FISCAL_PERIOD_NOT_FOUND: Accounting period '${periodId}' not found.`);
    }

    const res = await client.query(
      `UPDATE accounting_periods
       SET status = $1::text,
           locked_at = CASE WHEN $1::text IN ('SoftClosed', 'HardClosed') THEN CURRENT_TIMESTAMP ELSE locked_at END,
           locked_by_user_id = CASE WHEN $1::text IN ('SoftClosed', 'HardClosed') THEN $4::uuid ELSE locked_by_user_id END,
           reopened_at = CASE WHEN $1::text = 'Reopened' THEN CURRENT_TIMESTAMP ELSE reopened_at END,
           reopened_by_user_id = CASE WHEN $1::text = 'Reopened' THEN $4::uuid ELSE reopened_by_user_id END,
           reopen_reason = CASE WHEN $1::text = 'Reopened' THEN $5::text ELSE reopen_reason END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2 AND tenant_id = $3 AND legal_company_id = $6
       RETURNING id, period_number, status, locked_at, reopened_at, reopen_reason`,
      [newStatus, periodId, tenantId, userId, reopenReason || null, legalCompanyId]
    );

    // Audit event for reopening
    if (newStatus === 'Reopened') {
      await client.query(
        `INSERT INTO security_audit_events (
          tenant_id, legal_company_id, user_id, actor_type, actor_username, action, entity_type, entity_id, result, correlation_id, safe_metadata
         ) VALUES (
          $1, $2, 1, 'User', 'system', 'FISCAL_PERIOD_REOPENED', 'accounting_periods', $3::text, 'Success', gen_random_uuid(), $4::jsonb
         )`,
        [
          tenantId,
          legalCompanyId,
          String(periodId),
          JSON.stringify({ periodId, newStatus, reopenReason })
        ]
      );
    }

    return res.rows[0];
  }
}
