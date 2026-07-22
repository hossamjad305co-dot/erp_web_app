// src/services/coa-service.ts
// Canonical Chart of Accounts (COA) Service for Phase 7 Foundation.

import { getDb } from './db';
import { logAuditEvent } from './audit-service';
import { SubscriptionService } from './subscription-service';

export interface AccountRecord {
  accountId: number;
  tenantId: string;
  legalCompanyId: number;
  accountCode: string;
  nameAr: string;
  nameEn: string;
  parentCode?: string | null;
  parentAccountId?: number | null;
  accountType: 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense';
  nature: 'Debit' | 'Credit';
  currency: string;
  openingBalance: number;
  currentBalance: number;
  status: 'Active' | 'Inactive';
  isHeader?: boolean;
  isContra?: boolean;
  isSystemReserved?: boolean;
  notes?: string | null;
}

/**
 * Validates account code hierarchy and prevents self-parenting or cycle dependencies.
 */
export async function validateAccountParent(
  tenantId: string,
  legalCompanyId: number,
  currentAccountId: number | null,
  parentAccountId: number | null
): Promise<void> {
  if (!parentAccountId) return;

  if (currentAccountId && currentAccountId === parentAccountId) {
    throw new Error('INVALID_PARENT_ACCOUNT: Account cannot be its own parent.');
  }

  const db = await getDb();
  let currentId: number | null = parentAccountId;
  const visited = new Set<number>();
  if (currentAccountId) visited.add(currentAccountId);

  while (currentId) {
    if (visited.has(currentId)) {
      throw new Error('CYCLE_DETECTED: Account hierarchy contains a cyclic parent dependency.');
    }
    visited.add(currentId);

    const rows: any[] = await db.query<any>(
      `SELECT parent_account_id FROM accounts WHERE account_id = ? AND tenant_id = ? AND legal_company_id = ?`,
      [currentId, tenantId, legalCompanyId]
    );

    if (rows.length === 0) break;
    currentId = rows[0].parent_account_id;
  }
}

/**
 * Creates a new account in the Chart of Accounts hierarchy.
 */
export async function createAccount(
  context: { tenantId: string; companyId: number; userId: string | number; username: string },
  input: Omit<AccountRecord, 'accountId' | 'tenantId' | 'legalCompanyId' | 'currentBalance'>
): Promise<AccountRecord> {
  // 1. Enforce Plan Quota for transactions/accounts
  await SubscriptionService.checkQuota(context.tenantId, 'transactions', 1);

  const db = await getDb();

  // 2. Validate Code Uniqueness per Tenant + Company
  const existingCode = await db.query<any>(
    `SELECT account_id FROM accounts WHERE tenant_id = ? AND legal_company_id = ? AND account_code = ?`,
    [context.tenantId, context.companyId, input.accountCode]
  );
  if (existingCode.length > 0) {
    throw new Error(`DUPLICATE_ACCOUNT_CODE: Account code '${input.accountCode}' already exists in this company.`);
  }

  // 3. Validate Parent Account
  await validateAccountParent(context.tenantId, context.companyId, null, input.parentAccountId || null);

  // 4. Insert Account
  const res = await db.query<any>(
    `INSERT INTO accounts (
      tenant_id, legal_company_id, company_id, account_code, name_ar, name_en, 
      parent_code, parent_account_id, account_type, nature, currency, 
      opening_balance, current_balance, status, is_header, is_contra, is_system_reserved, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    RETURNING account_id, account_code, name_ar, name_en, parent_account_id, account_type, nature, currency, status, is_header, is_contra, is_system_reserved`,
    [
      context.tenantId,
      context.companyId,
      context.companyId,
      input.accountCode,
      input.nameAr,
      input.nameEn,
      input.parentCode || null,
      input.parentAccountId || null,
      input.accountType,
      input.nature,
      input.currency || 'ILS',
      input.openingBalance || 0,
      input.openingBalance || 0,
      input.status || 'Active',
      input.isHeader || false,
      input.isContra || false,
      input.isSystemReserved || false,
      input.notes || null
    ]
  );

  const newAcc = res[0];

  await logAuditEvent({
    action: 'ACCOUNT_CREATED',
    entityType: 'Account',
    entityId: String(newAcc.account_id),
    result: 'Success',
    metadata: { accountCode: newAcc.account_code, accountType: newAcc.account_type }
  });

  return {
    accountId: newAcc.account_id,
    tenantId: context.tenantId,
    legalCompanyId: context.companyId,
    accountCode: newAcc.account_code,
    nameAr: newAcc.name_ar,
    nameEn: newAcc.name_en,
    parentAccountId: newAcc.parent_account_id,
    accountType: newAcc.account_type,
    nature: newAcc.nature,
    currency: newAcc.currency,
    status: newAcc.status,
    isHeader: newAcc.is_header,
    isContra: newAcc.is_contra,
    isSystemReserved: newAcc.is_system_reserved,
    openingBalance: Number(newAcc.opening_balance || 0),
    currentBalance: Number(newAcc.current_balance || 0)
  };
}

/**
 * Handles account lifecycle operations: Deactivation or Soft-delete checks.
 */
export async function deactivateOrDeleteAccount(
  context: { tenantId: string; companyId: number; userId: string | number; username: string },
  accountId: number,
  action: 'deactivate' | 'delete'
): Promise<{ success: boolean; actionApplied: string }> {
  const db = await getDb();

  // 1. Check account existence
  const accRes = await db.query<any>(
    `SELECT account_id, account_code, current_balance, is_system_reserved, status 
     FROM accounts 
     WHERE account_id = ? AND tenant_id = ? AND legal_company_id = ?`,
    [accountId, context.tenantId, context.companyId]
  );

  if (accRes.length === 0) {
    throw new Error('ACCOUNT_NOT_FOUND: Account does not exist in this tenant/company.');
  }

  const acc = accRes[0];

  if (acc.is_system_reserved) {
    throw new Error('SYSTEM_RESERVED_PROTECTED: System-reserved accounts cannot be deleted or deactivated.');
  }

  // 2. Check child account existence
  const childRes = await db.query<any>(
    `SELECT account_id FROM accounts WHERE parent_account_id = ? AND tenant_id = ? AND legal_company_id = ? AND status = 'Active' LIMIT 1`,
    [accountId, context.tenantId, context.companyId]
  );
  if (childRes.length > 0) {
    throw new Error('PARENT_HAS_CHILDREN: Cannot delete or deactivate parent account while active child accounts exist.');
  }

  // 3. Check journal references
  const jelRes = await db.query<any>(
    `SELECT id FROM journal_entry_lines WHERE account_id = ? AND tenant_id = ? AND legal_company_id = ? LIMIT 1`,
    [accountId, context.tenantId, context.companyId]
  );

  const isReferencedByJournal = jelRes.length > 0;
  const hasNonZeroBalance = Number(acc.current_balance || 0) !== 0;

  if (action === 'delete') {
    if (isReferencedByJournal || hasNonZeroBalance) {
      throw new Error('409_CONFLICT: Account is referenced by existing transactions or has a non-zero balance and CANNOT be deleted. Deactivate it instead.');
    }

    // Unused draft account -> physical delete permitted
    await db.query(
      `DELETE FROM accounts WHERE account_id = ? AND tenant_id = ? AND legal_company_id = ?`,
      [accountId, context.tenantId, context.companyId]
    );

    await logAuditEvent({
      action: 'ACCOUNT_DELETED',
      entityType: 'Account',
      entityId: String(accountId),
      result: 'Success',
      metadata: { accountCode: acc.account_code }
    });

    return { success: true, actionApplied: 'deleted' };
  } else {
    // Deactivate operation
    await db.query(
      `UPDATE accounts SET status = 'Inactive', deactivated_at = NOW(), deactivated_by = ? WHERE account_id = ? AND tenant_id = ? AND legal_company_id = ?`,
      [context.username, accountId, context.tenantId, context.companyId]
    );

    await logAuditEvent({
      action: 'ACCOUNT_DEACTIVATED',
      entityType: 'Account',
      entityId: String(accountId),
      result: 'Success',
      metadata: { accountCode: acc.account_code }
    });

    return { success: true, actionApplied: 'deactivated' };
  }
}

/**
 * Deactivates an account helper.
 */
export async function deactivateAccount(
  context: { tenantId: string; companyId: number; userId: string | number; username: string },
  accountId: number
) {
  return deactivateOrDeleteAccount(context, accountId, 'deactivate');
}

/**
 * Updates an existing account in Chart of Accounts, logging code changes to account_code_history.
 */
export async function updateAccount(
  context: { tenantId: string; companyId: number; userId: string | number; username: string },
  accountId: number,
  input: Partial<AccountRecord> & { reason?: string }
): Promise<AccountRecord> {
  const db = await getDb();

  const current = await db.query<any>(
    `SELECT account_id, account_code, account_type, is_system_reserved, parent_account_id 
     FROM accounts 
     WHERE account_id = ? AND tenant_id = ? AND legal_company_id = ?`,
    [accountId, context.tenantId, context.companyId]
  );

  if (current.length === 0) {
    throw new Error('ACCOUNT_NOT_FOUND: Account does not exist in this tenant/company.');
  }

  const oldAcc = current[0];

  if (oldAcc.is_system_reserved) {
    if (input.accountCode && input.accountCode !== oldAcc.account_code) {
      throw new Error('SYSTEM_RESERVED_PROTECTED: System-reserved account code cannot be modified.');
    }
    if (input.accountType && input.accountType !== oldAcc.account_type) {
      throw new Error('SYSTEM_RESERVED_PROTECTED: System-reserved account type cannot be modified.');
    }
  }

  if (input.parentAccountId !== undefined) {
    await validateAccountParent(context.tenantId, context.companyId, accountId, input.parentAccountId);
  }

  if (input.accountCode && input.accountCode !== oldAcc.account_code) {
    await db.query(
      `INSERT INTO account_code_history (tenant_id, legal_company_id, account_id, previous_code, new_code, changed_by, reason)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [context.tenantId, context.companyId, accountId, oldAcc.account_code, input.accountCode, context.username, input.reason || 'Code Update']
    );
  }

  await db.query(
    `UPDATE accounts 
     SET account_code = COALESCE(?, account_code),
         name_ar = COALESCE(?, name_ar),
         name_en = COALESCE(?, name_en),
         parent_account_id = CASE WHEN ?::integer IS NOT NULL THEN ?::integer ELSE parent_account_id END,
         is_header = COALESCE(?, is_header),
         is_contra = COALESCE(?, is_contra),
         updated_at = NOW(),
         updated_by = ?
     WHERE account_id = ? AND tenant_id = ? AND legal_company_id = ?`,
    [
      input.accountCode || null,
      input.nameAr || null,
      input.nameEn || null,
      input.parentAccountId !== undefined ? input.parentAccountId : null,
      input.parentAccountId !== undefined ? input.parentAccountId : null,
      input.isHeader !== undefined ? input.isHeader : null,
      input.isContra !== undefined ? input.isContra : null,
      context.username,
      accountId, context.tenantId, context.companyId
    ]
  );

  const updated = await db.query<any>(
    `SELECT account_id, account_code, name_ar, name_en, parent_account_id, account_type, nature, currency, status, is_header, is_contra, is_system_reserved
     FROM accounts WHERE account_id = ? AND tenant_id = ? AND legal_company_id = ?`,
    [accountId, context.tenantId, context.companyId]
  );

  const upAcc = updated[0];

  await logAuditEvent({
    action: 'ACCOUNT_UPDATED',
    entityType: 'Account',
    entityId: String(accountId),
    result: 'Success',
    metadata: { accountCode: upAcc.account_code }
  });

  return {
    accountId: upAcc.account_id,
    tenantId: context.tenantId,
    legalCompanyId: context.companyId,
    accountCode: upAcc.account_code,
    nameAr: upAcc.name_ar,
    nameEn: upAcc.name_en,
    parentAccountId: upAcc.parent_account_id,
    accountType: upAcc.account_type,
    nature: upAcc.nature,
    currency: upAcc.currency,
    status: upAcc.status,
    isHeader: upAcc.is_header,
    isContra: upAcc.is_contra,
    isSystemReserved: upAcc.is_system_reserved,
    openingBalance: Number(upAcc.opening_balance || 0),
    currentBalance: Number(upAcc.current_balance || 0)
  };
}

/**
 * Fetches the full Chart of Accounts tree structure for a company.
 */
export async function getAccountTree(
  context: { tenantId: string; companyId: number }
): Promise<AccountRecord[]> {
  const db = await getDb();
  const rows = await db.query<any>(
    `SELECT account_id, account_code, name_ar, name_en, parent_account_id, account_type, nature, currency, status, is_header, is_contra, is_system_reserved, opening_balance, current_balance
     FROM accounts
     WHERE tenant_id = ? AND legal_company_id = ? AND deleted_at IS NULL
     ORDER BY display_order ASC, account_code ASC`,
    [context.tenantId, context.companyId]
  );
  return rows.map((r: any) => ({
    accountId: r.account_id,
    tenantId: context.tenantId,
    legalCompanyId: context.companyId,
    accountCode: r.account_code,
    nameAr: r.name_ar,
    nameEn: r.name_en,
    parentAccountId: r.parent_account_id,
    accountType: r.account_type,
    nature: r.nature,
    currency: r.currency,
    status: r.status,
    isHeader: r.is_header,
    isContra: r.is_contra,
    isSystemReserved: r.is_system_reserved,
    openingBalance: Number(r.opening_balance || 0),
    currentBalance: Number(r.current_balance || 0)
  }));
}
