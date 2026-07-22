// src/services/context-resolver.ts
// Fail-closed auth context resolver enforcing multi-tenant boundaries and role scoping.

import { getRequestDb } from './db';
import { ContextAuthorizationError } from './errors';
import { ActiveContext } from '../types/tenant';

export async function resolveAndValidateContext(
  userId: number,
  requestedTenantId: string,
  requestedCompanyId: number,
  requestedBranchId?: number,
  requestedFiscalYearId?: number,
  requestedAccountingClientId?: number,
  requestedDepartmentId?: number,
  requestedWarehouseId?: number,
  sessionMembershipVersion?: number,
  isSupportImpersonating?: boolean,
  ticketReference?: string
): Promise<ActiveContext> {
  const db = getRequestDb();

  return await db.runInTransaction(async (tx) => {
    try {
      await tx.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    } catch {
      // Ignore if transaction already started statements
    }

    // Support Impersonation Bypass Path
    if (isSupportImpersonating) {
      // Validate operator active status
      const userRes = await tx.query<any>("SELECT status FROM users WHERE id = ? AND deleted_at IS NULL", [userId]);
      if (userRes.length === 0 || userRes[0].status !== 'Active') {
        throw new ContextAuthorizationError('USER_INACTIVE', 'User is suspended or does not exist.');
      }

      // Validate operator role
      const opRes = await tx.query<any>(
        "SELECT role FROM tenant_memberships WHERE user_id = ? AND (role = 'PlatformOperator' OR role = 'SupportAgent') AND status = 'Active'",
        [userId]
      );
      if (opRes.length === 0) {
        throw new ContextAuthorizationError('OPERATOR_REQUIRED', 'Only active Platform Operators or Support Agents can impersonate.');
      }

      // Validate target tenant exists and active
      const tenantRes = await tx.query<any>("SELECT status FROM tenants WHERE id = ?", [requestedTenantId]);
      if (tenantRes.length === 0 || tenantRes[0].status !== 'Active') {
        throw new ContextAuthorizationError('TENANT_INACTIVE', 'Target tenant is inactive or does not exist.');
      }

      // Resolve Company
      let targetCompanyId = requestedCompanyId;
      if (!targetCompanyId || targetCompanyId === 0) {
        const firstComp = await tx.query<any>(
          "SELECT id FROM legal_companies WHERE tenant_id = ? AND status = 'Active' ORDER BY id LIMIT 1",
          [requestedTenantId]
        );
        if (firstComp.length === 0) {
          throw new ContextAuthorizationError('COMPANY_DENIED', 'No active companies found for target tenant.');
        }
        targetCompanyId = firstComp[0].id;
      } else {
        const compCheck = await tx.query<any>(
          "SELECT id FROM legal_companies WHERE id = ? AND tenant_id = ? AND status = 'Active'",
          [targetCompanyId, requestedTenantId]
        );
        if (compCheck.length === 0) {
          throw new ContextAuthorizationError('COMPANY_DENIED', 'Target company not found or inactive.');
        }
      }

      // Resolve Branch
      let targetBranchId = requestedBranchId;
      if (!targetBranchId) {
        const defBranch = await tx.query<any>(
          "SELECT id FROM branches WHERE legal_company_id = ? AND tenant_id = ? AND status = 'Active' ORDER BY is_default DESC, id LIMIT 1",
          [targetCompanyId, requestedTenantId]
        );
        if (defBranch.length === 0) {
          throw new ContextAuthorizationError('BRANCH_DENIED', 'No active branches found for company.');
        }
        targetBranchId = defBranch[0].id;
      } else {
        const branchCheck = await tx.query<any>(
          "SELECT id FROM branches WHERE id = ? AND legal_company_id = ? AND tenant_id = ? AND status = 'Active'",
          [targetBranchId, targetCompanyId, requestedTenantId]
        );
        if (branchCheck.length === 0) {
          throw new ContextAuthorizationError('BRANCH_DENIED', 'Target branch not found or inactive.');
        }
      }

      // Resolve Fiscal Year
      let targetFiscalId = requestedFiscalYearId;
      if (!targetFiscalId) {
        const defFiscal = await tx.query<any>(
          "SELECT id FROM fiscal_years WHERE legal_company_id = ? AND tenant_id = ? AND status = 'Open' ORDER BY is_default DESC, id LIMIT 1",
          [targetCompanyId, requestedTenantId]
        );
        if (defFiscal.length === 0) {
          throw new ContextAuthorizationError('FISCAL_DENIED', 'No active open fiscal years found.');
        }
        targetFiscalId = defFiscal[0].id;
      } else {
        const fiscalCheck = await tx.query<any>(
          "SELECT id FROM fiscal_years WHERE id = ? AND legal_company_id = ? AND tenant_id = ? AND status = 'Open'",
          [targetFiscalId, targetCompanyId, requestedTenantId]
        );
        if (fiscalCheck.length === 0) {
          throw new ContextAuthorizationError('FISCAL_DENIED', 'Target fiscal year not found or not open.');
        }
      }

      // Support sessions are granted strict read-only permissions on all modules
      const permissions: Record<string, { view: boolean; add: boolean; edit: boolean; delete: boolean }> = {};
      const modules = ['accounts', 'journal_entries', 'invoices', 'reports', 'settings', 'documents', 'employees', 'manufacturing'];
      for (const m of modules) {
        permissions[m] = { view: true, add: false, edit: false, delete: false };
      }

      return {
        userId,
        tenantId: requestedTenantId,
        companyId: targetCompanyId,
        branchId: targetBranchId as number,
        fiscalYearId: targetFiscalId as number,
        accountingClientId: requestedAccountingClientId,
        departmentId: requestedDepartmentId,
        warehouseId: requestedWarehouseId,
        isSupportImpersonating: true,
        ticketReference,
        permissions
      };
    }

    // 2. Validate User Active
    const userRes = await tx.query<any>("SELECT status FROM users WHERE id = ? AND deleted_at IS NULL", [userId]);
    if (userRes.length === 0 || userRes[0].status !== 'Active') {
      throw new ContextAuthorizationError('USER_INACTIVE', 'User is suspended or does not exist.');
    }

    // 3. Validate Tenant Active
    const tenantRes = await tx.query<any>("SELECT status FROM tenants WHERE id = ?", [requestedTenantId]);
    if (tenantRes.length === 0 || tenantRes[0].status !== 'Active') {
      throw new ContextAuthorizationError('TENANT_INACTIVE', 'Tenant is inactive.');
    }

    // 4. Validate Membership & Stale Version
    if (sessionMembershipVersion === undefined) {
      throw new ContextAuthorizationError('VERSION_REQUIRED', 'Session version identifier is required.');
    }
    const memberRes = await tx.query<any>(
      `SELECT version FROM tenant_memberships 
       WHERE user_id = ? AND tenant_id = ? AND status = 'Active' 
         AND start_date <= CURRENT_TIMESTAMP 
         AND (expiration_date IS NULL OR expiration_date > CURRENT_TIMESTAMP)`,
      [userId, requestedTenantId]
    );
    if (memberRes.length === 0) {
      throw new ContextAuthorizationError('MEMBERSHIP_DENIED', 'Active membership not found.');
    }
    if (memberRes[0].version !== sessionMembershipVersion) {
      throw new ContextAuthorizationError('SESSION_STALE', 'Session version is stale.');
    }

    // 5. Validate Legal Company & Tenant consistency
    const compRes = await tx.query<any>(
      `SELECT a.id, c.id as resolved_legal_company_id FROM user_access_assignments a
       JOIN legal_companies c ON c.id = a.legal_company_id
       WHERE a.user_id = ? AND a.tenant_id = ? AND (a.legal_company_id = ? OR c.legacy_company_id = ?) AND a.status = 'Active'
         AND c.status = 'Active' AND c.tenant_id = ?
         AND a.effective_date <= CURRENT_TIMESTAMP
         AND (a.expiration_date IS NULL OR a.expiration_date > CURRENT_TIMESTAMP)`,
      [userId, requestedTenantId, requestedCompanyId, requestedCompanyId, requestedTenantId]
    );
    if (compRes.length === 0) {
      throw new ContextAuthorizationError('COMPANY_DENIED', 'Company access denied or company inactive.');
    }
    const resolvedCompanyId = compRes[0].resolved_legal_company_id;

    // 6. Validate Branch Access (Explicit Assignment Required)
    let targetBranchId = requestedBranchId;
    if (!targetBranchId) {
      const defaultBranch = await tx.query<any>(
        "SELECT id FROM branches WHERE legal_company_id = ? AND is_default = TRUE AND status = 'Active' AND tenant_id = ?",
        [resolvedCompanyId, requestedTenantId]
      );
      if (defaultBranch.length === 0) {
        throw new ContextAuthorizationError('DEFAULT_BRANCH_MISSING', 'Default branch not defined.');
      }
      targetBranchId = defaultBranch[0].id;
    }

    const branchAssigned = await tx.query<any>(
      `SELECT id FROM user_access_assignments 
       WHERE user_id = ? AND tenant_id = ? AND legal_company_id = ? AND (branch_id = ? OR branch_id IS NULL) AND status = 'Active'
         AND effective_date <= CURRENT_TIMESTAMP
         AND (expiration_date IS NULL OR expiration_date > CURRENT_TIMESTAMP)`,
      [userId, requestedTenantId, resolvedCompanyId, targetBranchId]
    );
    if (branchAssigned.length === 0) {
      throw new ContextAuthorizationError('BRANCH_DENIED', 'Access to requested branch is unauthorized.');
    }

    // 7. Validate Fiscal Year Access
    let targetFiscalId = requestedFiscalYearId;
    if (!targetFiscalId) {
      const defaultFiscal = await tx.query<any>(
        "SELECT id FROM fiscal_years WHERE legal_company_id = ? AND is_default = TRUE AND status = 'Open' AND tenant_id = ?",
        [resolvedCompanyId, requestedTenantId]
      );
      if (defaultFiscal.length === 0) {
        throw new ContextAuthorizationError('DEFAULT_FISCAL_MISSING', 'Default fiscal year not found.');
      }
      targetFiscalId = defaultFiscal[0].id;
    } else {
      const fiscalRes = await tx.query<any>(
        "SELECT id FROM fiscal_years WHERE id = ? AND legal_company_id = ? AND tenant_id = ? AND status = 'Open'",
        [targetFiscalId, resolvedCompanyId, requestedTenantId]
      );
      if (fiscalRes.length === 0) {
        throw new ContextAuthorizationError('FISCAL_DENIED', 'Requested fiscal year is invalid or closed.');
      }
    }

    // 8. Validate Optional Scopes (Client, Dept, Warehouse)
    if (requestedAccountingClientId) {
      const clientCheck = await tx.query<any>(
        `SELECT id FROM user_access_assignments 
         WHERE user_id = ? AND tenant_id = ? AND legal_company_id = ? AND accounting_client_id = ? AND status = 'Active'
           AND effective_date <= CURRENT_TIMESTAMP AND (expiration_date IS NULL OR expiration_date > CURRENT_TIMESTAMP)`,
        [userId, requestedTenantId, requestedCompanyId, requestedAccountingClientId]
      );
      if (clientCheck.length === 0) throw new ContextAuthorizationError('CLIENT_DENIED', 'Accounting client access denied.');
    }

    if (requestedDepartmentId) {
      const deptCheck = await tx.query<any>(
        `SELECT id FROM user_access_assignments 
         WHERE user_id = ? AND tenant_id = ? AND legal_company_id = ? AND branch_id = ? AND department_id = ? AND status = 'Active'
           AND effective_date <= CURRENT_TIMESTAMP AND (expiration_date IS NULL OR expiration_date > CURRENT_TIMESTAMP)`,
        [userId, requestedTenantId, requestedCompanyId, targetBranchId, requestedDepartmentId]
      );
      if (deptCheck.length === 0) throw new ContextAuthorizationError('DEPT_DENIED', 'Department access denied.');
    }

    if (requestedWarehouseId) {
      const whCheck = await tx.query<any>(
        `SELECT id FROM user_access_assignments 
         WHERE user_id = ? AND tenant_id = ? AND legal_company_id = ? AND branch_id = ? AND warehouse_id = ? AND status = 'Active'
           AND effective_date <= CURRENT_TIMESTAMP AND (expiration_date IS NULL OR expiration_date > CURRENT_TIMESTAMP)`,
        [userId, requestedTenantId, requestedCompanyId, targetBranchId, requestedWarehouseId]
      );
      if (whCheck.length === 0) throw new ContextAuthorizationError('WAREHOUSE_DENIED', 'Warehouse access denied.');
    }

    // 9. Resolve Additive Permissions (Additive OR Logic)
    const permsRes = await tx.query<any>(
      `SELECT module_name, can_view, can_add, can_edit, can_delete 
       FROM tenant_role_permissions trp
       JOIN user_access_assignments uaa ON uaa.tenant_role_id = trp.tenant_role_id
       WHERE uaa.user_id = ? AND uaa.tenant_id = ? AND uaa.legal_company_id = ? AND uaa.status = 'Active'
         AND (uaa.branch_id IS NULL OR uaa.branch_id = ?)
         AND (uaa.accounting_client_id IS NULL OR uaa.accounting_client_id = ?)
         AND (uaa.department_id IS NULL OR uaa.department_id = ?)
         AND (uaa.warehouse_id IS NULL OR uaa.warehouse_id = ?)
         AND (uaa.fiscal_year_id IS NULL OR uaa.fiscal_year_id = ?)
         AND uaa.effective_date <= CURRENT_TIMESTAMP
         AND (uaa.expiration_date IS NULL OR uaa.expiration_date > CURRENT_TIMESTAMP)`,
      [userId, requestedTenantId, requestedCompanyId, targetBranchId, requestedAccountingClientId, requestedDepartmentId, requestedWarehouseId, targetFiscalId]
    );

    const permissions: Record<string, { view: boolean; add: boolean; edit: boolean; delete: boolean }> = {};
    for (const row of permsRes) {
      const module = row.module_name;
      if (!permissions[module]) {
        permissions[module] = { view: false, add: false, edit: false, delete: false };
      }
      permissions[module].view = permissions[module].view || row.can_view;
      permissions[module].add = permissions[module].add || row.can_add;
      permissions[module].edit = permissions[module].edit || row.can_edit;
      permissions[module].delete = permissions[module].delete || row.can_delete;
    }

    return {
      userId,
      tenantId: requestedTenantId,
      companyId: requestedCompanyId,
      branchId: targetBranchId as number,
      fiscalYearId: targetFiscalId as number,
      accountingClientId: requestedAccountingClientId,
      departmentId: requestedDepartmentId,
      warehouseId: requestedWarehouseId,
      permissions
    };
  });
}

