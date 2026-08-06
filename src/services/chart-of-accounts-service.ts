// src/services/chart-of-accounts-service.ts
import { PoolClient, QueryResult } from 'pg';

export interface AccountInput {
  accountCode: string;
  nameAr: string;
  nameEn?: string;
  accountType: string;
  nature: 'Debit' | 'Credit';
  currency?: string;
  parentCode?: string;
  isPostable?: boolean;
  isHeader?: boolean;
  notes?: string;
  legalCompanyId?: number;
}

export class ChartOfAccountsService {
  /**
   * Creates a root or child account cleanly with surrogate ID and scope checks.
   */
  static async createAccount(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    input: AccountInput
  ) {
    // 1. Check duplicate code within company scope
    const dupCheck = await client.query(
      `SELECT account_id FROM accounts WHERE tenant_id = $1 AND legal_company_id = $2 AND account_code = $3`,
      [tenantId, legalCompanyId, input.accountCode]
    );
    if (dupCheck.rows.length > 0) {
      throw new Error(`ACCOUNT_CODE_DUPLICATE: Account code '${input.accountCode}' already exists for this legal company.`);
    }

    // 2. Validate self-parent
    if (input.parentCode && input.parentCode === input.accountCode) {
      throw new Error(`ACCOUNT_HIERARCHY_CYCLE: Account cannot be its own parent.`);
    }

    // 3. Parent check & cycle prevention
    if (input.parentCode) {
      const parentRes = await client.query(
        `SELECT account_id, account_code, parent_code, status FROM accounts WHERE tenant_id = $1 AND legal_company_id = $2 AND account_code = $3`,
        [tenantId, legalCompanyId, input.parentCode]
      );
      if (parentRes.rows.length === 0) {
        throw new Error(`ACCOUNT_PARENT_NOT_FOUND: Parent account '${input.parentCode}' does not exist.`);
      }

      // Check hierarchy cycles recursively
      let currentParent: string | null = input.parentCode;
      while (currentParent) {
        if (currentParent === input.accountCode) {
          throw new Error(`ACCOUNT_HIERARCHY_CYCLE: Circular hierarchy detected involving '${input.accountCode}'.`);
        }
        const pRow: QueryResult<{ parent_code: string | null }> = await client.query(
          `SELECT parent_code FROM accounts WHERE tenant_id = $1 AND legal_company_id = $2 AND account_code = $3`,
          [tenantId, legalCompanyId, currentParent]
        );
        currentParent = pRow.rows.length > 0 ? pRow.rows[0].parent_code : null;
      }
    }

    // 4. Insert account
    const legacyCompId = 1;
    const res = await client.query(
      `INSERT INTO accounts (
        tenant_id, company_id, legal_company_id, account_code, name_ar, name_en,
        account_type, nature, currency, parent_code, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'Active')
      RETURNING account_id, tenant_id, legal_company_id, account_code, name_ar, name_en, account_type, nature, currency, parent_code, status`,
      [
        tenantId,
        legacyCompId,
        legalCompanyId,
        input.accountCode,
        input.nameAr,
        input.nameEn || input.nameAr,
        input.accountType,
        input.nature,
        input.currency || 'ILS',
        input.parentCode || null
      ]
    );

    return res.rows[0];
  }

  /**
   * Archives an unused account cleanly.
   */
  static async archiveAccount(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    accountCode: string
  ) {
    // Check if referenced by journal entries
    const journalCheck = await client.query(
      `SELECT COUNT(*) FROM journal_entry_lines jel
       JOIN accounts a ON a.account_id = jel.account_id
       WHERE a.tenant_id = $1 AND a.legal_company_id = $2 AND a.account_code = $3`,
      [tenantId, legalCompanyId, accountCode]
    );

    if (parseInt(journalCheck.rows[0].count, 10) > 0) {
      throw new Error(`ACCOUNT_ARCHIVE_BLOCKED: Cannot delete or archive account '${accountCode}' because it has posted journal activity.`);
    }

    const res = await client.query(
      `UPDATE accounts SET status = 'Archived', updated_at = CURRENT_TIMESTAMP
       WHERE tenant_id = $1 AND legal_company_id = $2 AND account_code = $3
       RETURNING account_id, account_code, status`,
      [tenantId, legalCompanyId, accountCode]
    );

    if (res.rows.length === 0) {
      throw new Error(`ACCOUNT_NOT_FOUND: Account '${accountCode}' not found.`);
    }

    return res.rows[0];
  }

  /**
   * Returns hierarchical tree structure for UI manager.
   */
  static async getAccountTree(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number
  ) {
    const res = await client.query(
      `SELECT account_id, account_code, name_ar, name_en, account_type, nature, currency, parent_code, status
       FROM accounts
       WHERE tenant_id = $1 AND legal_company_id = $2
       ORDER BY account_code ASC`,
      [tenantId, legalCompanyId]
    );
    return res.rows;
  }
}
