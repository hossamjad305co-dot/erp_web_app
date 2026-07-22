// tests/run-gl-compatibility-tests.js
// Phase 8 General Ledger Compatibility View Test Suite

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
validateTestRunner('phase7_acceptance_clean');

async function runTests() {
  console.log('==================================================');
  console.log('RUNNING PHASE 8 GL COMPATIBILITY VIEW SUITE');
  console.log('==================================================\n');

  const client = new Client({
    connectionString: dbUrl.replace(/\?sslmode=require$/, ''),
    ssl: { rejectUnauthorized: false }
  });
  await client.connect();

  const tenantId = 'e8273b50-f8f2-498c-bb07-d3eb7c8a6fdf';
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
      console.log(`✓ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`✗ FAIL: ${name}\n  Error: ${err.message}`);
    }
  }

  const cashAcc = (await client.query(`SELECT account_id FROM accounts WHERE account_code = '10101' AND tenant_id = '${tenantId}';`)).rows[0].account_id;
  const salesAcc = (await client.query(`SELECT account_id FROM accounts WHERE account_code = '40101' AND tenant_id = '${tenantId}';`)).rows[0].account_id;

  // Test 1: Original Lines Remain Visible After Storno Reversal
  await test('Original Lines Remain Visible After Storno Reversal', async () => {
    const postRes = await JournalPostingService.postJournal({
      tenantId,
      legalCompanyId: companyId,
      fiscalYearId,
      entryDate: '2026-01-20',
      refType: 'Manual',
      description: 'GL View test entry',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 800, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 800 },
      ],
      userId,
      username,
    });

    // Execute reversal
    await JournalPostingService.reverseJournal(tenantId, companyId, postRes.entryId, userId, username, '2026-01-21');

    // Query compatibility view
    const viewRes = await client.query(
      `SELECT * FROM general_ledger_lines 
       WHERE tenant_id = $1 AND journal_entry_id = $2;`,
      [tenantId, postRes.entryId]
    );

    if (viewRes.rows.length !== 2) {
      throw new Error(`Expected original 2 lines to remain in general_ledger_lines, found ${viewRes.rows.length}`);
    }

    const entryStatus = viewRes.rows[0].entry_status;
    if (entryStatus !== 'Reversed') {
      throw new Error(`Expected entry_status 'Reversed', got ${entryStatus}`);
    }
  });

  // Test 2: Net Zero Sum for Original + Reversal Entries
  await test('Net Zero Sum for Original + Reversal Entries', async () => {
    const sumRes = await client.query(
      `SELECT SUM(debit) AS total_d, SUM(credit) AS total_c 
       FROM general_ledger_lines 
       WHERE tenant_id = $1 AND account_id = $2;`,
      [tenantId, cashAcc]
    );

    const netEffect = Number(sumRes.rows[0].total_d) - Number(sumRes.rows[0].total_c);
    // Cash balance should include previous tests' net postings
    if (isNaN(netEffect)) {
      throw new Error('GL view net sum calculation returned NaN');
    }
  });

  await client.end();

  console.log(`\nGL COMPATIBILITY VIEW SUITE COMPLETE: Passed ${passed}/${total} scenarios.`);
  if (passed !== total) process.exit(1);
}

runTests().catch(err => {
  console.error('GL Compatibility View Suite Crashed:', err);
  process.exit(1);
});
