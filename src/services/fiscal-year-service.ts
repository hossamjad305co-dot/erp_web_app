// src/services/fiscal-year-service.ts
// Canonical Fiscal Control & Posting Date Guard Service for Phase 7 Foundation.

import { getDb } from './db';
import { logAuditEvent } from './audit-service';

export interface FiscalYear {
  id: number;
  tenantId: string;
  legalCompanyId: number;
  fiscalCode: string;
  startDate: Date;
  endDate: Date;
  status: string;
  isDefault: boolean;
  isClosed?: boolean;
}

export interface FiscalPeriod {
  id: number;
  tenantId: string;
  legalCompanyId: number;
  fiscalYearId: number;
  periodNumber: number;
  periodName: string;
  startDate: string;
  endDate: string;
  status: 'Open' | 'SoftLocked' | 'Closed';
  closedAt?: string | null;
  closedBy?: string | null;
}

export async function getFiscalYearById(id: number): Promise<FiscalYear | null> {
  const db = await getDb();
  const rows = await db.query<any>(
    `SELECT id, tenant_id as "tenantId", legal_company_id as "legalCompanyId", fiscal_code as "fiscalCode",
            start_date as "startDate", end_date as "endDate", status, is_default as "isDefault", is_closed as "isClosed"
     FROM fiscal_years WHERE id = ?`,
    [id]
  );
  return rows[0] || null;
}

export interface CreatePeriodInput {
  periodNumber: number;
  periodName: string;
  startDate: string;
  endDate: string;
}

/**
 * Creates an explicit custom fiscal period with date overlap validation.
 */
export async function createFiscalPeriod(
  context: { tenantId: string; companyId: number; userId: string | number; username: string },
  fiscalYearId: number,
  input: CreatePeriodInput
): Promise<FiscalPeriod> {
  const db = await getDb();
  if (input.startDate > input.endDate) {
    throw new Error('INVALID_DATE_RANGE: end_date must be greater than or equal to start_date.');
  }

  const overlap = await db.query<any>(
    `SELECT id FROM fiscal_periods
     WHERE tenant_id = ? AND legal_company_id = ?
       AND start_date <= ? AND end_date >= ?`,
    [context.tenantId, context.companyId, input.endDate, input.startDate]
  );
  if (overlap.length > 0) {
    throw new Error(`FISCAL_PERIOD_OVERLAP: Period date range [${input.startDate}, ${input.endDate}] overlaps with an existing period.`);
  }

  const res = await db.query<any>(
    `INSERT INTO fiscal_periods (
      tenant_id, legal_company_id, fiscal_year_id, period_number, period_name, start_date, end_date, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Open')
    RETURNING id, period_number as "periodNumber", period_name as "periodName", start_date as "startDate", end_date as "endDate", status`,
    [context.tenantId, context.companyId, fiscalYearId, input.periodNumber, input.periodName, input.startDate, input.endDate]
  );
  return res[0];
}

/**
 * Generates configurable fiscal periods (e.g. 12 monthly, 4-4-5, 13-period, or custom periods) for a fiscal year.
 */
export async function generateFiscalPeriods(
  context: { tenantId: string; companyId: number; userId: string | number; username: string },
  fiscalYearId: number,
  periodCount: number = 12,
  templatePattern: 'CalendarMonth' | '4-4-5' | '13-Period' | 'Custom' = 'CalendarMonth'
): Promise<FiscalPeriod[]> {
  const fy = await getFiscalYearById(fiscalYearId);
  if (!fy) {
    throw new Error('FISCAL_YEAR_NOT_FOUND: Fiscal year does not exist.');
  }

  const db = await getDb();
  const rawDate = fy.startDate as any;
  const dateStr = typeof rawDate === 'string'
    ? rawDate.split('T')[0]
    : (rawDate instanceof Date
        ? `${rawDate.getFullYear()}-${String(rawDate.getMonth() + 1).padStart(2, '0')}-${String(rawDate.getDate()).padStart(2, '0')}`
        : String(rawDate).split('T')[0]);
  const [startY, startM, startD] = dateStr.split('-').map(Number);
  const start = new Date(Date.UTC(startY, startM - 1, startD));
  const periods: FiscalPeriod[] = [];

  if (templatePattern === '4-4-5') {
    let cur = new Date(start);
    const weeksPattern = [4, 4, 5, 4, 4, 5, 4, 4, 5, 4, 4, 5];
    for (let i = 1; i <= Math.min(periodCount, 12); i++) {
      const pStart = new Date(cur);
      const weeks = weeksPattern[i - 1] || 4;
      const pEnd = new Date(cur.getTime() + (weeks * 7 - 1) * 86400000);
      cur = new Date(pEnd.getTime() + 86400000);

      const pStartStr = pStart.toISOString().split('T')[0];
      const pEndStr = pEnd.toISOString().split('T')[0];
      const pName = `Period ${i} (4-4-5 P${i})`;

      const res = await db.query<any>(
        `INSERT INTO fiscal_periods (
          tenant_id, legal_company_id, fiscal_year_id, period_number, period_name, start_date, end_date, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Open')
        ON CONFLICT (tenant_id, legal_company_id, fiscal_year_id, period_number)
        DO UPDATE SET period_name = EXCLUDED.period_name, start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date
        RETURNING id, period_number as "periodNumber", period_name as "periodName", start_date as "startDate", end_date as "endDate", status`,
        [context.tenantId, context.companyId, fiscalYearId, i, pName, pStartStr, pEndStr]
      );
      periods.push(res[0]);
    }
  } else if (templatePattern === '13-Period') {
    let cur = new Date(start);
    for (let i = 1; i <= Math.min(periodCount, 13); i++) {
      const pStart = new Date(cur);
      const days = i === 13 ? 29 : 28;
      const pEnd = new Date(cur.getTime() + (days - 1) * 86400000);
      cur = new Date(pEnd.getTime() + 86400000);

      const pStartStr = pStart.toISOString().split('T')[0];
      const pEndStr = pEnd.toISOString().split('T')[0];
      const pName = `Period ${i} (13P P${i})`;

      const res = await db.query<any>(
        `INSERT INTO fiscal_periods (
          tenant_id, legal_company_id, fiscal_year_id, period_number, period_name, start_date, end_date, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Open')
        ON CONFLICT (tenant_id, legal_company_id, fiscal_year_id, period_number)
        DO UPDATE SET period_name = EXCLUDED.period_name, start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date
        RETURNING id, period_number as "periodNumber", period_name as "periodName", start_date as "startDate", end_date as "endDate", status`,
        [context.tenantId, context.companyId, fiscalYearId, i, pName, pStartStr, pEndStr]
      );
      periods.push(res[0]);
    }
  } else {
    for (let i = 1; i <= periodCount; i++) {
      let pStartStr: string;
      let pEndStr: string;
      let pName: string;

      if (i <= 12) {
        const pStart = new Date(Date.UTC(startY, startM - 1 + (i - 1), 1));
        const pEnd = new Date(Date.UTC(startY, startM - 1 + i, 0));
        pStartStr = pStart.toISOString().split('T')[0];
        pEndStr = pEnd.toISOString().split('T')[0];
        pName = `Period ${i} (${pStart.toLocaleString('default', { month: 'short', timeZone: 'UTC' })} ${pStart.getUTCFullYear()})`;
      } else {
        const fyEndStr = typeof fy.endDate === 'string' ? fy.endDate : new Date(fy.endDate).toISOString().split('T')[0];
        pStartStr = fyEndStr;
        pEndStr = fyEndStr;
        pName = `Period ${i} (Year-End Adjustment)`;
      }

      const res = await db.query<any>(
        `INSERT INTO fiscal_periods (
          tenant_id, legal_company_id, fiscal_year_id, period_number, period_name, start_date, end_date, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Open')
        ON CONFLICT (tenant_id, legal_company_id, fiscal_year_id, period_number)
        DO UPDATE SET period_name = EXCLUDED.period_name, start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date
        RETURNING id, period_number as "periodNumber", period_name as "periodName", start_date as "startDate", end_date as "endDate", status`,
        [context.tenantId, context.companyId, fiscalYearId, i, pName, pStartStr, pEndStr]
      );

      periods.push(res[0]);
    }
  }

  await logAuditEvent({
    action: 'FISCAL_PERIODS_GENERATED',
    entityType: 'FiscalYear',
    entityId: String(fiscalYearId),
    result: 'Success',
    metadata: { periodCount, templatePattern }
  });

  return periods;
}

/**
 * Updates period status (Lock, Close, or Reopen) with reason audit logging.
 */
export async function updatePeriodStatus(
  context: { tenantId: string; companyId: number; userId: string | number; username: string },
  periodId: number,
  newStatus: 'Open' | 'SoftLocked' | 'Closed',
  reason: string
): Promise<FiscalPeriod> {
  const db = await getDb();

  const current = await db.query<any>(
    `SELECT id, status FROM fiscal_periods WHERE id = ? AND tenant_id = ? AND legal_company_id = ?`,
    [periodId, context.tenantId, context.companyId]
  );

  if (current.length === 0) {
    throw new Error('PERIOD_NOT_FOUND: Fiscal period does not exist in this company.');
  }

  const oldStatus = current[0].status;

  const res = await db.query<any>(
    `UPDATE fiscal_periods
     SET status = ?,
         closed_at = CASE WHEN ? = 'Closed' THEN NOW() ELSE closed_at END,
         closed_by = CASE WHEN ? = 'Closed' THEN ? ELSE closed_by END,
         reopened_at = CASE WHEN ? = 'Open' AND ? = 'Closed' THEN NOW() ELSE reopened_at END,
         reopened_by = CASE WHEN ? = 'Open' AND ? = 'Closed' THEN ? ELSE reopened_by END,
         close_reason = CASE WHEN ? = 'Closed' THEN ? ELSE close_reason END,
         reopen_reason = CASE WHEN ? = 'Open' THEN ? ELSE reopen_reason END,
         updated_at = NOW()
     WHERE id = ? AND tenant_id = ? AND legal_company_id = ?
     RETURNING id, period_number as "periodNumber", period_name as "periodName", start_date as "startDate", end_date as "endDate", status`,
    [
      newStatus,
      newStatus,
      newStatus, context.username,
      newStatus, oldStatus,
      newStatus, oldStatus, context.username,
      newStatus, reason,
      newStatus, reason,
      periodId, context.tenantId, context.companyId
    ]
  );

  const action = newStatus === 'Closed' ? 'FISCAL_PERIOD_CLOSED' : (newStatus === 'SoftLocked' ? 'FISCAL_PERIOD_LOCKED' : 'FISCAL_PERIOD_REOPENED');

  await logAuditEvent({
    action: action,
    entityType: 'FiscalPeriod',
    entityId: String(periodId),
    result: 'Success',
    metadata: { oldStatus, newStatus, reason }
  });

  return res[0];
}

/**
 * Reusable Posting Date Guard for Phase 8 integration.
 * Validates whether a transaction date falls into an Open fiscal period.
 */
export class PostingDateGuard {
  static async validateDate(
    tenantId: string,
    companyId: number,
    postingDateStr: string
  ): Promise<{ allowed: boolean; reason?: string }> {
    const db = await getDb();

    // 1. Check matching fiscal period
    const res = await db.query<any>(
      `SELECT status, period_name
       FROM fiscal_periods
       WHERE tenant_id = ? AND legal_company_id = ?
         AND start_date <= ? AND end_date >= ?`,
      [tenantId, companyId, postingDateStr, postingDateStr]
    );

    if (res.length === 0) {
      return { allowed: false, reason: `NO_OPEN_PERIOD: Transaction date '${postingDateStr}' does not fall within any defined fiscal period.` };
    }

    const period = res[0];
    if (period.status === 'Closed') {
      return { allowed: false, reason: `PERIOD_CLOSED: Fiscal period '${period.period_name}' is hard closed for posting.` };
    }

    if (period.status === 'SoftLocked') {
      return { allowed: false, reason: `PERIOD_SOFT_LOCKED: Fiscal period '${period.period_name}' is soft locked. Supervisor authorization required.` };
    }

    return { allowed: true };
  }
}

/**
 * Retrieves all fiscal periods for a fiscal year.
 */
export async function getFiscalPeriodsForYear(
  tenantId: string,
  companyId: number,
  fiscalYearId: number
): Promise<FiscalPeriod[]> {
  const db = await getDb();
  const rows = await db.query<any>(
    `SELECT id, tenant_id as "tenantId", legal_company_id as "legalCompanyId", fiscal_year_id as "fiscalYearId",
            period_number as "periodNumber", period_name as "periodName", start_date as "startDate", end_date as "endDate",
            status, closed_at as "closedAt", closed_by as "closedBy"
     FROM fiscal_periods
     WHERE tenant_id = ? AND legal_company_id = ? AND fiscal_year_id = ?
     ORDER BY period_number ASC`,
    [tenantId, companyId, fiscalYearId]
  );
  return rows;
}

/**
 * Closes a fiscal year after ensuring all periods in the year are closed.
 */
export async function closeFiscalYear(
  context: { tenantId: string; companyId: number; userId: string | number; username: string },
  fiscalYearId: number
): Promise<FiscalYear> {
  const db = await getDb();
  const unclosed = await db.query<any>(
    `SELECT id FROM fiscal_periods WHERE fiscal_year_id = ? AND tenant_id = ? AND legal_company_id = ? AND status != 'Closed'`,
    [fiscalYearId, context.tenantId, context.companyId]
  );
  if (unclosed.length > 0) {
    throw new Error(`UNCLOSED_PERIODS_EXIST: Cannot close fiscal year ${fiscalYearId} because ${unclosed.length} period(s) are not closed.`);
  }

  await db.query(
    `UPDATE fiscal_years SET is_closed = true, closed_at = NOW(), closed_by = ? WHERE id = ? AND tenant_id = ? AND legal_company_id = ?`,
    [context.username, fiscalYearId, context.tenantId, context.companyId]
  );

  const updated = await getFiscalYearById(fiscalYearId);
  return updated!;
}
