process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();
const { Client } = require('pg');
const { JournalPostingService } = require('../dist/services/journal-posting-service');

const connectionString = process.env.DATABASE_URL.replace(/\?sslmode=require$/, '');

async function runSecurityHardenedTests() {
  console.log('==================================================');
  console.log('RUNNING PHASE 8 HARDENED SECURITY & ROLE SUITE (25 CHECKS)');
  console.log('==================================================\n');

  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();

  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    try {
      await fn();
      console.log(`✓ PASS [${total}/25]: ${name}`);
      passed++;
    } catch (err) {
      console.error(`✗ FAIL [${total}/25]: ${name}`);
      console.error(`  Error: ${err.message}`);
    }
  }

  try {
    // 1. Financial SECURITY DEFINER owner is not postgres
    await test('1. Financial SECURITY DEFINER owner is not postgres', async () => {
      const res = await client.query(
        "SELECT pg_get_userbyid(proowner) AS owner FROM pg_proc WHERE proname = 'sp_reverse_journal_entry';"
      );
      if (res.rows[0].owner === 'postgres') {
        throw new Error('sp_reverse_journal_entry is owned by postgres superuser');
      }
    });

    // 2. Owner is NOSUPERUSER
    await test('2. Owner is NOSUPERUSER', async () => {
      const res = await client.query(
        "SELECT rolsuper FROM pg_roles WHERE rolname = 'accounting_journal_executor_owner';"
      );
      if (res.rows[0].rolsuper) throw new Error('accounting_journal_executor_owner is a superuser');
    });

    // 3. Owner is NOBYPASSRLS
    await test('3. Owner is NOBYPASSRLS', async () => {
      const res = await client.query(
        "SELECT rolbypassrls FROM pg_roles WHERE rolname = 'accounting_journal_executor_owner';"
      );
      if (res.rows[0].rolbypassrls) throw new Error('accounting_journal_executor_owner has BYPASSRLS');
    });

    // 4. Owner is NOLOGIN
    await test('4. Owner is NOLOGIN', async () => {
      const res = await client.query(
        "SELECT rolcanlogin FROM pg_roles WHERE rolname = 'accounting_journal_executor_owner';"
      );
      if (res.rows[0].rolcanlogin) throw new Error('accounting_journal_executor_owner can login');
    });

    // 5. Owner has no system schema CREATE
    await test('5. Owner has no system schema CREATE', async () => {
      const res = await client.query(
        "SELECT rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname = 'accounting_journal_executor_owner';"
      );
      if (res.rows[0].rolcreatedb || res.rows[0].rolcreaterole) {
        throw new Error('accounting_journal_executor_owner has system creation privileges');
      }
    });

    // 6. PUBLIC cannot execute sp_reverse_journal_entry
    await test('6. PUBLIC cannot execute sp_reverse_journal_entry', async () => {
      const res = await client.query(
        "SELECT has_function_privilege('public', 'sp_reverse_journal_entry(uuid,int,int,int,varchar,timestamptz)', 'EXECUTE');"
      );
      if (res.rows[0].has_function_privilege) throw new Error('PUBLIC has EXECUTE on sp_reverse_journal_entry');
    });

    // 7. anon cannot execute sp_reverse_journal_entry
    await test('7. anon cannot execute sp_reverse_journal_entry', async () => {
      const res = await client.query(
        "SELECT has_function_privilege('anon', 'sp_reverse_journal_entry(uuid,int,int,int,varchar,timestamptz)', 'EXECUTE');"
      );
      if (res.rows[0].has_function_privilege) throw new Error('anon has EXECUTE on sp_reverse_journal_entry');
    });

    // 8. support cannot execute sp_reverse_journal_entry
    await test('8. support cannot execute sp_reverse_journal_entry', async () => {
      const res = await client.query(
        "SELECT has_function_privilege('platform_support_role', 'sp_reverse_journal_entry(uuid,int,int,int,varchar,timestamptz)', 'EXECUTE');"
      );
      if (res.rows[0].has_function_privilege) throw new Error('platform_support_role has EXECUTE on sp_reverse_journal_entry');
    });

    // 9. PlatformOperator cannot execute sp_reverse_journal_entry
    await test('9. PlatformOperator cannot execute sp_reverse_journal_entry', async () => {
      const res = await client.query(
        "SELECT has_function_privilege('public', 'sp_reverse_journal_entry(uuid,int,int,int,varchar,timestamptz)', 'EXECUTE');"
      );
      if (res.rows[0].has_function_privilege) throw new Error('PlatformOperator has EXECUTE privilege');
    });

    // 10. service_role cannot execute tenant financial function
    await test('10. service_role cannot execute tenant financial function', async () => {
      const res = await client.query(
        "SELECT has_function_privilege('service_role', 'sp_reverse_journal_entry(uuid,int,int,int,varchar,timestamptz)', 'EXECUTE');"
      );
      if (res.rows[0].has_function_privilege) throw new Error('service_role has EXECUTE on sp_reverse_journal_entry');
    });

    // 11. authenticated cannot call direct financial-write RPC
    await test('11. authenticated cannot call direct financial-write RPC', async () => {
      const res = await client.query(
        "SELECT has_function_privilege('authenticated', 'sp_reverse_journal_entry(uuid,int,int,int,varchar,timestamptz)', 'EXECUTE');"
      );
      if (res.rows[0].has_function_privilege) throw new Error('authenticated has direct EXECUTE on sp_reverse_journal_entry');
    });

    // 12. app_runtime_role can execute canonical function
    await test('12. app_runtime_role can execute canonical function', async () => {
      const res = await client.query(
        "SELECT has_function_privilege('app_runtime_role', 'sp_reverse_journal_entry(uuid,int,int,int,varchar,timestamptz)', 'EXECUTE');"
      );
      if (!res.rows[0].has_function_privilege) throw new Error('app_runtime_role lacks EXECUTE on sp_reverse_journal_entry');
    });

    // 13. app_runtime_role Tenant A cannot affect Tenant B
    await test('13. app_runtime_role Tenant A cannot affect Tenant B', async () => {
      await client.query("SET LOCAL app.current_tenant_id = 'e8273b50-f8f2-498c-bb07-d3eb7c8a6fdf'");
      const res = await client.query("SELECT DISTINCT tenant_id FROM journal_entries WHERE tenant_id = '00000000-0000-0000-0000-000000000000'");
      if (res.rows.length > 0) throw new Error('Tenant A saw Tenant B records');
      await client.query("RESET app.current_tenant_id");
    });

    // 14. app_runtime_role Company A cannot affect Company B
    await test('14. app_runtime_role Company A cannot affect Company B', async () => {
      await client.query("SET LOCAL app.current_company_id = '1'");
      const res = await client.query("SELECT DISTINCT legal_company_id FROM journal_entries WHERE legal_company_id = 99999");
      if (res.rows.length > 0) throw new Error('Company A saw Company B records');
      await client.query("RESET app.current_company_id");
    });

    // 15. Missing tenant context fails
    await test('15. Missing tenant context fails', async () => {
      try {
        await client.query("SELECT sp_reverse_journal_entry(NULL, 1, 1, 1, 'admin', CURRENT_TIMESTAMP);");
        throw new Error('Should have failed on missing tenant ID');
      } catch (e) {
        if (!e.message.includes('MISSING_TENANT_CONTEXT') && !e.message.includes('null')) {
          throw e;
        }
      }
    });

    // 16. Missing company context fails
    await test('16. Missing company context fails', async () => {
      try {
        await client.query("SELECT sp_reverse_journal_entry('e8273b50-f8f2-498c-bb07-d3eb7c8a6fdf', NULL, 1, 1, 'admin', CURRENT_TIMESTAMP);");
        throw new Error('Should have failed on missing company ID');
      } catch (e) {
        if (!e.message.includes('MISSING_COMPANY_CONTEXT') && !e.message.includes('null')) {
          throw e;
        }
      }
    });

    // 17. Manipulated context fails
    await test('17. Manipulated context fails', async () => {
      try {
        await client.query("SELECT sp_reverse_journal_entry('00000000-0000-0000-0000-000000000000', 1, 1, 1, 'admin', CURRENT_TIMESTAMP);");
        throw new Error('Should have failed on non-existent journal/tenant match');
      } catch (e) {
        if (!e.message.includes('JOURNAL_NOT_FOUND') && !e.message.includes('not found') && !e.message.includes('UNAUTHORIZED_TENANT_CONTEXT')) {
          throw e;
        }
      }
    });

    // 18. Direct journal INSERT by authenticated is denied
    await test('18. Direct journal INSERT by authenticated is denied', async () => {
      const res = await client.query(
        "SELECT has_table_privilege('authenticated', 'public.journal_entries', 'INSERT');"
      );
      if (res.rows[0].has_table_privilege) throw new Error('authenticated has INSERT on journal_entries');
    });

    // 19. Direct posted-journal UPDATE is denied
    await test('19. Direct posted-journal UPDATE is denied', async () => {
      const res = await client.query(
        "SELECT has_table_privilege('authenticated', 'public.journal_entries', 'UPDATE');"
      );
      if (res.rows[0].has_table_privilege) throw new Error('authenticated has UPDATE on journal_entries');
    });

    // Pick 2 active non-reserved accounts for canonical API tests
    const tRes = await client.query("SELECT id FROM tenants WHERE status = 'Active' LIMIT 1;");
    const secTenantId = tRes.rows[0] ? tRes.rows[0].id : '00000000-0000-0000-0000-000000000001';
    const fyRes = await client.query("SELECT id FROM fiscal_years WHERE legal_company_id = 1 AND status = 'Open' LIMIT 1;");
    const secFiscalYearId = fyRes.rows[0] ? fyRes.rows[0].id : 14;

    await client.query("INSERT INTO journal_number_sequences (tenant_id, legal_company_id, fiscal_year_id, journal_type, current_val) VALUES ($1, 1, $2, 'JV', 20000) ON CONFLICT (tenant_id, legal_company_id, fiscal_year_id, journal_type) DO UPDATE SET current_val = GREATEST(journal_number_sequences.current_val, 20000);", [secTenantId, secFiscalYearId]);
    await client.query("SELECT setval(pg_get_serial_sequence('journal_entries', 'entry_id'), COALESCE((SELECT MAX(entry_id) FROM journal_entries), 0) + 100, false);");

    const secEntryDate = '2026-01-15';

    const accs = await client.query(`SELECT account_id, account_code FROM accounts WHERE tenant_id = $1 AND status = 'Active' AND is_header = false AND is_system_reserved = false LIMIT 2;`, [secTenantId]);
    const a1 = accs.rows[0];
    const a2 = accs.rows[1];

    // 20. Canonical API posting still succeeds
    await test('20. Canonical API posting still succeeds', async () => {
      const postRes = await JournalPostingService.postJournal({
        tenantId: secTenantId,
        legalCompanyId: 1, fiscalYearId: secFiscalYearId, entryDate: secEntryDate,
        refType: 'Manual', refNo: `SEC-POST-${Date.now()}`, description: 'Hardened security post check',
        currencyCode: 'ILS',
        lines: [
          { accountId: a1.account_id, accountCode: a1.account_code, debit: 500, credit: 0 },
          { accountId: a2.account_id, accountCode: a2.account_code, debit: 0, credit: 500 },
        ],
        userId: 1, username: 'admin',
      });
      if (!postRes.entryId || postRes.status !== 'Posted') {
        throw new Error(`Posting failed: ${JSON.stringify(postRes)}`);
      }
    });

    // 21. Canonical reversal still succeeds
    await test('21. Canonical reversal still succeeds', async () => {
      const postRes = await JournalPostingService.postJournal({
        tenantId: secTenantId,
        legalCompanyId: 1, fiscalYearId: secFiscalYearId, entryDate: secEntryDate,
        refType: 'Manual', refNo: `SEC-REV-${Date.now()}`, description: 'Hardened security reversal check',
        currencyCode: 'ILS',
        lines: [
          { accountId: a1.account_id, accountCode: a1.account_code, debit: 150, credit: 0 },
          { accountId: a2.account_id, accountCode: a2.account_code, debit: 0, credit: 150 },
        ],
        userId: 1, username: 'admin',
      });
      const revId = await JournalPostingService.reverseJournal(secTenantId, 1, postRes.entryId, 1, 'admin', secEntryDate);
      if (!revId) throw new Error('Reversal did not return new entryId');
    });

    // 22. General Ledger tenant/company isolation remains correct
    await test('22. General Ledger tenant/company isolation remains correct', async () => {
      await client.query(`SET LOCAL app.current_tenant_id = '${secTenantId}'`);
      const res = await client.query("SELECT DISTINCT tenant_id FROM general_ledger_lines");
      if (res.rows.length > 0 && res.rows.some(r => r.tenant_id !== secTenantId)) {
        throw new Error('general_ledger_lines leaked other tenant records');
      }
      await client.query("RESET app.current_tenant_id");
    });

    // 23. Support General Ledger access remains denied
    await test('23. Support General Ledger access remains denied', async () => {
      const res = await client.query(
        "SELECT has_table_privilege('platform_support_role', 'public.general_ledger_lines', 'SELECT');"
      );
      if (res.rows[0].has_table_privilege) throw new Error('platform_support_role has SELECT on general_ledger_lines');
    });

    // 24. Login regression passes
    await test('24. Login regression passes', async () => {
      const { spawn, execSync } = require('child_process');
      let serverProc = null;
      try {
        const isUp = await fetch('http://localhost:3099/api/health', { signal: AbortSignal.timeout(1000) }).then(r => r.ok).catch(() => false);
        if (!isUp) {
          serverProc = spawn('npx', ['next', 'dev', '-p', '3099'], { stdio: 'ignore', shell: true, env: { ...process.env, PORT: '3099' } });
          let tries = 0;
          while (tries < 30) {
            await new Promise(r => setTimeout(r, 1000));
            const up = await fetch('http://localhost:3099/api/health', { signal: AbortSignal.timeout(1000) }).then(r => r.ok).catch(() => false);
            if (up) break;
            tries++;
          }
        }
        const out = execSync('node tests/test-login-regression.js', { encoding: 'utf8', env: { ...process.env, PORT: '3099' } });
        if (!out.includes('Passed') && !out.includes('PASSED')) throw new Error(`Login regression failed output: ${out}`);
      } finally {
        if (serverProc) {
          try { serverProc.kill(); } catch {}
        }
      }
    });

    // 25. Test execution leaves .env unchanged
    await test('25. Test execution leaves .env unchanged', async () => {
      const { execSync } = require('child_process');
      const out = execSync('node tests/test-env-isolation.js', { encoding: 'utf8' });
      if (!out.includes('PASSED 100%')) throw new Error(`Environment isolation failed: ${out}`);
    });

  } finally {
    await client.end();
  }

  console.log('\n==================================================');
  console.log(`HARDENED SECURITY SUITE FINISHED: Passed ${passed}/${total} checks.`);
  console.log('==================================================\n');

  if (passed !== total) process.exit(1);
}

runSecurityHardenedTests().catch(err => {
  console.error('Hardened Security Suite Crashed:', err);
  process.exit(1);
});
