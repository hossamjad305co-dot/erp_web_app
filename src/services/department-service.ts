// src/services/department-service.ts
import { getRequestDb } from './db';

export interface Department {
  id: number;
  tenantId: string;
  legalCompanyId: number;
  branchId: number;
  code: string;
  nameAr: string;
  nameEn: string;
}

export async function getDepartmentById(id: number): Promise<Department | null> {
  const db = getRequestDb();
  const rows = await db.query<any>(
    'SELECT id, tenant_id as "tenantId", legal_company_id as "legalCompanyId", branch_id as "branchId", code, name_ar as "nameAr", name_en as "nameEn" FROM departments WHERE id = ?',
    [id]
  );
  return rows[0] || null;
}
