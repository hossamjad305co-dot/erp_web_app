export class ERPFormatter {
  static normalizeDigitsToLatin(str: string | number | undefined | null): string {
    if (str === undefined || str === null) return '';
    return String(str)
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)) // Arabic-Indic digits
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776)); // Persian digits
  }

  static formatNumber(val: number | string | undefined | null, locale: string = 'ar', decimalPlaces: number = 2): string {
    if (val === undefined || val === null || val === '') return '-';
    const normalized = typeof val === 'string' ? this.normalizeDigitsToLatin(val) : val;
    const num = typeof normalized === 'string' ? parseFloat(normalized) : normalized;
    if (isNaN(num)) return '-';
    
    try {
      return num.toLocaleString(locale, {
        minimumFractionDigits: decimalPlaces,
        maximumFractionDigits: decimalPlaces,
        numberingSystem: 'latn'
      });
    } catch {
      return num.toFixed(decimalPlaces);
    }
  }

  static formatCurrency(
    val: number | string | undefined | null,
    locale: string = 'ar',
    currencyCode: 'ILS' | 'USD' | 'JOD' | string = 'ILS',
    options?: Intl.NumberFormatOptions
  ): string {
    if (val === undefined || val === null || val === '') return '-';
    const normalized = typeof val === 'string' ? this.normalizeDigitsToLatin(val) : val;
    const num = typeof normalized === 'string' ? parseFloat(normalized) : normalized;
    if (isNaN(num)) return '-';

    try {
      return num.toLocaleString(locale, {
        style: 'currency',
        currency: currencyCode,
        numberingSystem: 'latn',
        ...options
      });
    } catch {
      const sym = currencyCode === 'ILS' ? '₪' : currencyCode === 'USD' ? '$' : 'JD';
      const formattedNum = this.formatNumber(num, locale, 2);
      return locale === 'ar' ? `${formattedNum} ${sym}` : `${sym}${formattedNum}`;
    }
  }

  static formatPercentage(val: number | string | undefined | null, locale: string = 'ar', decimalPlaces: number = 2): string {
    const formattedNum = this.formatNumber(val, locale, decimalPlaces);
    if (formattedNum === '-') return '-';
    return `${formattedNum}%`;
  }

  static formatQuantity(val: number | string | undefined | null, locale: string = 'ar', decimalPlaces: number = 0): string {
    return this.formatNumber(val, locale, decimalPlaces);
  }

  static formatDocumentNumber(val: string | undefined | null): string {
    if (val === undefined || val === null) return '';
    return this.normalizeDigitsToLatin(val);
  }

  static formatDate(dateStr: string | Date | undefined | null, locale: string = 'ar'): string {
    if (!dateStr) return '-';
    try {
      const normalized = typeof dateStr === 'string' ? this.normalizeDigitsToLatin(dateStr) : dateStr;
      const date = typeof normalized === 'string' ? new Date(normalized) : normalized;
      if (isNaN(date.getTime())) return String(dateStr);
      
      return date.toLocaleDateString(locale, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        numberingSystem: 'latn'
      });
    } catch {
      return String(dateStr);
    }
  }

  static formatDateTime(dateStr: string | Date | undefined | null, locale: string = 'ar'): string {
    if (!dateStr) return '-';
    try {
      const normalized = typeof dateStr === 'string' ? this.normalizeDigitsToLatin(dateStr) : dateStr;
      const date = typeof normalized === 'string' ? new Date(normalized) : normalized;
      if (isNaN(date.getTime())) return String(dateStr);
      
      return date.toLocaleString(locale, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        numberingSystem: 'latn'
      });
    } catch {
      return String(dateStr);
    }
  }

  static formatTime(dateStr: string | Date | undefined | null, locale: string = 'ar'): string {
    if (!dateStr) return '-';
    try {
      const normalized = typeof dateStr === 'string' ? this.normalizeDigitsToLatin(dateStr) : dateStr;
      const date = typeof normalized === 'string' ? new Date(normalized) : normalized;
      if (isNaN(date.getTime())) return String(dateStr);
      
      return date.toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        numberingSystem: 'latn'
      });
    } catch {
      return String(dateStr);
    }
  }
}
