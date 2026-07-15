// src/services/access-assignment-service.ts
import { getRequestDb } from './db';

export interface UserAccessAssignment {
  id: number;
  userId: number;
  tenantId: string;
  legalCompanyId: number;
  branchId?: number;
  accountingClientId?: number;
  departmentId?: number;
  warehouseId?: number;
  fiscalYearId?: number;
  tenantRoleId?: string;
  status: string;
}

export async function getUserAssignments(userId: number): Promise<UserAccessAssignment[]> {
  const db = getRequestDb();
  return await db.query<any>(
    `SELECT id, user_id as "userId", tenant_id as "tenantId", legal_company_id as "legalCompanyId", 
            branch_id as "branchId", accounting_client_id as "accountingClientId", department_id as "departmentId", 
            warehouse_id as "warehouseId", fiscal_year_id as "fiscalYearId", tenant_role_id as "tenantRoleId", status 
     FROM user_access_assignments WHERE user_id = ? AND status = 'Active'`,
    [userId]
  );
}
