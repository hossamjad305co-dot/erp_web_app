// tests/seed_phase9_nonzero_fixture.js
require('dotenv').config();
const { Client } = require('pg');

async function seedFixture() {
  const dbUrl = process.env.DATABASE_URL.replace(/\?sslmode=require$/, '');
  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();

  const tenantId = 'e8273b50-f8f2-498c-bb07-d3eb7c8a6fdf';
  const companyId = 1;
  const userId = 1;
  const username = 'admin';

  console.log('--- SEEDING NON-ZERO FINANCIAL FIXTURES VIA CANONICAL POSTING ENGINE ---');

  // Set trusted context session variables
  await client.query(`SET app.current_tenant_id = '${tenantId}'`);
  await client.query(`SET app.current_company_id = '${companyId}'`);
  await client.query(`SET app.current_user_id = '${userId}'`);
  await client.query(`SET app.bypass_rls = 'true'`);

  // 1. Ensure Open Fiscal Periods for 2026-06
  const pCheck = await client.query("SELECT id FROM fiscal_periods WHERE legal_company_id = 1 AND '2026-06-15'::date BETWEEN start_date AND end_date LIMIT 1");
  if (pCheck.rows.length === 0) {
    await client.query(`
      INSERT INTO fiscal_periods (tenant_id, legal_company_id, fiscal_year_id, period_name, period_number, start_date, end_date, status)
      VALUES ('${tenantId}', ${companyId}, 1, 'Jun 2026', 6, '2026-06-01', '2026-06-30', 'Open')
    `);
  }

  // Clean existing non-zero test entries if present
  await client.query("DELETE FROM journal_entries WHERE ref_no LIKE 'SEED-P9-%'");

  // Helper to call sp_post_journal_entry
  async function postJournal(date, refNo, desc, lines) {
    const res = await client.query(`
      SELECT sp_post_journal_entry(
        $1::uuid,
        $2::int,
        $3::int,
        $4::timestamptz,
        'JV'::varchar,
        $5::varchar,
        $6::text,
        'ILS'::varchar,
        $7::int,
        $8::varchar,
        $9::varchar,
        $10::varchar,
        'JV'::varchar,
        $11::jsonb
      ) as result
    `, [
      tenantId,
      companyId,
      1,
      date,
      refNo,
      desc,
      userId,
      username,
      `idempotency_${refNo}`,
      `hash_${refNo}`,
      JSON.stringify(lines)
    ]);
    return res.rows[0].result;
  }

  // Journal 1: Initial Capital Investment
  const j1 = await postJournal('2026-01-15T10:00:00Z', 'SEED-P9-001', 'Initial Capital Investment', [
    { accountId: 2, accountCode: '1001', debit: 100000.00, credit: 0 },
    { accountId: 14, accountCode: '3001', debit: 0, credit: 100000.00 }
  ]);
  console.log('Posted Journal 1 (Capital):', j1);

  // Journal 2: Fixed Assets Purchase
  const j2 = await postJournal('2026-01-20T10:00:00Z', 'SEED-P9-002', 'Fixed Asset Equipment Purchase', [
    { accountId: 7, accountCode: '1100', debit: 30000.00, credit: 0 },
    { accountId: 3, accountCode: '1002', debit: 0, credit: 30000.00 }
  ]);
  console.log('Posted Journal 2 (Equipment):', j2);

  // Journal 3: Credit Sales & COGS
  const j3 = await postJournal('2026-06-15T10:00:00Z', 'SEED-P9-003', 'Credit Sales Revenue and COGS', [
    { accountId: 4, accountCode: '1200', debit: 50000.00, credit: 0 },
    { accountId: 17, accountCode: '4001', debit: 0, credit: 50000.00 },
    { accountId: 21, accountCode: '5001', debit: 20000.00, credit: 0 },
    { accountId: 2, accountCode: '1001', debit: 0, credit: 20000.00 }
  ]);
  console.log('Posted Journal 3 (Sales & COGS):', j3);

  // Journal 4: Rent Expense
  const j4 = await postJournal('2026-06-20T10:00:00Z', 'SEED-P9-004', 'Office Rent Expense Payment', [
    { accountId: 25, accountCode: '5101', debit: 10000.00, credit: 0 },
    { accountId: 3, accountCode: '1002', debit: 0, credit: 10000.00 }
  ]);
  console.log('Posted Journal 4 (Rent):', j4);

  // Journal 5: Accrued Maintenance (Reversible)
  const j5 = await postJournal('2026-06-25T10:00:00Z', 'SEED-P9-005', 'Accrued Maintenance Expense', [
    { accountId: 28, accountCode: '5104', debit: 5000.00, credit: 0 },
    { accountId: 10, accountCode: '2100', debit: 0, credit: 5000.00 }
  ]);
  console.log('Posted Journal 5 (Accrual Reversible):', j5);

  console.log('--- NON-ZERO FINANCIAL FIXTURES SEEDED SUCCESSFULLY ---');
  await client.end();
}

seedFixture().catch(console.error);
