// src/services/dimension-service.ts
// Canonical Dimension & Cost Center Service for Phase 7 Foundation.

import { getDb } from './db';
import { logAuditEvent } from './audit-service';

export interface CostCenterRecord {
  id: number;
  tenantId: string;
  legalCompanyId: number;
  branchId?: number | null;
  departmentId?: number | null;
  code: string;
  nameAr: string;
  nameEn: string;
  parentId?: number | null;
  status: 'Active' | 'Inactive';
  createdAt?: string;
  updatedAt?: string;
}

export interface AccountDimensionRule {
  id: number;
  tenantId: string;
  legalCompanyId: number;
  accountId: number;
  dimensionType: 'Branch' | 'Department' | 'CostCenter';
  isRequired: boolean;
}

/**
 * Creates a cost center linked optionally to a branch and department.
 */
export async function createCostCenter(
  context: { tenantId: string; companyId: number; userId: string | number; username: string },
  input: { code: string; nameAr: string; nameEn: string; branchId?: number | null; departmentId?: number | null; parentId?: number | null }
): Promise<CostCenterRecord> {
  const db = await getDb();

  // Validate Code Uniqueness
  const existing = await db.query<any>(
    `SELECT id FROM cost_centers WHERE tenant_id = ? AND legal_company_id = ? AND code = ?`,
    [context.tenantId, context.companyId, input.code]
  );
  if (existing.length > 0) {
    throw new Error(`DUPLICATE_COST_CENTER_CODE: Cost center code '${input.code}' already exists.`);
  }

  // Insert Cost Center
  const res = await db.query<any>(
    `INSERT INTO cost_centers (
      tenant_id, legal_company_id, branch_id, department_id, code, name_ar, name_en, parent_id, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Active')
    RETURNING id, code, name_ar, name_en, branch_id, department_id, status`,
    [
      context.tenantId,
      context.companyId,
      input.branchId || null,
      input.departmentId || null,
      input.code,
      input.nameAr,
      input.nameEn,
      input.parentId || null
    ]
  );

  const cc = res[0];

  await logAuditEvent({
    action: 'COST_CENTER_CREATED',
    entityType: 'CostCenter',
    entityId: String(cc.id),
    result: 'Success',
    metadata: { code: cc.code, nameEn: cc.name_en }
  });

  return cc;
}

/**
 * Assigns an account dimension rule (e.g. requires Branch or CostCenter on posting).
 */
export async function setAccountDimensionRule(
  context: { tenantId: string; companyId: number; userId: string | number; username: string },
  accountId: number,
  dimensionType: 'Branch' | 'Department' | 'CostCenter',
  isRequired: boolean
): Promise<AccountDimensionRule> {
  const db = await getDb();

  const res = await db.query<any>(
    `INSERT INTO account_dimension_rules (tenant_id, legal_company_id, account_id, dimension_type, is_required)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (tenant_id, legal_company_id, account_id, dimension_type)
     DO UPDATE SET is_required = EXCLUDED.is_required
     RETURNING id, account_id, dimension_type, is_required`,
    [context.tenantId, context.companyId, accountId, dimensionType, isRequired]
  );

  return res[0];
}
