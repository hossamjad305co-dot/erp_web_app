// src/services/branch-service.ts
import { getRequestDb } from './db';

export interface Branch {
  id: number;
  tenantId: string;
  legalCompanyId: number;
  branchCode: string;
  nameAr: string;
  nameEn: string;
  status: string;
  isDefault: boolean;
}

export async function getBranchById(id: number): Promise<Branch | null> {
  const db = getRequestDb();
  const rows = await db.query<any>(
    'SELECT id, tenant_id as "tenantId", legal_company_id as "legalCompanyId", branch_code as "branchCode", name_ar as "nameAr", name_en as "nameEn", status, is_default as "isDefault" FROM branches WHERE id = ?',
    [id]
  );
  return rows[0] || null;
}
