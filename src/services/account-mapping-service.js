// src/services/account-mapping-service.js
class AccountMappingService {
  static async setMapping(client, tenantId, legalCompanyId, mappingKey, accountCode, userId) {
    const accRes = await client.query(
      `SELECT account_id, account_code, status FROM accounts
       WHERE tenant_id = $1 AND legal_company_id = $2 AND account_code = $3`,
      [tenantId, legalCompanyId, accountCode]
    );

    if (accRes.rows.length === 0) {
      throw new Error(`ACCOUNT_MAPPING_INVALID: Account '${accountCode}' does not exist for this company.`);
    }

    const acc = accRes.rows[0];
    if (acc.status !== 'Active') {
      throw new Error(`ACCOUNT_MAPPING_INVALID: Account '${accountCode}' is ${acc.status}. Only Active accounts can be mapped.`);
    }

    const res = await client.query(
      `INSERT INTO account_mappings (
        tenant_id, legal_company_id, mapping_key, account_id, account_code, updated_by_user_id
      ) VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (tenant_id, legal_company_id, mapping_key)
      DO UPDATE SET account_id = EXCLUDED.account_id,
                    account_code = EXCLUDED.account_code,
                    updated_by_user_id = EXCLUDED.updated_by_user_id,
                    updated_at = CURRENT_TIMESTAMP
      RETURNING id, tenant_id, legal_company_id, mapping_key, account_id, account_code`,
      [tenantId, legalCompanyId, mappingKey, acc.account_id, acc.account_code, userId || null]
    );

    return res.rows[0];
  }

  static async getMapping(client, tenantId, legalCompanyId, mappingKey) {
    const res = await client.query(
      `SELECT am.id, am.account_id, am.account_code, a.name_ar, a.name_en, a.account_type, a.status
       FROM account_mappings am
       JOIN accounts a ON a.account_id = am.account_id
       WHERE am.tenant_id = $1 AND am.legal_company_id = $2 AND am.mapping_key = $3 AND am.is_active = true`,
      [tenantId, legalCompanyId, mappingKey]
    );

    if (res.rows.length === 0) {
      throw new Error(`ACCOUNT_MAPPING_MISSING: Mandatory account mapping for '${mappingKey}' is missing.`);
    }

    return res.rows[0];
  }
}

module.exports = { AccountMappingService };
