// tests/run-phase-8-validation.js
// Phase 8 Validation Suite: Core Accounting Engine & Double-Entry Invariants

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
  execSync('npx tsc --skipLibCheck --noEmit false --outDir dist --module commonjs --moduleResolution node --target ES2020 --esModuleInterop src/services/journal-posting-service.ts src/services/security-outbox-worker.ts src/services/adapters/manual-jv-adapter.ts src/services/adapters/sales-invoice-adapter.ts src/services/adapters/purchase-invoice-adapter.ts src/services/adapters/receipt-voucher-adapter.ts src/services/adapters/payment-voucher-adapter.ts src/services/adapters/expense-voucher-adapter.ts src/services/adapters/payroll-journal-adapter.ts src/services/adapters/inventory-movement-adapter.ts src/services/adapters/opening-balance-adapter.ts src/services/adapters/adjustment-adapter.ts src/services/audit-service.ts src/services/db/index.ts src/services/db/postgres-service.ts src/services/subscription-service.ts src/services/context-store.ts', { cwd: path.join(__dirname, '..'), stdio: 'inherit' });
}

const { JournalPostingService } = require('../dist/services/journal-posting-service');
const { ManualJVAdapter } = require('../dist/services/adapters/manual-jv-adapter');

const dbUrl = process.env.DATABASE_URL;
runSafetyCheck();
validateTestRunner('phase8_acceptance_clean');

async function runTests() {
  console.log('==================================================');
  console.log('RUNNING PHASE 8 ACCOUNTING ENGINE VALIDATION SUITE');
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
  const userId = userRes.rows[0] ? userRes.rows[0].id : 1;
  const username = userRes.rows[0] ? userRes.rows[0].username : 'test_accountant';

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

  // Setup accounts & period fixture
  const periodCheck = await client.query(`SELECT id FROM fiscal_periods WHERE tenant_id = '${tenantId}' AND legal_company_id = ${companyId} LIMIT 1;`);
  if (periodCheck.rows.length === 0) {
    await client.query(`
      INSERT INTO fiscal_periods (tenant_id, legal_company_id, fiscal_year_id, period_number, period_name, start_date, end_date, status)
      VALUES ('${tenantId}', ${companyId}, ${fiscalYearId}, 1, 'Jan 2026', '2026-01-01', '2026-01-31', 'Open');
    `);
  }

  await client.query(`
    INSERT INTO accounts (tenant_id, legal_company_id, company_id, account_code, name_ar, name_en, account_type, nature, currency, current_balance)
    VALUES 
      ('${tenantId}', ${companyId}, 1, '10101', 'الصندوق', 'Cash', 'Asset', 'Debit', 'ILS', 1000.00),
      ('${tenantId}', ${companyId}, 1, '40101', 'المبيعات', 'Sales', 'Revenue', 'Credit', 'ILS', 5000.00),
      ('${tenantId}', ${companyId}, 1, '30101', 'الأرباح المدورة', 'Retained Earnings', 'Equity', 'Credit', 'ILS', 0.00)
    ON CONFLICT DO NOTHING;

    UPDATE accounts SET is_system_reserved = true WHERE account_code = '30101' AND tenant_id = '${tenantId}';
  `);

  const cashAcc = (await client.query(`SELECT account_id FROM accounts WHERE account_code = '10101' AND tenant_id = '${tenantId}';`)).rows[0].account_id;
  const salesAcc = (await client.query(`SELECT account_id FROM accounts WHERE account_code = '40101' AND tenant_id = '${tenantId}';`)).rows[0].account_id;
  const retAcc = (await client.query(`SELECT account_id FROM accounts WHERE account_code = '30101' AND tenant_id = '${tenantId}';`)).rows[0].account_id;

  // Test 1: Balanced Journal Posting Success
  await test('Balanced Journal Posting Success', async () => {
    const res = await JournalPostingService.postJournal({
      tenantId,
      legalCompanyId: companyId,
      fiscalYearId,
      entryDate: '2026-01-15',
      refType: 'Manual',
      description: 'Cash sale posting test',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 500, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 500 },
      ],
      userId,
      username,
      idempotencyKey: 'idemp-test-001',
    });

    if (res.status !== 'Posted' || !res.journalNumber.startsWith('JV-2026-')) {
      throw new Error(`Unexpected post result: ${JSON.stringify(res)}`);
    }
  });

  // Test 2: Unbalanced Journal Rejection
  await test('Unbalanced Journal Rejection', async () => {
    try {
      await JournalPostingService.postJournal({
        tenantId,
        legalCompanyId: companyId,
        fiscalYearId,
        entryDate: '2026-01-15',
        refType: 'Manual',
        description: 'Unbalanced test',
        lines: [
          { accountId: cashAcc, accountCode: '10101', debit: 500, credit: 0 },
          { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 400 },
        ],
        userId,
        username,
      });
      throw new Error('Unbalanced journal was improperly accepted!');
    } catch (err) {
      if (!err.message.includes('UNBALANCED_JOURNAL')) throw err;
    }
  });

  // Test 3: Idempotent Replay Returns Identical Entry
  await test('Idempotent Replay Returns Identical Entry', async () => {
    const res = await JournalPostingService.postJournal({
      tenantId,
      legalCompanyId: companyId,
      fiscalYearId,
      entryDate: '2026-01-15',
      refType: 'Manual',
      description: 'Cash sale posting test',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 500, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 500 },
      ],
      userId,
      username,
      idempotencyKey: 'idemp-test-001',
    });

    if (!res.replayed) {
      throw new Error('Expected replayed flag to be true on exact payload re-submission!');
    }
  });

  // Test 4: Idempotency Payload Conflict Rejection
  await test('Idempotency Payload Conflict Rejection', async () => {
    try {
      await JournalPostingService.postJournal({
        tenantId,
        legalCompanyId: companyId,
        fiscalYearId,
        entryDate: '2026-01-15',
        refType: 'Manual',
        description: 'Altered payload with same idempotency key',
        lines: [
          { accountId: cashAcc, accountCode: '10101', debit: 999, credit: 0 },
          { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 999 },
        ],
        userId,
        username,
        idempotencyKey: 'idemp-test-001',
      });
      throw new Error('Reused idempotency key with altered payload succeeded!');
    } catch (err) {
      if (!err.message.includes('IDEMPOTENCY_CONFLICT')) throw err;
    }
  });

  // Test 5: Manual Posting to System-Reserved Account Blocked
  await test('Manual Posting to System-Reserved Account Blocked', async () => {
    try {
      await JournalPostingService.postJournal({
        tenantId,
        legalCompanyId: companyId,
        fiscalYearId,
        entryDate: '2026-01-15',
        refType: 'Manual',
        description: 'System reserved manual post',
        lines: [
          { accountId: cashAcc, accountCode: '10101', debit: 100, credit: 0 },
          { accountId: retAcc, accountCode: '30101', debit: 0, credit: 100 },
        ],
        userId,
        username,
      });
      throw new Error('Manual post to system reserved account succeeded improperly!');
    } catch (err) {
      if (!err.message.includes('SYSTEM_RESERVED_ACCOUNT')) throw err;
    }
  });

  // Test 6: Exact Decimal Balance Verification
  await test('Exact Decimal Balance Verification', async () => {
    const res = await JournalPostingService.postJournal({
      tenantId,
      legalCompanyId: companyId,
      fiscalYearId,
      entryDate: '2026-01-15',
      refType: 'Manual',
      description: 'Exact decimal test',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: '123.4567', credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: '123.4567' },
      ],
      userId,
      username,
    });

    if (res.status !== 'Posted') throw new Error('Exact decimal posting failed');
  });

  // Test 7: Posted Header Immutability Trigger
  await test('Posted Header Immutability Trigger', async () => {
    const postRes = await JournalPostingService.postJournal({
      tenantId,
      legalCompanyId: companyId,
      fiscalYearId,
      entryDate: '2026-01-16',
      refType: 'Manual',
      description: 'Immutability test',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 100, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 100 },
      ],
      userId,
      username,
    });

    try {
      await client.query(`UPDATE journal_entries SET description = 'Mutated' WHERE entry_id = $1;`, [postRes.entryId]);
      throw new Error('Posted journal entry header update succeeded improperly!');
    } catch (err) {
      if (!err.message.includes('POSTED_JOURNAL_IMMUTABLE')) throw err;
    }
  });

  // Test 8: Posted Line Immutability Trigger
  await test('Posted Line Immutability Trigger', async () => {
    const postRes = await JournalPostingService.postJournal({
      tenantId,
      legalCompanyId: companyId,
      fiscalYearId,
      entryDate: '2026-01-16',
      refType: 'Manual',
      description: 'Line immutability test',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 150, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 150 },
      ],
      userId,
      username,
    });

    try {
      await client.query(`UPDATE journal_entry_lines SET debit = 999 WHERE journal_entry_id = $1;`, [postRes.entryId]);
      throw new Error('Posted journal line update succeeded improperly!');
    } catch (err) {
      if (!err.message.includes('POSTED_JOURNAL_LINE_IMMUTABLE') && !err.message.includes('POSTED_JOURNAL_IMMUTABLE')) throw err;
    }
  });

  // Test 9: Storno Reversal Execution
  await test('Storno Reversal Execution', async () => {
    const postRes = await JournalPostingService.postJournal({
      tenantId,
      legalCompanyId: companyId,
      fiscalYearId,
      entryDate: '2026-01-16',
      refType: 'Manual',
      description: 'Journal to be reversed',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 250, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 250 },
      ],
      userId,
      username,
    });

    const revId = await JournalPostingService.reverseJournal(
      tenantId, companyId, postRes.entryId, userId, username, '2026-01-17'
    );

    if (!revId) throw new Error('Reversal procedure returned invalid ID');

    const origStatus = (await client.query(`SELECT status FROM journal_entries WHERE entry_id = $1;`, [postRes.entryId])).rows[0].status;
    if (origStatus !== 'Reversed') throw new Error(`Original journal status should be Reversed, got ${origStatus}`);
  });

  // Test 10: Duplicate Reversal Rejection
  await test('Duplicate Reversal Rejection', async () => {
    const postRes = await JournalPostingService.postJournal({
      tenantId,
      legalCompanyId: companyId,
      fiscalYearId,
      entryDate: '2026-01-16',
      refType: 'Manual',
      description: 'Single reversal test',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 80, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 80 },
      ],
      userId,
      username,
    });

    await JournalPostingService.reverseJournal(tenantId, companyId, postRes.entryId, userId, username, '2026-01-17');

    try {
      await JournalPostingService.reverseJournal(tenantId, companyId, postRes.entryId, userId, username, '2026-01-18');
      throw new Error('Duplicate reversal succeeded improperly!');
    } catch (err) {
      if (!err.message.includes('CANNOT_REVERSE') && !err.message.includes('NOT_POSTED')) throw err;
    }
  });

  // Test 11: Balance Cache Reconciliation
  await test('Balance Cache Reconciliation', async () => {
    const recon = await JournalPostingService.reconcileBalances(tenantId, companyId);
    if (recon.repairedCount === undefined) throw new Error('Balance reconciliation failed');
  });

  await client.end();

  console.log(`\nPHASE 8 SUITE COMPLETE: Passed ${passed}/${total} scenarios.`);
  if (passed !== total) process.exit(1);
}

runTests().catch(err => {
  console.error('Validation Suite Crashed:', err);
  process.exit(1);
});
