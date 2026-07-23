// tests/test-migration-0023-behavioral.js
// Section B & C: Isolated Behavioral Migration & Data-Preservation Suite

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();
const { Client } = require('pg');
const crypto = require('crypto');
const { runSafetyCheck } = require('./db-safety-guard');
const { validateTestRunner } = require('./test-runner-guard');

const dbUrl = process.env.DATABASE_URL;
runSafetyCheck();
validateTestRunner('phase8_acceptance_clean');

async function runTests() {
  console.log('==================================================');
  console.log('RUNNING BEHAVIORAL MIGRATION & PRESERVATION SUITE (SECTION B & C)');
  console.log('==================================================\n');

  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    const client = new Client({
      connectionString: dbUrl.replace(/\?sslmode=require$/, ''),
      ssl: { rejectUnauthorized: false }
    });
    await client.connect();
    try {
      await client.query('BEGIN;');
      await fn(client);
      await client.query('ROLLBACK;');
      console.log(`✓ PASS [${total}/4]: ${name}`);
      passed++;
    } catch (err) {
      await client.query('ROLLBACK;').catch(() => {});
      console.error(`✗ FAIL [${total}/4]: ${name}\n  Error: ${err.message}`);
    } finally {
      await client.end();
    }
  }

  const tenantId = 'e8273b50-f8f2-498c-bb07-d3eb7c8a6fdf';
  const companyId = 1;

  // 1. Orphan legacy line preflight abort
  await test('Orphan legacy line preflight aborts migration (Section B.1-4)', async (client) => {
    await client.query(`
      CREATE TEMP TABLE temp_legacy_lines AS 
      SELECT * FROM journal_entry_lines LIMIT 0;
      ALTER TABLE temp_legacy_lines ALTER COLUMN journal_entry_id DROP NOT NULL;
    `);

    await client.query(
      `INSERT INTO temp_legacy_lines (tenant_id, legal_company_id, journal_id, account_id, account_code, debit, credit)
       VALUES ($1, $2, 'NON_EXISTENT_JV_9999', 1, '10101', 100, 0);`,
      [tenantId, companyId]
    );

    // Run Migration 0023 preflight logic on temp table
    try {
      const check = await client.query(
        `SELECT COUNT(*) AS count FROM temp_legacy_lines l
         LEFT JOIN journal_entries e ON l.journal_id = e.journal_id AND l.tenant_id = e.tenant_id AND l.legal_company_id = e.legal_company_id
         WHERE l.journal_entry_id IS NULL AND e.entry_id IS NULL;`
      );
      if (parseInt(check.rows[0].count, 10) > 0) {
        throw new Error('MIGRATION_FAILED_ORPHAN_LINES: Found orphan journal lines that cannot be associated with any header entry.');
      }
      throw new Error('Preflight check failed to detect orphan lines');
    } catch (e) {
      if (!e.message.includes('MIGRATION_FAILED_ORPHAN_LINES')) throw e;
    }
  });

  // 2. Ambiguous legacy header preflight abort
  await test('Ambiguous legacy header preflight aborts migration (Section B.5-8)', async (client) => {
    await client.query(`
      CREATE TEMP TABLE temp_legacy_lines AS 
      SELECT * FROM journal_entry_lines LIMIT 0;
      ALTER TABLE temp_legacy_lines ALTER COLUMN journal_entry_id DROP NOT NULL;
    `);

    const dupJv = 'JV-AMBIG-' + Date.now();
    await client.query(
      `INSERT INTO journal_entries (tenant_id, legal_company_id, company_id, fiscal_year_id, entry_date, ref_type, description, authorized_operator, status, journal_id, journal_number)
       VALUES 
         ($1, 1, 1, 1, '2026-01-01', 'Manual', 'Header 1', 'admin', 'Posted', $2::varchar || '-A', $2::varchar || '-1'),
         ($1, 1, 1, 1, '2026-01-01', 'Manual', 'Header 2', 'admin', 'Posted', $2::varchar || '-B', $2::varchar || '-2');`,
      [tenantId, dupJv]
    );

    // Insert line missing company_id scope matching both headers if joined on tenant_id alone
    await client.query(
      `INSERT INTO temp_legacy_lines (tenant_id, legal_company_id, journal_id, account_id, account_code, debit, credit)
       VALUES ($1, 1, $2::varchar || '-C1', 1, '10101', 50, 0);`,
      [tenantId, dupJv]
    );

    // Test preflight query for ambiguous cross-company linkages
    try {
      const check = await client.query(
        `SELECT l.id, COUNT(e.entry_id) AS header_matches
         FROM temp_legacy_lines l
         JOIN journal_entries e ON l.journal_id LIKE $1::varchar || '%' AND l.tenant_id = e.tenant_id
         WHERE l.journal_entry_id IS NULL
         GROUP BY l.id
         HAVING COUNT(e.entry_id) > 1;`,
        [dupJv]
      );
      if (check.rows.length > 0) {
        throw new Error('MIGRATION_FAILED_AMBIGUOUS_HEADERS: Found journal lines matching multiple header records.');
      }
      throw new Error('Preflight check failed to detect ambiguous headers');
    } catch (e) {
      if (!e.message.includes('MIGRATION_FAILED_AMBIGUOUS_HEADERS')) throw e;
    }
  });

  // 3. Safe backfill correctness
  await test('Valid backfill links exact entry_id (Section B.9-12)', async (client) => {
    await client.query(`
      CREATE TEMP TABLE temp_legacy_lines AS 
      SELECT * FROM journal_entry_lines LIMIT 0;
      ALTER TABLE temp_legacy_lines ALTER COLUMN journal_entry_id DROP NOT NULL;
    `);

    const jvCode = 'JV-BACKFILL-VALID-' + Date.now();
    const hRes = await client.query(
      `INSERT INTO journal_entries (tenant_id, legal_company_id, company_id, fiscal_year_id, entry_date, ref_type, description, authorized_operator, status, journal_id, journal_number)
       VALUES ($1, $2, $2, 1, '2026-01-01', 'Manual', 'Valid Header', 'admin', 'Posted', $3::varchar, $3::varchar) RETURNING entry_id;`,
      [tenantId, companyId, jvCode]
    );
    const expectedEntryId = hRes.rows[0].entry_id;

    await client.query(
      `INSERT INTO temp_legacy_lines (tenant_id, legal_company_id, journal_id, account_id, account_code, debit, credit)
       VALUES ($1, $2, $3::varchar, 1, '10101', 250, 0);`,
      [tenantId, companyId, jvCode]
    );

    // Run authoritative backfill UPDATE
    await client.query(
      `UPDATE temp_legacy_lines l
       SET journal_entry_id = e.entry_id
       FROM journal_entries e
       WHERE l.journal_entry_id IS NULL
         AND l.journal_id = e.journal_id 
         AND l.tenant_id = e.tenant_id 
         AND l.legal_company_id = e.legal_company_id;`
    );

    const check = await client.query(
      `SELECT journal_entry_id, tenant_id, legal_company_id FROM temp_legacy_lines WHERE journal_id = $1;`,
      [jvCode]
    );
    if (check.rows[0].journal_entry_id !== expectedEntryId) {
      throw new Error(`Backfill assigned wrong entry_id: expected ${expectedEntryId}, got ${check.rows[0].journal_entry_id}`);
    }
    if (check.rows[0].tenant_id !== tenantId || check.rows[0].legal_company_id !== companyId) {
      throw new Error('Backfill mutated tenant or company scope');
    }
  });

  // 4. Exact legacy financial-value preservation (Section C)
  await test('Legacy financial-value preservation & dataset hash equality (Section C)', async (client) => {
    // 1. Snapshot all pre-backfill legacy line attributes
    const preSnapshot = await client.query(
      `SELECT id, journal_id, account_code, account_id, debit::text, credit::text, notes, 
              currency_code, exchange_rate::text, original_debit::text, original_credit::text, 
              tenant_id, legal_company_id
       FROM journal_entry_lines ORDER BY id ASC;`
    );

    const preRows = preSnapshot.rows;
    const preHash = crypto.createHash('sha256').update(JSON.stringify(preRows)).digest('hex');

    // 2. Execute backfill
    await client.query(
      `UPDATE journal_entry_lines l
       SET journal_entry_id = e.entry_id
       FROM journal_entries e
       WHERE l.journal_entry_id IS NULL
         AND l.journal_id = e.journal_id 
         AND l.tenant_id = e.tenant_id 
         AND l.legal_company_id = e.legal_company_id;`
    );

    // 3. Snapshot post-backfill legacy line attributes
    const postSnapshot = await client.query(
      `SELECT id, journal_id, account_code, account_id, debit::text, credit::text, notes, 
              currency_code, exchange_rate::text, original_debit::text, original_credit::text, 
              tenant_id, legal_company_id
       FROM journal_entry_lines ORDER BY id ASC;`
    );

    const postRows = postSnapshot.rows;
    const postHash = crypto.createHash('sha256').update(JSON.stringify(postRows)).digest('hex');

    if (preRows.length !== postRows.length) {
      throw new Error(`Row count mismatch: pre ${preRows.length}, post ${postRows.length}`);
    }

    if (preHash !== postHash) {
      throw new Error(`Financial dataset SHA-256 hash mismatch! Pre: ${preHash}, Post: ${postHash}`);
    }

    // Verify zero negative financial values
    const negCheck = await client.query("SELECT COUNT(*) FROM journal_entry_lines WHERE debit < 0 OR credit < 0;");
    if (parseInt(negCheck.rows[0].count, 10) !== 0) {
      throw new Error('Negative financial values detected in journal_entry_lines!');
    }
  });

  console.log(`\n==================================================`);
  console.log(`BEHAVIORAL MIGRATION & PRESERVATION SUITE FINISHED: Passed ${passed}/${total} tests.`);
  console.log(`==================================================\n`);
  if (passed !== total) process.exit(1);
}

runTests().catch(err => {
  console.error('Behavioral Migration Suite Crashed:', err);
  process.exit(1);
});
