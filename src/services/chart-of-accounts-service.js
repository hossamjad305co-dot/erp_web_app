// src/services/chart-of-accounts-service.js
class ChartOfAccountsService {
  static async createAccount(client, tenantId, legalCompanyId, input) {
    const dupCheck = await client.query(
      `SELECT account_id FROM accounts WHERE tenant_id = $1 AND legal_company_id = $2 AND account_code = $3`,
      [tenantId, legalCompanyId, input.accountCode]
    );
    if (dupCheck.rows.length > 0) {
      throw new Error(`ACCOUNT_CODE_DUPLICATE: Account code '${input.accountCode}' already exists for this legal company.`);
    }

    if (input.parentCode && input.parentCode === input.accountCode) {
      throw new Error(`ACCOUNT_HIERARCHY_CYCLE: Account cannot be its own parent.`);
    }

    if (input.parentCode) {
      const parentRes = await client.query(
        `SELECT account_id, account_code, parent_code, status FROM accounts WHERE tenant_id = $1 AND legal_company_id = $2 AND account_code = $3`,
        [tenantId, legalCompanyId, input.parentCode]
      );
      if (parentRes.rows.length === 0) {
        throw new Error(`ACCOUNT_PARENT_NOT_FOUND: Parent account '${input.parentCode}' does not exist.`);
      }

      let currentParent = input.parentCode;
      while (currentParent) {
        if (currentParent === input.accountCode) {
          throw new Error(`ACCOUNT_HIERARCHY_CYCLE: Circular hierarchy detected involving '${input.accountCode}'.`);
        }
        const pRow = await client.query(
          `SELECT parent_code FROM accounts WHERE tenant_id = $1 AND legal_company_id = $2 AND account_code = $3`,
          [tenantId, legalCompanyId, currentParent]
        );
        currentParent = pRow.rows.length > 0 ? pRow.rows[0].parent_code : null;
      }
    }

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

  static async archiveAccount(client, tenantId, legalCompanyId, accountCode) {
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

  static async getAccountTree(client, tenantId, legalCompanyId) {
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

module.exports = { ChartOfAccountsService };
