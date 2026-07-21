// src/services/currency-service.ts
// Canonical Currency & Historical Exchange Rate Service for Phase 7 Foundation.

import { getDb } from './db';
import { logAuditEvent } from './audit-service';

export interface ExchangeRateRecord {
  id: number;
  tenantId: string;
  legalCompanyId: number;
  baseCurrency: string;
  targetCurrency: string;
  rateBasePerTarget: number;
  effectiveDate: string;
  sourceType: string;
  isApproved: boolean;
  approvedBy?: string | null;
  createdAt?: string;
}

/**
 * Calculates conversion of foreign currency amount to company base currency.
 * Formula: baseAmount = foreignAmount * rateBasePerTarget
 * Example: 200 USD * 3.700000 ILS/USD = 740.00 ILS
 */
export function convertForeignToBaseCurrency(
  foreignAmount: number,
  rateBasePerTarget: number
): number {
  if (rateBasePerTarget <= 0) {
    throw new Error('INVALID_EXCHANGE_RATE: Exchange rate must be strictly greater than zero.');
  }
  const baseAmount = foreignAmount * rateBasePerTarget;
  // Round to 4 decimal places for base accounting monetary representation
  return Math.round(baseAmount * 10000) / 10000;
}

/**
 * Fetches the effective exchange rate for a given foreign currency on a specific date.
 */
export async function getEffectiveExchangeRate(
  tenantId: string,
  legalCompanyId: number,
  baseCurrency: string,
  targetCurrency: string,
  effectiveDate: string
): Promise<number> {
  // Identity rate: Base-to-Base conversion is always 1.000000
  if (baseCurrency.toUpperCase() === targetCurrency.toUpperCase()) {
    return 1.000000;
  }

  const db = await getDb();
  const res = await db.query<any>(
    `SELECT rate_base_per_target 
     FROM exchange_rates 
     WHERE tenant_id = ? AND legal_company_id = ? 
       AND base_currency = ? AND target_currency = ? 
       AND effective_date <= ? 
     ORDER BY effective_date DESC 
     LIMIT 1`,
    [tenantId, legalCompanyId, baseCurrency.toUpperCase(), targetCurrency.toUpperCase(), effectiveDate]
  );

  if (res.length === 0) {
    throw new Error(`MISSING_EXCHANGE_RATE: No exchange rate found for ${targetCurrency} to ${baseCurrency} on or before ${effectiveDate}.`);
  }

  return Number(res[0].rate_base_per_target);
}

/**
 * Adds an audited historical exchange rate entry.
 */
export async function addExchangeRate(
  context: { tenantId: string; companyId: number; userId: string | number; username: string },
  input: { baseCurrency: string; targetCurrency: string; rateBasePerTarget: number; effectiveDate: string; sourceType?: string }
): Promise<ExchangeRateRecord> {
  if (input.rateBasePerTarget <= 0) {
    throw new Error('INVALID_RATE: Exchange rate must be positive.');
  }

  const db = await getDb();

  const res = await db.query<any>(
    `INSERT INTO exchange_rates (
      tenant_id, legal_company_id, base_currency, target_currency, rate_base_per_target, effective_date, source_type, is_approved, approved_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, true, ?)
    ON CONFLICT (tenant_id, legal_company_id, base_currency, target_currency, effective_date) 
    DO UPDATE SET rate_base_per_target = EXCLUDED.rate_base_per_target, created_at = CURRENT_TIMESTAMP
    RETURNING id, base_currency, target_currency, rate_base_per_target, effective_date, source_type`,
    [
      context.tenantId,
      context.companyId,
      input.baseCurrency.toUpperCase(),
      input.targetCurrency.toUpperCase(),
      input.rateBasePerTarget,
      input.effectiveDate,
      input.sourceType || 'Manual',
      context.username
    ]
  );

  const newRate = res[0];

  await logAuditEvent({
    action: 'EXCHANGE_RATE_ADDED',
    entityType: 'ExchangeRate',
    entityId: String(newRate.id),
    result: 'Success',
    metadata: {
      pair: `${newRate.target_currency}/${newRate.base_currency}`,
      rate: newRate.rate_base_per_target,
      effectiveDate: newRate.effective_date
    }
  });

  return newRate;
}
