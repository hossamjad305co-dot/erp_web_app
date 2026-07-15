// src/services/fiscal-year-service.ts
import { getRequestDb } from './db';

export interface FiscalYear {
  id: number;
  tenantId: string;
  legalCompanyId: number;
  fiscalCode: string;
  startDate: Date;
  endDate: Date;
  status: string;
  isDefault: boolean;
}

export async function getFiscalYearById(id: number): Promise<FiscalYear | null> {
  const db = getRequestDb();
  const rows = await db.query<any>(
    `SELECT id, tenant_id as "tenantId", legal_company_id as "legalCompanyId", fiscal_code as "fiscalCode", 
            start_date as "startDate", end_date as "endDate", status, is_default as "isDefault" 
     FROM fiscal_years WHERE id = ?`,
    [id]
  );
  return rows[0] || null;
}
