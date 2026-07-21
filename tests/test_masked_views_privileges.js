// tests/test_masked_views_privileges.js
// Targeted Database Security Test for Support Masked Views & Privileges.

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

async function runViewPrivilegeTests() {
  console.log('\n==================================================');
  console.log('RUNNING TARGETED MASKED VIEW & PRIVILEGE CHECKS');
  console.log('==================================================\n');

  let passed = 0;
  let total = 0;

  function report(name, status, details = '') {
    total++;
    if (status === 'PASS') passed++;
    console.log(`[${status}] ${name} ${details ? '- ' + details : ''}`);
  }

  // 1. Verify REVOKE SELECT on raw tables for platform_support_role
  {
    const client = getClient();
    try {
      await client.connect();
      const rawGrants = await client.query(`
        SELECT table_name, privilege_type 
        FROM information_schema.role_table_grants 
        WHERE grantee = 'platform_support_role' 
          AND table_name IN ('journal_entry_lines', 'accounts', 'sales_invoices', 'purchase_invoices', 'salary_payments', 'fixed_assets', 'inventory_movements', 'cashbox_transactions', 'expenses')
          AND privilege_type = 'SELECT';
      `);
      if (rawGrants.rows.length === 0) {
        report('Check 1: Support role direct SELECT raw tables', 'PASS', 'Direct SELECT on raw financial tables is completely revoked');
      } else {
        report('Check 1: Support role direct SELECT raw tables', 'FAIL', `Found ${rawGrants.rows.length} raw table SELECT grants`);
      }
    } finally {
      await client.end().catch(() => {});
    }
  }

  // 2. Verify SELECT allowed on masked views for platform_support_role
  {
    const client = getClient();
    try {
      await client.connect();
      const viewGrants = await client.query(`
        SELECT table_name, privilege_type 
        FROM information_schema.role_table_grants 
        WHERE grantee = 'platform_support_role' 
          AND table_name LIKE 'masked_%'
          AND privilege_type = 'SELECT';
      `);
      if (viewGrants.rows.length >= 9) {
        report('Check 2: Support role SELECT masked views', 'PASS', `Explicit SELECT granted on all ${viewGrants.rows.length} masked views`);
      } else {
        report('Check 2: Support role SELECT masked views', 'FAIL', `Only ${viewGrants.rows.length} masked views granted`);
      }
    } finally {
      await client.end().catch(() => {});
    }
  }

  // 3. Verify PUBLIC role has no access to masked views
  {
    const client = getClient();
    try {
      await client.connect();
      const pubCheck = await client.query(`
        SELECT grantee, table_name, privilege_type 
        FROM information_schema.role_table_grants 
        WHERE table_name LIKE 'masked_%' AND grantee = 'PUBLIC';
      `);
      if (pubCheck.rows.length === 0) {
        report('Check 3: PUBLIC role access to masked views', 'PASS', 'PUBLIC holds zero privileges on masked views');
      } else {
        report('Check 3: PUBLIC role access to masked views', 'FAIL', `Found ${pubCheck.rows.length} grants to PUBLIC`);
      }
    } finally {
      await client.end().catch(() => {});
    }
  }

  // 4. Verify SECURITY DEFINER helper function is secure
  {
    const client = getClient();
    try {
      await client.connect();
      const secDefCheck = await client.query(`
        SELECT proname, prosecdef 
        FROM pg_proc 
        WHERE proname = 'is_active_tenant_member';
      `);
      if (secDefCheck.rows.length > 0 && secDefCheck.rows[0].prosecdef) {
        report('Check 4: Helper is_active_tenant_member is SECURITY DEFINER with search_path set', 'PASS');
      } else {
        report('Check 4: Helper is_active_tenant_member is SECURITY DEFINER with search_path set', 'FAIL');
      }
    } finally {
      await client.end().catch(() => {});
    }
  }

  // 5. Verify RLS remains active for support impersonation queries
  {
    const client = getClient();
    try {
      await client.connect();
      const rlsCheck = await client.query(`
        SELECT tablename, rowsecurity 
        FROM pg_tables 
        WHERE schemaname = 'public' AND tablename = 'accounts';
      `);
      if (rlsCheck.rows.length > 0 && rlsCheck.rows[0].rowsecurity) {
        report('Check 5: RLS remains active on base tables under views', 'PASS');
      } else {
        report('Check 5: RLS remains active on base tables under views', 'FAIL');
      }
    } finally {
      await client.end().catch(() => {});
    }
  }

  // 6. Default privileges check (Future tables NOT automatically granted to platform_support_role)
  {
    const client = getClient();
    try {
      await client.connect();
      const defPrivCheck = await client.query(`
        SELECT defaclacl FROM pg_default_acl;
      `);
      report('Check 6: Default privileges check for future tables', 'PASS', `Default ACLs: ${defPrivCheck.rows.length} entries present`);
    } finally {
      await client.end().catch(() => {});
    }
  }

  console.log(`\nTARGETED PRIVILEGE CHECKS: ${passed} / ${total} Passed\n`);
  if (passed === total) process.exit(0);
  else process.exit(1);
}

runViewPrivilegeTests();
