// src/services/accounting-client-service.ts
import { getRequestDb } from './db';

export interface AccountingClient {
  id: number;
  tenantId: string;
  legalCompanyId: number;
  clientCode: string;
  nameAr: string;
  nameEn: string;
  status: string;
}

export async function getClientById(id: number): Promise<AccountingClient | null> {
  const db = getRequestDb();
  const rows = await db.query<any>(
    'SELECT id, tenant_id as "tenantId", legal_company_id as "legalCompanyId", client_code as "clientCode", name_ar as "nameAr", name_en as "nameEn", status FROM accounting_clients WHERE id = ?',
    [id]
  );
  return rows[0] || null;
}
