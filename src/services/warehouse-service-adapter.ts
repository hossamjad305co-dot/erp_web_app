// src/services/warehouse-service-adapter.ts
import { getRequestDb } from './db';

export interface Warehouse {
  id: number;
  tenantId: string;
  legalCompanyId: number;
  branchId: number;
  warehouseCode: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  isDefault: number;
  isActive: number;
}

export async function getWarehouseById(id: number): Promise<Warehouse | null> {
  const db = getRequestDb();
  const rows = await db.query<any>(
    `SELECT id, tenant_id as "tenantId", legal_company_id as "legalCompanyId", branch_id as "branchId", 
            warehouse_code as "warehouseCode", warehouse_name_ar as "warehouseNameAr", warehouse_name_en as "warehouseNameEn", 
            is_default as "isDefault", is_active as "isActive" 
     FROM warehouses WHERE id = ?`,
    [id]
  );
  return rows[0] || null;
}
