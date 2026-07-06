export class BIFormatter {
  static formatDate(dateStr: string | Date | undefined, locale: string): string {
    if (!dateStr) return '-';
    try {
      const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
      if (isNaN(date.getTime())) return String(dateStr);
      
      return date.toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return String(dateStr);
    }
  }

  static formatNumber(val: number | string | undefined | null, locale: string, decimalPlaces: number = 2): string {
    if (val === undefined || val === null) return '-';
    const num = typeof val === 'string' ? parseFloat(val) : val;
    if (isNaN(num)) return '-';
    
    try {
      return num.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', {
        minimumFractionDigits: decimalPlaces,
        maximumFractionDigits: decimalPlaces
      });
    } catch {
      return num.toFixed(decimalPlaces);
    }
  }

  static formatCurrency(val: number | string | undefined | null, locale: string, currencySymbol: string = '₪'): string {
    const formattedNum = this.formatNumber(val, locale, 2);
    if (formattedNum === '-') return '-';
    return locale === 'ar' ? `${formattedNum} ${currencySymbol}` : `${currencySymbol}${formattedNum}`;
  }

  static formatPercent(val: number | string | undefined | null, locale: string): string {
    const formattedNum = this.formatNumber(val, locale, 2);
    if (formattedNum === '-') return '-';
    return `${formattedNum}%`;
  }
}
