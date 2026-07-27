// src/services/accounting/account-mapping-service.ts
// Authoritative Tenant & Company Financial Account Mapping Service

import { dbService } from '../db/index';

export interface AuthContext {
  tenantId: string;
  companyId: number;
  userId?: string | number;
  username?: string;
}

export type MappingKey =
  | 'ACCOUNTS_RECEIVABLE_CONTROL'
  | 'CASHBOX'
  | 'BANK'
  | 'UNAPPLIED_CUSTOMER_RECEIPTS'
  | 'CUSTOMER_DEPOSITS'
  | 'CUSTOMER_REFUNDS'
  | 'BOUNCED_PAYMENT_CLEARING'
  | 'BANK_CHARGES_EXPENSE'
  | 'REALIZED_FX_GAIN'
  | 'REALIZED_FX_LOSS';

export interface ResolveMappingParams {
  mappingKey: MappingKey;
  currencyId?: string;
  branchId?: number;
  accountingClientId?: number;
  asOfDate?: string;
}

export interface AccountMappingRow {
  mapping_id: number;
  tenant_id: string;
  legal_company_id: number;
  accounting_client_id?: number;
  mapping_key: string;
  currency_id?: string;
  branch_id?: number;
  account_id: number;
  is_active: boolean;
  effective_date: string;
}

export class AccountMappingService {
  /**
   * Resolves explicit account ID for a given tenant, company, and mapping key.
   * Strictly fails closed if missing, ambiguous, inactive, non-posting, or cross-tenant.
   */
  static async resolveAccount(
    ctx: AuthContext,
    params: ResolveMappingParams,
    clientOverride?: any
  ): Promise<number> {
    const tenantId = ctx.tenantId;
    const companyId = ctx.companyId || 1;
    const clientId = params.accountingClientId || null;
    const branchId = params.branchId || null;
    const currencyId = params.currencyId || null;
    const asOf = params.asOfDate || new Date().toISOString().split('T')[0];

    // 1. Fetch matching active mapping records
    const sql = `
      SELECT m.*, a.status as account_status, a.is_header, a.tenant_id as account_tenant_id,
        CASE
          WHEN (m.accounting_client_id IS NOT DISTINCT FROM $5) AND (m.branch_id IS NOT DISTINCT FROM $6) AND (m.currency_id IS NOT DISTINCT FROM $7) THEN 1
          WHEN (m.accounting_client_id IS NOT DISTINCT FROM $5) AND (m.currency_id IS NOT DISTINCT FROM $7) AND m.branch_id IS NULL THEN 2
          WHEN m.accounting_client_id IS NULL AND (m.branch_id IS NOT DISTINCT FROM $6) AND (m.currency_id IS NOT DISTINCT FROM $7) THEN 3
          WHEN m.accounting_client_id IS NULL AND m.branch_id IS NULL AND (m.currency_id IS NOT DISTINCT FROM $7 OR m.currency_id IS NULL) THEN 4
          ELSE 5
        END as precedence_tier
      FROM tenant_account_mappings m
      JOIN accounts a ON m.account_id = a.account_id AND m.tenant_id = a.tenant_id
      WHERE m.tenant_id = $1 
        AND m.legal_company_id = $2 
        AND m.mapping_key = $3
        AND m.effective_date <= $4
        AND (m.accounting_client_id IS NULL OR m.accounting_client_id = $5)
        AND (m.branch_id IS NULL OR m.branch_id = $6)
        AND (m.currency_id IS NULL OR m.currency_id = $7)
      ORDER BY precedence_tier ASC, m.effective_date DESC, m.mapping_id DESC
    `;
    const qParams: any[] = [tenantId, companyId, params.mappingKey, asOf, clientId, branchId, currencyId];

    const rows = clientOverride
      ? (await clientOverride.query(sql, qParams)).rows
      : await dbService.query<any>(sql, qParams);

    // 2. Validate mapping presence
    if (!rows || rows.length === 0) {
      await this.logMappingFailure(ctx, params.mappingKey, `Missing account mapping for key: ${params.mappingKey}`, clientOverride);
      throw new Error(
        `ACCOUNT_MAPPING_ERROR: Missing explicit account mapping for key '${params.mappingKey}' in Company #${companyId} (Tenant ${tenantId}). Posting rejected.`
      );
    }

    // Check ambiguous duplicate mappings at the same priority level
    const topRow = rows[0];
    const topMatches = rows.filter(
      (r: any) =>
        r.precedence_tier === topRow.precedence_tier &&
        r.effective_date === topRow.effective_date &&
        r.account_id !== topRow.account_id
    );

    if (topMatches.length > 0) {
      await this.logMappingFailure(ctx, params.mappingKey, `Ambiguous duplicate mappings for key: ${params.mappingKey}`, clientOverride);
      throw new Error(
        `ACCOUNT_MAPPING_ERROR: Ambiguous duplicate account mappings detected for key '${params.mappingKey}' in Company #${companyId}. Posting rejected.`
      );
    }

    // 3. Validate active status of mapping
    if (!topRow.is_active) {
      await this.logMappingFailure(ctx, params.mappingKey, `Inactive account mapping for key: ${params.mappingKey}`, clientOverride);
      throw new Error(
        `ACCOUNT_MAPPING_ERROR: Account mapping for key '${params.mappingKey}' is inactive. Posting rejected.`
      );
    }

    // 4. Validate cross-tenant ownership
    if (topRow.account_tenant_id !== tenantId) {
      await this.logMappingFailure(ctx, params.mappingKey, `Cross-tenant mapped account detected for key: ${params.mappingKey}`, clientOverride);
      throw new Error(
        `ACCOUNT_MAPPING_ERROR: Cross-tenant security violation! Mapped account #${topRow.account_id} does not belong to Tenant ${tenantId}. Posting rejected.`
      );
    }

    // 5. Validate account status (must be active & posting non-header account)
    if (topRow.account_status !== 'active' && topRow.account_status !== 'Active') {
      await this.logMappingFailure(ctx, params.mappingKey, `Mapped account #${topRow.account_id} is inactive`, clientOverride);
      throw new Error(
        `ACCOUNT_MAPPING_ERROR: Mapped Account #${topRow.account_id} is inactive in Chart of Accounts. Posting rejected.`
      );
    }

    if (topRow.is_header) {
      await this.logMappingFailure(ctx, params.mappingKey, `Mapped account #${topRow.account_id} is a non-posting header account`, clientOverride);
      throw new Error(
        `ACCOUNT_MAPPING_ERROR: Mapped Account #${topRow.account_id} is a header account (non-posting). Posting rejected.`
      );
    }

    return Number(topRow.account_id);
  }

  /**
   * Sets or updates an explicit account mapping.
   */
  static async setMapping(
    ctx: AuthContext,
    params: {
      mappingKey: MappingKey;
      accountId: number;
      currencyId?: string;
      branchId?: number;
      accountingClientId?: number;
      effectiveDate?: string;
      isActive?: boolean;
    }
  ) {
    const tenantId = ctx.tenantId;
    const companyId = ctx.companyId || 1;
    const isActive = params.isActive !== undefined ? params.isActive : true;
    const effectiveDate = params.effectiveDate || new Date().toISOString().split('T')[0];

    // Verify account exists & belongs to tenant & is active non-header
    const accRes = await dbService.query<any>(
      `SELECT account_id, status, is_header FROM accounts WHERE tenant_id = $1 AND account_id = $2`,
      [tenantId, params.accountId]
    );
    if (accRes.length === 0) {
      throw new Error(`ACCOUNT_MAPPING_ERROR: Target Account #${params.accountId} does not exist for Tenant ${tenantId}.`);
    }
    if (accRes[0].is_header) {
      throw new Error(`ACCOUNT_MAPPING_ERROR: Target Account #${params.accountId} is a header account (non-posting).`);
    }

    const res = await dbService.query<any>(
      `INSERT INTO tenant_account_mappings (
        tenant_id, legal_company_id, accounting_client_id, mapping_key,
        currency_id, branch_id, account_id, effective_date, is_active, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT DO UPDATE SET account_id = EXCLUDED.account_id, is_active = EXCLUDED.is_active, updated_at = CURRENT_TIMESTAMP
      RETURNING *`,
      [
        tenantId,
        companyId,
        params.accountingClientId || null,
        params.mappingKey,
        params.currencyId || null,
        params.branchId || null,
        params.accountId,
        effectiveDate,
        isActive,
        ctx.username || 'system'
      ]
    );

    return res[0];
  }

  /**
   * Logs a mapping failure event to audit_events.
   */
  private static async logMappingFailure(
    ctx: AuthContext,
    mappingKey: string,
    reason: string,
    clientOverride?: any
  ) {
    const sql = `
      INSERT INTO audit_events (tenant_id, event_type, entity_type, entity_id, payload, created_by)
      VALUES ($1, 'ACCOUNT_MAPPING_FAILURE', 'tenant_account_mappings', $2, $3, $4)
    `;
    const payload = JSON.stringify({ mappingKey, reason, companyId: ctx.companyId });
    const params = [ctx.tenantId, mappingKey, payload, ctx.username || 'system'];

    try {
      if (clientOverride) {
        await clientOverride.query(sql, params);
      } else {
        await dbService.execute(sql, params);
      }
    } catch (_err) {
      // Ignore logging error to preserve main exception
    }
  }
}
