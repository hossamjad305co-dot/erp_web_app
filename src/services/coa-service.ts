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

  // 5. Immutable Audit Event Logging
  await logAuditEvent({
    action: 'ACCOUNT_CREATED',
    entityType: 'Account',
    entityId: String(newAcc.account_id),
    result: 'Success',
    metadata: { accountCode: newAcc.account_code, accountType: newAcc.account_type }
  });

  return newAcc;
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

  // 2. Check journal references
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
