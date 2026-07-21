const assert = require('assert');

function sanitizeSpreadsheetValue(val) {
  if (typeof val === 'number' || val === null || val === undefined || typeof val === 'boolean') {
    return val;
  }
  if (typeof val === 'string') {
    if (val.length > 0 && ['=', '+', '-', '@', '\t', '\r'].includes(val[0])) {
      if (!isNaN(Number(val)) && val.trim() !== '') {
        return val;
      }
      return `'${val}`;
    }
  }
  return val;
}

console.log('=== RUNNING SPREADSHEET FORMULA-INJECTION PROTECTION TESTS ===');

// 1. Formula triggers should be sanitized with a leading single quote
assert.strictEqual(sanitizeSpreadsheetValue('=CMD("calc")'), "'=CMD(\"calc\")");
assert.strictEqual(sanitizeSpreadsheetValue('+DDE("cmd";"/C calc";"!")'), "'+DDE(\"cmd\";\"/C calc\";\"!\")");
assert.strictEqual(sanitizeSpreadsheetValue('-Customer Name'), "'-Customer Name");
assert.strictEqual(sanitizeSpreadsheetValue('@SUM(1,2)'), "'@SUM(1,2)");
assert.strictEqual(sanitizeSpreadsheetValue('\tTabTrigger'), "'\tTabTrigger");
assert.strictEqual(sanitizeSpreadsheetValue('\rCarriageReturnTrigger'), "'\rCarriageReturnTrigger");

// 2. Pure numbers (both number type and valid signed numeric strings) must NOT be altered
assert.strictEqual(sanitizeSpreadsheetValue(1500.5), 1500.5);
assert.strictEqual(sanitizeSpreadsheetValue(-2500), -2500);
assert.strictEqual(sanitizeSpreadsheetValue(0), 0);
assert.strictEqual(sanitizeSpreadsheetValue('-1500.50'), '-1500.50');
assert.strictEqual(sanitizeSpreadsheetValue('+100.00'), '+100.00');

// 3. Normal text strings must remain unchanged
assert.strictEqual(sanitizeSpreadsheetValue('Al-Baraka Company'), 'Al-Baraka Company');
assert.strictEqual(sanitizeSpreadsheetValue('INV-2026-001'), 'INV-2026-001');

// 4. Non-string types (null, undefined, boolean) must remain unchanged
assert.strictEqual(sanitizeSpreadsheetValue(null), null);
assert.strictEqual(sanitizeSpreadsheetValue(undefined), undefined);
assert.strictEqual(sanitizeSpreadsheetValue(true), true);

console.log('🎉 ALL SPREADSHEET FORMULA-INJECTION PROTECTION TESTS PASSED SUCCESSFULLY!');
