export class BIQuerySecurity {
  private static readonly ALLOWED_TABLES = new Set([
    'customers',
    'suppliers',
    'products',
    'sales_invoices',
    'sales_invoice_items',
    'purchase_invoices',
    'purchase_invoice_items',
    'inventory_movements',
    'cashbox_transactions',
    'expenses',
    'journal_entries',
    'journal_entry_lines',
    'employees',
    'payroll_runs',
    'payroll_items',
    'fixed_assets',
    'sales_returns',
    'sales_return_items',
    'purchase_returns',
    'purchase_return_items'
  ]);

  private static readonly DISALLOWED_SQL_KEYWORDS = [
    ';',
    '--',
    '/*',
    '*/',
    'insert',
    'update',
    'delete',
    'drop',
    'truncate',
    'alter',
    'create',
    'grant',
    'revoke',
    'union',
    'exec',
    'execute',
    'information_schema',
    'pg_sleep',
    'sleep'
  ];

  /**
   * Validates a custom report query configuration.
   * Throws an error if any security rules are violated.
   */
  static validateCustomQuery(config: {
    baseTable: string;
    fields: string[];
    joins?: { table: string; on: string }[];
    where?: string;
  }): void {
    // 1. Enforce allowed base table
    const baseTableClean = config.baseTable.toLowerCase().trim();
    if (!this.ALLOWED_TABLES.has(baseTableClean)) {
      throw new Error(`Forbidden base table: ${config.baseTable}`);
    }

    // 2. Enforce allowed joined tables
    if (config.joins && config.joins.length > 0) {
      for (const join of config.joins) {
        const joinTableClean = join.table.toLowerCase().trim();
        if (!this.ALLOWED_TABLES.has(joinTableClean)) {
          throw new Error(`Forbidden joined table: ${join.table}`);
        }

        // Validate the join condition matches basic column joins, preventing arbitrary SQL injection
        const cleanOn = join.on.toLowerCase();
        this.checkForSqlInjection(cleanOn);
        if (!cleanOn.includes('.') || !cleanOn.includes('=')) {
          throw new Error(`Invalid join condition: ${join.on}`);
        }
      }
    }

    // 3. Check fields lists
    for (const field of config.fields) {
      this.checkForSqlInjection(field);
      // Validate field doesn't contain space, parentheses or special operations except basic alphanumeric or dots
      if (/[^a-zA-Z0-9_*.]/.test(field)) {
        throw new Error(`Invalid field name format: ${field}`);
      }
    }

    // 4. Validate filter expression
    if (config.where) {
      this.checkForSqlInjection(config.where);
      // Ensure parenthesis matching
      let pCount = 0;
      for (const char of config.where) {
        if (char === '(') pCount++;
        if (char === ')') pCount--;
      }
      if (pCount !== 0) {
        throw new Error(`Unbalanced parentheses in query filter.`);
      }
    }
  }

  /**
   * Direct check for SQL injection patterns
   */
  static checkForSqlInjection(text: string): void {
    const cleanText = text.toLowerCase();
    for (const keyword of this.DISALLOWED_SQL_KEYWORDS) {
      // For keywords, check word boundary
      if (keyword.startsWith('/') || keyword.startsWith('*') || keyword === ';' || keyword === '--') {
        if (cleanText.includes(keyword)) {
          throw new Error(`Security Violation: Unsafe character sequence '${keyword}' found.`);
        }
      } else {
        const regex = new RegExp(`\\b${keyword}\\b`, 'i');
        if (regex.test(cleanText)) {
          throw new Error(`Security Violation: Unsafe SQL keyword '${keyword}' found.`);
        }
      }
    }
  }
}
