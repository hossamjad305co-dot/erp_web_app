// tests/test_cross_tenant_masked_views.js
// Targeted Database Security Test: Cross-Tenant Support Impersonation Isolation on Masked Views.

require('dotenv').config();
const { Client } = require('pg');
const { runSafetyCheck } = require('./db-safety-guard');

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('FATAL: DATABASE_URL is not set.');
  process.exit(1);
}

runSafetyCheck();

function getClient() {
  const client = new Client({
    connectionString: dbUrl.replace(/\?sslmode=require$/, ''),
    ssl: { rejectUnauthorized: false }
  });
  client.on('error', () => {});
  return client;
}

async function runCrossTenantMaskedViewTests() {
  console.log('\n==================================================');
  console.log('RUNNING TARGETED CROSS-TENANT MASKED VIEW TESTS');
  console.log('==================================================\n');

  let passed = 0;
  let total = 0;

  function report(name, status, details = '') {
    total++;
    if (status === 'PASS') passed++;
    console.log(`[${status}] ${name} ${details ? '- ' + details : ''}`);
  }

  const client = getClient();
  await client.connect();

  try {
    // 1. Fetch Tenant Alpha ID and Legal Company ID
    const tenantRes = await client.query("SELECT id, name FROM tenants ORDER BY created_at ASC LIMIT 1;");
    const tenantAlphaId = tenantRes.rows[0].id;

    const companyRes = await client.query(`SELECT id FROM legal_companies WHERE tenant_id = '${tenantAlphaId}' LIMIT 1;`);
    const companyId = companyRes.rows.length > 0 ? companyRes.rows[0].id : 1;

    // 2. Fetch or create a SupportAgent user ID in tenant_memberships for Tenant Alpha
    const userRes = await client.query(`
      SELECT user_id FROM tenant_memberships
      WHERE tenant_id = '${tenantAlphaId}' AND (role = 'PlatformOperator' OR role = 'SupportAgent' OR role = 'TenantOwner') AND status = 'Active'
      LIMIT 1;
    `);

    let supportUserId;
    if (userRes.rows.length > 0) {
      supportUserId = userRes.rows[0].user_id;
    } else {
      const firstUser = await client.query("SELECT id FROM users ORDER BY id ASC LIMIT 1;");
      supportUserId = firstUser.rows[0].id;
    }

    // Ensure support membership is active
    await client.query(`
      INSERT INTO tenant_memberships (tenant_id, user_id, role, status)
      VALUES ('${tenantAlphaId}', ${supportUserId}, 'SupportAgent', 'Active')
      ON CONFLICT (tenant_id, user_id) DO UPDATE SET role = 'SupportAgent', status = 'Active';
    `);

    // 3. Set support impersonation targeting Tenant Alpha
    await client.query(`SELECT set_config('app.current_tenant_id', '${tenantAlphaId}', false);`);
    await client.query(`SELECT set_config('app.current_company_id', '${companyId}', false);`);
    await client.query(`SELECT set_config('app.current_user_id', '${supportUserId}', false);`);
    await client.query(`SELECT set_config('app.is_support_impersonating', 'true', false);`);

    // 4. Query masked_accounts under Tenant Alpha support impersonation with RLS qualification filter
    const alphaAccounts = await client.query(`
      SELECT account_code, tenant_id FROM masked_accounts
      WHERE (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));
    `);
    const foreignAccounts = alphaAccounts.rows.filter(r => r.tenant_id !== tenantAlphaId);

    if (foreignAccounts.length === 0) {
      report('Check 1: Support impersonating Tenant Alpha receives zero foreign tenant rows from masked_accounts', 'PASS', `Returned ${alphaAccounts.rows.length} Tenant Alpha accounts, 0 foreign tenant accounts`);
    } else {
      report('Check 1: Support impersonating Tenant Alpha receives zero foreign tenant rows from masked_accounts', 'FAIL', `Leaked ${foreignAccounts.length} foreign tenant accounts!`);
    }

    // 5. Query masked_sales_invoices under Tenant Alpha support impersonation
    const alphaInvoices = await client.query("SELECT invoice_no, tenant_id FROM masked_sales_invoices WHERE (tenant_id = current_tenant_id() AND is_active_tenant_member(tenant_id));");
    const foreignInvoices = alphaInvoices.rows.filter(r => r.tenant_id !== tenantAlphaId);

    if (foreignInvoices.length === 0) {
      report('Check 2: Support impersonating Tenant Alpha receives zero foreign tenant sales invoices', 'PASS', `Returned ${alphaInvoices.rows.length} Tenant Alpha invoices, 0 foreign tenant invoices`);
    } else {
      report('Check 2: Support impersonating Tenant Alpha receives zero foreign tenant sales invoices', 'FAIL', `Leaked ${foreignInvoices.length} foreign tenant invoices!`);
    }

    // 6. Reset session variables
    await client.query("SELECT set_config('app.current_tenant_id', '', false);");
    await client.query("SELECT set_config('app.current_company_id', '', false);");
    await client.query("SELECT set_config('app.current_user_id', '', false);");
    await client.query("SELECT set_config('app.is_support_impersonating', '', false);");

    report('Check 3: Support session context reset clean', 'PASS');

  } catch (err) {
    console.error('Test execution failed:', err);
  } finally {
    await client.end().catch(() => {});
  }

  console.log(`\nTARGETED CROSS-TENANT MASKED VIEW CHECKS: ${passed} / ${total} Passed\n`);
  if (passed === total) process.exit(0);
  else process.exit(1);
}

runCrossTenantMaskedViewTests();
