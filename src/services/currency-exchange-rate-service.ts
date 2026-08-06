// src/services/currency-exchange-rate-service.ts
import { PoolClient } from 'pg';

export class CurrencyExchangeRateService {
  /**
   * Adds or updates a dated exchange rate with historical immutability.
   */
  static async addExchangeRate(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    fromCurrency: string,
    toCurrency: string,
    effectiveDate: Date | string,
    rate: number,
    userId?: string
  ) {
    if (rate <= 0 || isNaN(rate)) {
      throw new Error(`INVALID_EXCHANGE_RATE: Exchange rate must be greater than zero.`);
    }

    const effDate = new Date(effectiveDate);
    if (isNaN(effDate.getTime())) {
      throw new Error(`INVALID_EFFECTIVE_DATE: Invalid effective date provided.`);
    }

    // Check highest version
    const versionRes = await client.query(
      `SELECT MAX(version) as max_v FROM exchange_rates
       WHERE tenant_id = $1 AND (legal_company_id = $2 OR legal_company_id IS NULL)
         AND from_currency = $3 AND to_currency = $4`,
      [tenantId, legalCompanyId, fromCurrency, toCurrency]
    );

    const nextVersion = (versionRes.rows[0].max_v || 0) + 1;

    const res = await client.query(
      `INSERT INTO exchange_rates (
        tenant_id, legal_company_id, from_currency, to_currency, effective_date, rate, rate_source, version, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, 'Manual', $7, $8)
      RETURNING id, tenant_id, legal_company_id, from_currency, to_currency, effective_date, rate, version`,
      [tenantId, legalCompanyId, fromCurrency, toCurrency, effDate.toISOString(), rate, nextVersion, userId || null]
    );

    return res.rows[0];
  }

  /**
   * Selects historical rate by transaction date.
   */
  static async getRateForDate(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    fromCurrency: string,
    toCurrency: string,
    transactionDate: Date | string
  ) {
    if (fromCurrency === toCurrency) {
      return 1.0;
    }

    const txDate = new Date(transactionDate).toISOString();

    const res = await client.query(
      `SELECT rate FROM exchange_rates
       WHERE tenant_id = $1 AND (legal_company_id = $2 OR legal_company_id IS NULL)
         AND from_currency = $3 AND to_currency = $4
         AND effective_date <= $5
       ORDER BY effective_date DESC, version DESC
       LIMIT 1`,
      [tenantId, legalCompanyId, fromCurrency, toCurrency, txDate]
    );

    if (res.rows.length === 0) {
      throw new Error(`EXCHANGE_RATE_NOT_FOUND: No exchange rate found for ${fromCurrency} -> ${toCurrency} on or before date '${txDate}'.`);
    }

    return parseFloat(res.rows[0].rate);
  }

  /**
   * Sets company base currency in settings table.
   */
  static async setCompanyBaseCurrency(
    client: PoolClient,
    tenantId: string,
    companyId: number,
    currencyCode: string
  ) {
    const validCurrencies = ['ILS', 'USD', 'JOD', 'EUR', 'GBP', 'SAR', 'AED'];
    if (!validCurrencies.includes(currencyCode.toUpperCase())) {
      throw new Error(`INVALID_CURRENCY_CODE: Currency '${currencyCode}' is not supported.`);
    }

    await client.query(
      `INSERT INTO settings (company_id, name, value)
       VALUES ($1, 'Base Currency', $2)
       ON CONFLICT (company_id, name) DO UPDATE SET value = EXCLUDED.value`,
      [companyId, currencyCode.toUpperCase()]
    );

    return { companyId, baseCurrency: currencyCode.toUpperCase() };
  }
}
