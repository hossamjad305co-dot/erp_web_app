export class BIFormulaEngine {
  /**
   * Evaluates a formula for a specific row in the context of the entire dataset.
   * Enforces secure evaluations by parsing and tokenizing tokens instead of running arbitrary eval.
   */
  static evaluateRow(
    formula: string,
    row: Record<string, any>,
    rowIndex: number,
    allRows: any[],
    exchangeRates: Record<string, number> = { ILS: 1, USD: 3.7 }
  ): any {
    if (!formula) return 0;
    
    // Normalize formula
    let expr = formula.trim();

    // 1. Process Column-wide aggregates first (e.g. SUM(sales_total), AVG(cost))
    const aggregateRegex = /(SUM|AVG|COUNT|MIN|MAX)\(([_a-zA-Z0-9]+)\)/g;
    expr = expr.replace(aggregateRegex, (match, op, colKey) => {
      const values = allRows.map(r => Number(r[colKey] || 0));
      if (values.length === 0) return '0';

      switch (op) {
        case 'SUM':
          return String(values.reduce((sum, v) => sum + v, 0));
        case 'AVG':
          return String(values.reduce((sum, v) => sum + v, 0) / values.length);
        case 'COUNT':
          return String(values.length);
        case 'MIN':
          return String(Math.min(...values));
        case 'MAX':
          return String(Math.max(...values));
        default:
          return '0';
      }
    });

    // 2. Process Running totals
    const runningTotalRegex = /RUNNING_TOTAL\(([_a-zA-Z0-9]+)\)/g;
    expr = expr.replace(runningTotalRegex, (match, colKey) => {
      let sum = 0;
      for (let i = 0; i <= rowIndex; i++) {
        sum += Number(allRows[i][colKey] || 0);
      }
      return String(sum);
    });

    // 3. Process Growth and Margins
    // GROWTH(curr, prev) => ((curr - prev) / prev) * 100
    const growthRegex = /GROWTH\(([_a-zA-Z0-9]+),\s*([_a-zA-Z0-9]+)\)/g;
    expr = expr.replace(growthRegex, (match, currKey, prevKey) => {
      const currVal = Number(row[currKey] || 0);
      const prevVal = Number(row[prevKey] || 0);
      if (prevVal === 0) return '0';
      return String(((currVal - prevVal) / prevVal) * 100);
    });

    // MARGIN(revenue, cost) => ((revenue - cost) / revenue) * 100
    const marginRegex = /MARGIN\(([_a-zA-Z0-9]+),\s*([_a-zA-Z0-9]+)\)/g;
    expr = expr.replace(marginRegex, (match, revKey, costKey) => {
      const revVal = Number(row[revKey] || 0);
      const costVal = Number(row[costKey] || 0);
      if (revVal === 0) return '0';
      return String(((revVal - costVal) / revVal) * 100);
    });

    // 4. Handle Currency Conversion
    // CONVERT(amount, from_curr, to_curr)
    const convertRegex = /CONVERT\(([_a-zA-Z0-9]+),\s*([a-zA-Z]+),\s*([a-zA-Z]+)\)/g;
    expr = expr.replace(convertRegex, (match, colKey, from, to) => {
      const amount = Number(row[colKey] || 0);
      const fromRate = exchangeRates[from.toUpperCase()] || 1;
      const toRate = exchangeRates[to.toUpperCase()] || 1;
      const amountInILS = amount * fromRate;
      return String(amountInILS / toRate);
    });

    // 5. Logical functions (IF(cond, trueVal, falseVal))
    // e.g. IF(sales > 100, 1, 0)
    // Replace IF(A, B, C) with ternary A ? B : C
    while (expr.includes('IF(')) {
      const ifIdx = expr.indexOf('IF(');
      let parenthesisCount = 1;
      let endIdx = -1;
      for (let i = ifIdx + 3; i < expr.length; i++) {
        if (expr[i] === '(') parenthesisCount++;
        if (expr[i] === ')') parenthesisCount--;
        if (parenthesisCount === 0) {
          endIdx = i;
          break;
        }
      }
      if (endIdx === -1) break;

      const inner = expr.substring(ifIdx + 3, endIdx);
      // Split by comma outside any inner parentheses
      let commaIdxs: number[] = [];
      let pCount = 0;
      for (let i = 0; i < inner.length; i++) {
        if (inner[i] === '(') pCount++;
        if (inner[i] === ')') pCount--;
        if (inner[i] === ',' && pCount === 0) {
          commaIdxs.push(i);
        }
      }

      if (commaIdxs.length === 2) {
        const cond = inner.substring(0, commaIdxs[0]).trim();
        const truePart = inner.substring(commaIdxs[0] + 1, commaIdxs[1]).trim();
        const falsePart = inner.substring(commaIdxs[1] + 1).trim();
        
        const evaluatedCond = this.evaluateSimpleCondition(cond, row);
        expr = expr.substring(0, ifIdx) + (evaluatedCond ? truePart : falsePart) + expr.substring(endIdx + 1);
      } else {
        break;
      }
    }

    // 6. Replace all remaining field tokens, e.g. {sales} or sales
    // We replace `{field_name}` with the row value.
    const tokenRegex = /{([_a-zA-Z0-9]+)}/g;
    expr = expr.replace(tokenRegex, (match, colKey) => {
      return String(row[colKey] ?? 0);
    });

    // Also support field names without braces if they match row keys
    Object.keys(row).forEach(key => {
      const escapedKey = key.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
      const keyRegex = new RegExp(`\\b${escapedKey}\\b`, 'g');
      expr = expr.replace(keyRegex, String(row[key] ?? 0));
    });

    // 7. Safe math evaluation
    try {
      // Remove any characters that aren't numbers, operators, or decimals
      const cleanExpr = expr.replace(/[^0-9+\-*/().\s]/g, '');
      // Create a sandboxed evaluation function
      const fn = new Function(`return (${cleanExpr})`);
      const val = fn();
      return isFinite(val) ? val : 0;
    } catch (err) {
      console.error('Failed to parse formula math:', expr, err);
      return 0;
    }
  }

  private static evaluateSimpleCondition(cond: string, row: Record<string, any>): boolean {
    let expr = cond;
    // Replace field keys
    Object.keys(row).forEach(key => {
      const escapedKey = key.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
      const keyRegex = new RegExp(`\\b${escapedKey}\\b`, 'g');
      expr = expr.replace(keyRegex, String(row[key] ?? 0));
    });

    try {
      const cleanExpr = expr.replace(/[^0-9+\-*/().\s=><!&|]/g, '');
      // Map = to ==, and SQL syntax mappings
      const jsExpr = cleanExpr
        .replace(/=/g, '==')
        .replace(/===/g, '==')
        .replace(/!==/g, '!=')
        .replace(/<>/g, '!=');

      const fn = new Function(`return (${jsExpr})`);
      return Boolean(fn());
    } catch {
      return false;
    }
  }
}
