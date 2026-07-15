// src/services/legal-company-service.ts
import { getRequestDb } from './db';

export interface LegalCompany {
  id: number;
  tenantId: string;
  legacyCompanyId?: number;
  nameAr: string;
  nameEn: string;
  baseCurrency: string;
  status: string;
}

export async function getCompanyById(id: number): Promise<LegalCompany | null> {
  const db = getRequestDb();
  const rows = await db.query<any>(
    'SELECT id, tenant_id as "tenantId", legacy_company_id as "legacyCompanyId", name_ar as "nameAr", name_en as "nameEn", base_currency as "baseCurrency", status FROM legal_companies WHERE id = ?',
    [id]
  );
  return rows[0] || null;
}
