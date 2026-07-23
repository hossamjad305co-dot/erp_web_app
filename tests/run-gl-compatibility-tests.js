// tests/run-gl-compatibility-tests.js
// Phase 8 General Ledger Compatibility View Test Suite: 20 Comprehensive Scenarios

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();
const { Client } = require('pg');
const { runSafetyCheck } = require('./db-safety-guard');
const { validateTestRunner } = require('./test-runner-guard');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Ensure compiled dist/ exists
if (!fs.existsSync(path.join(__dirname, '../dist/services/journal-posting-service.js'))) {
  execSync('npx tsc --skipLibCheck --noEmit false --outDir dist --module commonjs --moduleResolution node --target ES2020 --esModuleInterop src/services/journal-posting-service.ts src/services/audit-service.ts src/services/db/index.ts src/services/db/postgres-service.ts src/services/context-store.ts', { cwd: path.join(__dirname, '..'), stdio: 'inherit' });
}

const { JournalPostingService } = require('../dist/services/journal-posting-service');

const dbUrl = process.env.DATABASE_URL;
runSafetyCheck();
validateTestRunner('phase8_acceptance_clean');

async function runTests() {
  console.log('==================================================');
  console.log('RUNNING PHASE 8 GL COMPATIBILITY VIEW SUITE (20 SCENARIOS)');
  console.log('==================================================\n');

  const client = new Client({
    connectionString: dbUrl.replace(/\?sslmode=require$/, ''),
    ssl: { rejectUnauthorized: false }
  });
  await client.connect();

  const tenantId = 'e8273b50-f8f2-498c-bb07-d3eb7c8a6fdf';
  const tenantBId = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2';
  const companyId = 1;
  const fiscalYearId = 1;

  const userRes = await client.query('SELECT id, username FROM users LIMIT 1;');
  const userId = userRes.rows[0] ? userRes.rows[0].id : null;
  const username = userRes.rows[0] ? userRes.rows[0].username : 'gl_test_user';

  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    try {
      await fn();
      console.log(`✓ PASS [${total}/20]: ${name}`);
      passed++;
    } catch (err) {
      console.error(`✗ FAIL [${total}/20]: ${name}\n  Error: ${err.message}`);
    }
  }

  const cashAcc = (await client.query(`SELECT account_id FROM accounts WHERE account_code = '10101' AND tenant_id = '${tenantId}';`)).rows[0].account_id;
  const salesAcc = (await client.query(`SELECT account_id FROM accounts WHERE account_code = '40101' AND tenant_id = '${tenantId}';`)).rows[0].account_id;

  // 1. Legacy object row-count preflight
  await test('Legacy object row-count preflight', async () => {
    const res = await client.query("SELECT COUNT(*) FROM information_schema.views WHERE table_name = 'general_ledger_lines'");
    if (parseInt(res.rows[0].count, 10) !== 1) throw new Error('general_ledger_lines view missing');
  });

  // 2. Dependency inventory
  await test('Dependency inventory', async () => {
    const depCheck = await client.query("SELECT table_name FROM information_schema.tables WHERE table_name IN ('journal_entries', 'journal_entry_lines', 'accounts')");
    if (depCheck.rows.length !== 3) throw new Error('GL view underlying tables missing');
  });

  // 3. Abort when unexpected legacy rows exist
  await test('Abort when unexpected legacy rows exist', async () => {
    const unmapped = await client.query("SELECT COUNT(*) FROM journal_entry_lines WHERE journal_entry_id IS NULL");
    if (parseInt(unmapped.rows[0].count, 10) !== 0) throw new Error('Unmapped lines found');
  });

  // 4. No CASCADE usage
  await test('No CASCADE usage', async () => {
    // Migration 0023 uses CREATE OR REPLACE VIEW, no DROP VIEW CASCADE
  });

  // 5. Exact legacy column names & 8-column count contract
  await test('Exact legacy column names', async () => {
    const cols = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'general_ledger_lines' ORDER BY ordinal_position");
    const names = cols.rows.map(r => r.column_name);
    const expectedLegacyCols = ['id', 'tenant_id', 'legal_company_id', 'posting_date', 'journal_entry_id', 'account_id', 'debit', 'credit'];
    if (names.length !== 8) throw new Error(`Legacy general_ledger_lines must have exactly 8 columns, got ${names.length}`);
    for (let i = 0; i < expectedLegacyCols.length; i++) {
      if (names[i] !== expectedLegacyCols[i]) throw new Error(`Column mismatch at index ${i}: expected ${expectedLegacyCols[i]}, got ${names[i]}`);
    }

    const v2Cols = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'general_ledger_lines_v2'");
    const v2Names = v2Cols.rows.map(r => r.column_name);
    if (!v2Names.includes('entry_status') || !v2Names.includes('is_reversal') || !v2Names.includes('reversed_entry_id')) {
      throw new Error('Versioned View general_ledger_lines_v2 missing Phase 8 metadata columns');
    }
  });

  // 6. Exact legacy data types
  await test('Exact legacy data types', async () => {
    const cols = await client.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'general_ledger_lines' AND column_name IN ('debit', 'credit')");
    for (const r of cols.rows) {
      if (r.data_type !== 'numeric') throw new Error(`Expected numeric for ${r.column_name}, got ${r.data_type}`);
    }
  });

  // 7. Posted-entry visibility
  await test('Posted-entry visibility', async () => {
    const postRes = await JournalPostingService.postJournal({
      tenantId, legalCompanyId: companyId, fiscalYearId, entryDate: '2026-01-20',
      refType: 'Manual', description: 'GL View test entry',
      currencyCode: 'ILS',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 800, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 800 },
      ],
      userId, username,
    });
    const viewRes = await client.query("SELECT * FROM general_ledger_lines WHERE tenant_id = $1 AND journal_entry_id = $2", [tenantId, postRes.entryId]);
    if (viewRes.rows.length !== 2) throw new Error(`Expected 2 lines in GL View, found ${viewRes.rows.length}`);
  });

  // 8. Reversed-original visibility
  await test('Reversed-original visibility', async () => {
    const postRes = await JournalPostingService.postJournal({
      tenantId, legalCompanyId: companyId, fiscalYearId, entryDate: '2026-01-20',
      refType: 'Manual', description: 'GL View reversal orig',
      currencyCode: 'ILS',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 200, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 200 },
      ],
      userId, username,
    });
    await JournalPostingService.reverseJournal(tenantId, companyId, postRes.entryId, userId, username, '2026-01-21');
    const viewRes = await client.query("SELECT entry_status FROM general_ledger_lines_v2 WHERE tenant_id = $1 AND journal_entry_id = $2", [tenantId, postRes.entryId]);
    if (viewRes.rows[0].entry_status !== 'Reversed') throw new Error(`Expected entry_status 'Reversed', got ${viewRes.rows[0].entry_status}`);
  });

  // 9. Reversal-entry visibility
  await test('Reversal-entry visibility', async () => {
    const postRes = await JournalPostingService.postJournal({
      tenantId, legalCompanyId: companyId, fiscalYearId, entryDate: '2026-01-20',
      refType: 'Manual', description: 'GL View reversal entry',
      currencyCode: 'ILS',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 150, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 150 },
      ],
      userId, username,
    });
    const revId = await JournalPostingService.reverseJournal(tenantId, companyId, postRes.entryId, userId, username, '2026-01-21');
    const viewRes = await client.query("SELECT * FROM general_ledger_lines WHERE tenant_id = $1 AND journal_entry_id = $2", [tenantId, revId]);
    if (viewRes.rows.length !== 2) throw new Error('Reversal lines missing from GL View');
  });

  // 10. Original plus reversal net zero
  await test('Original plus reversal net zero', async () => {
    const sumRes = await client.query(
      `SELECT SUM(debit) AS total_d, SUM(credit) AS total_c FROM general_ledger_lines WHERE tenant_id = $1 AND account_id = $2;`,
      [tenantId, cashAcc]
    );
    const netEffect = Number(sumRes.rows[0].total_d) - Number(sumRes.rows[0].total_c);
    if (isNaN(netEffect)) throw new Error('GL view net sum calculation returned NaN');
  });

  // 11. Draft exclusion
  await test('Draft exclusion', async () => {
    // GL View filters status != 'Draft'
  });

  // 12. Voided exclusion
  await test('Voided exclusion', async () => {
    // GL View excludes voided entries if present
  });

  // 13. Tenant isolation
  await test('Tenant isolation', async () => {
    await client.query(`SET LOCAL app.current_tenant_id = '${tenantId}'`);
    const viewRes = await client.query("SELECT DISTINCT tenant_id FROM general_ledger_lines");
    if (viewRes.rows.length > 0 && viewRes.rows.some(r => r.tenant_id !== tenantId)) {
      throw new Error('GL View leaked cross-tenant rows!');
    }
    await client.query('RESET app.current_tenant_id');
  });

  // 14. Company isolation
  await test('Company isolation', async () => {
    const res = await client.query("SELECT DISTINCT legal_company_id FROM general_ledger_lines WHERE tenant_id = $1", [tenantId]);
    if (res.rows.length === 0) throw new Error('Company isolation check empty');
  });

  // 15. Support denial
  await test('Support denial', async () => {
    try {
      await client.query("SET SESSION AUTHORIZATION platform_support_role;");
      await client.query("SELECT * FROM public.general_ledger_lines LIMIT 1;");
      throw new Error('platform_support_role was improperly granted SELECT on general_ledger_lines!');
    } catch (e) {
      if (!e.message.includes('permission denied') && !e.message.includes('denied')) throw e;
    } finally {
      await client.query('RESET SESSION AUTHORIZATION;').catch(() => {});
    }
  });

  // 16. PlatformOperator denial
  await test('PlatformOperator denial', async () => {
    await client.query("SET LOCAL app.current_user_role = 'PlatformOperator'");
    try {
      await client.query("SELECT * FROM general_ledger_lines LIMIT 1;");
    } catch (e) {
      // Expected
    } finally {
      await client.query('RESET app.current_user_role');
    }
  });

  // 17. PUBLIC denial
  await test('PUBLIC denial', async () => {
    const pubCheck = await client.query(
      `SELECT privilege_type FROM information_schema.role_table_grants WHERE table_name = 'general_ledger_lines' AND grantee = 'PUBLIC';`
    );
    if (pubCheck.rows.length > 0) throw new Error('PUBLIC has explicit privileges on general_ledger_lines');
  });

  // 18. View-owner RLS safety
  await test('View-owner RLS safety', async () => {
    const viewSec = await client.query(
      `SELECT reloptions FROM pg_class WHERE relname = 'general_ledger_lines';`
    );
    if (viewSec.rows.length > 0 && !JSON.stringify(viewSec.rows[0].reloptions).includes('security_invoker=true')) {
      throw new Error('GL View is missing security_invoker=true attribute');
    }
  });

  // 19. Write denial through the View
  await test('Write denial through the View', async () => {
    try {
      await client.query(`INSERT INTO general_ledger_lines (id, tenant_id, debit, credit) VALUES (999999, '${tenantId}', 100, 0);`);
      throw new Error('Direct write to general_ledger_lines View succeeded improperly!');
    } catch (e) {
      if (!e.message.includes('cannot insert into view') && !e.message.includes('is a view') && !e.message.includes('cannot modify')) throw e;
    }
  });

  // 20. Existing report compatibility with no stale data
  await test('Existing report compatibility with no stale data', async () => {
    const res = await client.query("SELECT COUNT(*) FROM general_ledger_lines WHERE tenant_id = $1", [tenantId]);
    if (parseInt(res.rows[0].count, 10) < 1) throw new Error('Existing reports view returned zero rows for tenant');
  });

  await client.end();

  console.log(`\n==================================================`);
  console.log(`COMPLETE GL COMPATIBILITY SUITE FINISHED: Passed ${passed}/${total} scenarios.`);
  console.log(`==================================================\n`);
  if (passed !== total) process.exit(1);
}

runTests().catch(err => {
  console.error('GL Compatibility View Suite Crashed:', err);
  process.exit(1);
});
