import { ERPFormatter } from '../formatter';

export class BIFormatter {
  static formatDate(dateStr: string | Date | undefined | null, locale: string): string {
    return ERPFormatter.formatDate(dateStr, locale);
  }

  static formatNumber(val: number | string | undefined | null, locale: string, decimalPlaces: number = 2): string {
    return ERPFormatter.formatNumber(val, locale, decimalPlaces);
  }

  static formatCurrency(val: number | string | undefined | null, locale: string, currencySymbol: string = '₪'): string {
    // Legacy support using symbol mapping
    const code = currencySymbol === '₪' ? 'ILS' : currencySymbol === '$' ? 'USD' : 'JOD';
    return ERPFormatter.formatCurrency(val, locale, code);
  }

  static formatPercent(val: number | string | undefined | null, locale: string): string {
    return ERPFormatter.formatPercentage(val, locale);
  }
}
