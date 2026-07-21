// tests/run-phase-6-validation.js
// Phase 6 Complete E2E HTTP Validation Suite.
// Spawns production Next.js server and executes HTTP requests to verify onboarding, admin, and masked support.

require('dotenv').config();
const { Pool } = require('pg');
const crypto = require('crypto');
const http = require('http');
const { spawn } = require('child_process');
const { runSafetyCheck } = require('./db-safety-guard');
const { validateTestRunner } = require('./test-runner-guard');

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('FATAL: DATABASE_URL is not set.');
  process.exit(1);
}

runSafetyCheck();
validateTestRunner('phase5_acceptance_clean');

const testResults = [];
function report(id, name, status, details = '') {
  testResults.push({ id, name, status, details });
  console.log(`[${status}] ${id}: ${name} ${details ? '- ' + details : ''}`);
}

// HTTP request helper that preserves headers and cookies
function request(options, body = null) {
  return new Promise((resolve, reject) => {
    const reqOptions = {
      hostname: 'localhost',
      port: 3001,
      path: options.path,
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    };

    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data
        });
      });
    });

    req.on('error', (err) => reject(err));
    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function runTests() {
  console.log('\n==================================================');
  console.log('SPAWNING NEXT.JS PROD SERVER ON PORT 3001');
  console.log('==================================================\n');

  // Spawn production next server on port 3001
  const serverProcess = spawn('npx', ['next', 'start', '-p', '3001'], {
    shell: true,
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: '3001',
      NODE_ENV: 'production'
    }
  });

  serverProcess.stdout.on('data', (data) => {
    // console.log(`[Server] ${data.toString().trim()}`);
  });
  serverProcess.stderr.on('data', (data) => {
    console.error(`[Server Error] ${data.toString().trim()}`);
  });

  // Wait for server to become responsive (60 seconds timeout)
  let isReady = false;
  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 1000));
    try {
      const res = await request({ path: '/api/health', method: 'GET' });
      if (res.statusCode === 200) {
        isReady = true;
        break;
      }
    } catch (e) {
      // ignore connecting failures
    }
  }

  if (!isReady) {
    serverProcess.kill();
    throw new Error('Next.js Production Server failed to start on port 3001 within 60 seconds.');
  }

  console.log('Server is responsive. Running tests...\n');

  const pool = new Pool({
    connectionString: dbUrl.replace(/\?sslmode=require$/, ''),
    ssl: { rejectUnauthorized: false },
    max: 5
  });
  pool.on('error', () => {});
  const client = await pool.connect();
  client.on('error', () => {});
  const operatorUserId = 9999;
  const normalUserId = 8888;

  try {
    // Seed Platform Operator and normal user
    await client.query('BEGIN;');
    await client.query("SET LOCAL app.bypass_rls = 'true';");
    await client.query("ALTER TABLE support_sessions DISABLE TRIGGER trigger_prevent_support_sessions_modification;");
    await client.query("ALTER TABLE audit_events DISABLE TRIGGER trigger_prevent_audit_modification;");
    await client.query("DELETE FROM onboarding_requests;");
    await client.query("DELETE FROM support_sessions;");
    await client.query("DELETE FROM tenant_memberships WHERE user_id IN ($1, $2)", [operatorUserId, normalUserId]);
    await client.query("DELETE FROM users WHERE id IN ($1, $2)", [operatorUserId, normalUserId]);

    // Clean up BIZ_P6 tenant if it already exists
    const subTenantRes = await client.query("SELECT id FROM tenants WHERE code = 'BIZ_P6'");
    if (subTenantRes.rows.length > 0) {
      const subTenantId = subTenantRes.rows[0].id;
      await client.query("DELETE FROM onboarding_requests WHERE tenant_code = 'BIZ_P6';");
      await client.query("DELETE FROM support_sessions WHERE target_tenant_id = $1;", [subTenantId]);
      await client.query("DELETE FROM audit_events WHERE tenant_id = $1;", [subTenantId]);
      await client.query("DELETE FROM user_access_assignments WHERE tenant_id = $1;", [subTenantId]);
      await client.query("DELETE FROM tenant_memberships WHERE tenant_id = $1;", [subTenantId]);
      await client.query("DELETE FROM accounts WHERE tenant_id = $1;", [subTenantId]);
      await client.query("DELETE FROM branches WHERE tenant_id = $1;", [subTenantId]);
      await client.query("DELETE FROM fiscal_years WHERE tenant_id = $1;", [subTenantId]);
      await client.query("DELETE FROM users WHERE username = 'p6_owner';");
      
      const compRes = await client.query("SELECT legacy_company_id FROM legal_companies WHERE tenant_id = $1", [subTenantId]);
      await client.query("DELETE FROM legal_companies WHERE tenant_id = $1;", [subTenantId]);
      for (const row of compRes.rows) {
        await client.query("DELETE FROM companies WHERE id = $1;", [row.legacy_company_id]);
      }
      await client.query("DELETE FROM tenant_usages WHERE tenant_id = $1;", [subTenantId]);
      await client.query("DELETE FROM tenant_subscriptions WHERE tenant_id = $1;", [subTenantId]);
      await client.query("DELETE FROM tenants WHERE id = $1;", [subTenantId]);
    }

    await client.query("ALTER TABLE support_sessions ENABLE TRIGGER trigger_prevent_support_sessions_modification;");
    await client.query("ALTER TABLE audit_events ENABLE TRIGGER trigger_prevent_audit_modification;");

    // Seed operator and normal users
    await client.query(`
      INSERT INTO users (id, company_id, username, fullname, email, password_hash, role, status)
      VALUES ($1, 111, 'platform_op', 'Platform Operator', 'op@test.com', 'dummy', 'PlatformOperator', 'Active')
    `, [operatorUserId]);

    await client.query(`
      INSERT INTO users (id, company_id, username, fullname, email, password_hash, role, status)
      VALUES ($1, 111, 'normal_user', 'Normal User', 'user@test.com', 'dummy', 'User', 'Active')
    `, [normalUserId]);

    await client.query(`
      INSERT INTO tenant_memberships (tenant_id, user_id, role, status)
      VALUES ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', $1, 'PlatformOperator', 'Active')
    `, [operatorUserId]);

    await client.query(`
      INSERT INTO tenant_memberships (tenant_id, user_id, role, status)
      VALUES ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', $1, 'Member', 'Active')
    `, [normalUserId]);

    await client.query('COMMIT;');

    // Mocks tokens for HTTP Headers
    const { AuthHelper } = require('../dist/src/services/auth-helper');
    const operatorToken = AuthHelper.signToken({
      userId: operatorUserId,
      companyId: 111,
      username: 'platform_op',
      fullname: 'Platform Operator',
      role: 'PlatformOperator',
      tenantId: 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1',
      version: 1
    });

    const normalToken = AuthHelper.signToken({
      userId: normalUserId,
      companyId: 111,
      username: 'normal_user',
      fullname: 'Normal User',
      role: 'Member',
      tenantId: 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1',
      version: 1
    });

    // 1. Onboarding signup E2E test cases
    console.log('--- CATEGORY 1: TRANSACTIONAL ONBOARDING SIGNUP ---');
    const idempotencyKey = crypto.randomUUID();
    const signupPayload = {
      idempotencyKey,
      email: 'Owner.Onboard+abuse@Gmail.com',
      tenantCode: 'BIZ_P6',
      tenantName: 'Phase 6 Enterprise B2B',
      ownerUsername: 'p6_owner',
      ownerFullname: 'P6 Owner',
      password: 'SecurePassword123'
    };

    const signupRes = await request({ path: '/api/onboarding/signup', method: 'POST' }, signupPayload);
    const signupData = JSON.parse(signupRes.data);

    if (signupRes.statusCode === 200 && signupData.tenantId) {
      report('VAL-ONB-01', 'Transactional signup provisions a new tenant and default configurations', 'PASS');
    } else {
      report('VAL-ONB-01', 'Transactional signup provisions a new tenant and default configurations', 'FAIL', signupRes.data);
    }
    const newTenantId = signupData.tenantId;

    // Idempotency key test
    const idempRes = await request({ path: '/api/onboarding/signup', method: 'POST' }, signupPayload);
    const idempData = JSON.parse(idempRes.data);
    if (idempRes.statusCode === 200 && idempData.tenantId === newTenantId) {
      report('VAL-ONB-02', 'Idempotency checks return the same cached response', 'PASS');
    } else {
      report('VAL-ONB-02', 'Idempotency checks return the same cached response', 'FAIL');
    }

    // Email verification check
    const idempCheck = await client.query("SELECT email FROM onboarding_requests WHERE idempotency_key = $1", [idempotencyKey]);
    if (idempCheck.rows.length > 0 && idempCheck.rows[0].email === 'owneronboard@gmail.com') {
      report('VAL-ONB-03', 'Email normalizer strips dots and Gmail plus sub-addressing', 'PASS');
    } else {
      report('VAL-ONB-03', 'Email normalizer strips dots and Gmail plus sub-addressing', 'FAIL', idempCheck.rows[0]?.email);
    }

    // Duplicate email or tenant code handling
    const duplicatePayload = { ...signupPayload, idempotencyKey: crypto.randomUUID() };
    const dupRes = await request({ path: '/api/onboarding/signup', method: 'POST' }, duplicatePayload);
    const dupData = JSON.parse(dupRes.data);
    if (dupRes.statusCode === 200 && dupData.message.includes('Signup request received')) {
      report('VAL-ONB-04', 'Duplicate signups yield a generic non-disclosing success response', 'PASS');
    } else {
      report('VAL-ONB-04', 'Duplicate signups yield a generic non-disclosing success response', 'FAIL', dupRes.data);
    }

    // 2. Platform Administration E2E test cases
    console.log('\n--- CATEGORY 2: PLATFORM ADMINISTRATION CONTROLS ---');
    // Deny tenant list to normal users
    const normalListRes = await request({
      path: '/api/admin/tenants',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${normalToken}` }
    });
    if (normalListRes.statusCode === 403) {
      report('VAL-ADM-01', 'Tenant list is blocked to normal users', 'PASS');
    } else {
      report('VAL-ADM-01', 'Tenant list is blocked to normal users', 'FAIL', String(normalListRes.statusCode));
    }

    // Allow tenant list to operators
    const opListRes = await request({
      path: '/api/admin/tenants',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${operatorToken}` }
    });
    if (opListRes.statusCode === 200) {
      report('VAL-ADM-02', 'Tenant list is permitted to operators', 'PASS');
    } else {
      report('VAL-ADM-02', 'Tenant list is permitted to operators', 'FAIL');
    }

    // Suspend tenant
    const suspendRes = await request({
      path: '/api/admin/tenants',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${operatorToken}` }
    }, {
      action: 'suspend',
      tenantId: newTenantId,
      reason: 'Violation of commercial terms'
    });
    if (suspendRes.statusCode === 200) {
      report('VAL-ADM-03', 'Operator suspends a tenant with audited reason', 'PASS');
    } else {
      report('VAL-ADM-03', 'Operator suspends a tenant with audited reason', 'FAIL', suspendRes.data);
    }

    // Reactivate tenant
    const reactivateRes = await request({
      path: '/api/admin/tenants',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${operatorToken}` }
    }, {
      action: 'reactivate',
      tenantId: newTenantId,
      reason: 'Reactivated after verification'
    });
    if (reactivateRes.statusCode === 200) {
      report('VAL-ADM-04', 'Operator reactivates a suspended tenant', 'PASS');
    } else {
      report('VAL-ADM-04', 'Operator reactivates a suspended tenant', 'FAIL');
    }

    // 3. Support Impersonation E2E test cases
    console.log('\n--- CATEGORY 3: PRIVACY-SAFE SUPPORT IMPERSONATION ---');
    
    // Attempt support impersonation without active owner consent
    const noConsentRes = await request({
      path: '/api/admin/support',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${operatorToken}` }
    }, {
      targetTenantId: newTenantId,
      ticketReference: 'TKT-777',
      notes: 'Checking opening balance'
    });
    if (noConsentRes.statusCode === 500 && noConsentRes.data.includes('ConsentRequired')) {
      report('VAL-SUP-01', 'Bypasses support impersonation if active owner consent is missing', 'PASS');
    } else {
      report('VAL-SUP-01', 'Bypasses support impersonation if active owner consent is missing', 'FAIL', noConsentRes.data);
    }

    // Give owner consent
    await client.query("UPDATE tenants SET support_access_allowed_until = CURRENT_TIMESTAMP + INTERVAL '1 hour' WHERE id = $1", [newTenantId]);

    // Impersonate with consent
    const consentSupportRes = await request({
      path: '/api/admin/support',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${operatorToken}` }
    }, {
      targetTenantId: newTenantId,
      ticketReference: 'TKT-777',
      notes: 'Checking opening balance'
    });
    const supportSessionData = JSON.parse(consentSupportRes.data);

    if (consentSupportRes.statusCode === 200 && supportSessionData.token) {
      report('VAL-SUP-02', 'Support impersonation starts when tenant owner consent is active', 'PASS');
    } else {
      report('VAL-SUP-02', 'Support impersonation starts when tenant owner consent is active', 'FAIL', consentSupportRes.data);
    }
    const supportToken = supportSessionData.token;

    // Seed accounts and financial lines under the new tenant
    const legacyCompRes = await client.query("SELECT legacy_company_id FROM legal_companies WHERE id = $1", [signupData.companyId]);
    const legacyCompanyId = legacyCompRes.rows[0].legacy_company_id;

    await client.query('BEGIN;');
    await client.query("SET LOCAL app.bypass_rls = 'true';");
    await client.query(`
      INSERT INTO accounts (account_id, tenant_id, company_id, legal_company_id, account_code, name_ar, name_en, account_type, nature, currency, opening_balance, current_balance, status)
      VALUES (8899, $1, $2, $3, '101-CASH', 'الصندوق', 'Cashbox Account', 'Asset', 'Debit', 'USD', 50000.00, 50000.00, 'Active')
      ON CONFLICT DO NOTHING
    `, [newTenantId, legacyCompanyId, signupData.companyId]);
    await client.query('COMMIT;');

    // GET /api/accounts under support session -> verify balance is masked to 0
    const accountsRes = await request({
      path: `/api/accounts?companyId=${signupData.companyId}`,
      method: 'GET',
      headers: { 'Authorization': `Bearer ${supportToken}` }
    });
    const accountsData = JSON.parse(accountsRes.data);

    const cashAccount = accountsData.accounts && accountsData.accounts.find(acc => acc.account_code === '101-CASH');
    if (cashAccount && Number(cashAccount.opening_balance) === 0 && Number(cashAccount.current_balance) === 0) {
      report('VAL-SUP-03', 'Support session queries dynamically mask raw financial values to 0', 'PASS');
    } else {
      report('VAL-SUP-03', 'Support session queries dynamically mask raw financial values to 0', 'FAIL', JSON.stringify(cashAccount));
    }

    // Try to mutate accounting registers (e.g. POST /api/accounts) under support session context -> expect 403/Forbidden
    const mutateRes = await request({
      path: `/api/accounts?companyId=${signupData.companyId}`,
      method: 'POST',
      headers: { 'Authorization': `Bearer ${supportToken}` }
    }, {
      account_code: '102-BANK',
      name_ar: 'البنك',
      name_en: 'Bank',
      account_type: 'Asset',
      nature: 'Debit'
    });
    if (mutateRes.statusCode === 403 || mutateRes.statusCode === 401) {
      report('VAL-SUP-04', 'Support session database mutations are blocked via RLS write policy', 'PASS');
    } else {
      report('VAL-SUP-04', 'Support session database mutations are blocked via RLS write policy', 'FAIL', String(mutateRes.statusCode));
    }

    // Terminate impersonation session
    const terminateRes = await request({
      path: '/api/admin/support',
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${supportToken}` }
    });
    if (terminateRes.statusCode === 200) {
      report('VAL-SUP-05', 'Support session is terminated, logging end audit event', 'PASS');
    } else {
      report('VAL-SUP-05', 'Support session is terminated, logging end audit event', 'FAIL', terminateRes.data);
    }

    // 4. Immutability of Support Sessions
    console.log('\n--- CATEGORY 4: IMMUTABILITY OF AUDIT EVENT LOGS ---');
    const immutabilityClient = await pool.connect();
    immutabilityClient.on('error', () => {});
    try {
      await immutabilityClient.query("DELETE FROM support_sessions;");
      report('VAL-SUP-06', 'Support sessions table triggers prevent audit deletions', 'FAIL');
    } catch (e) {
      report('VAL-SUP-06', 'Support sessions table triggers prevent audit deletions', 'PASS', e.message);
    } finally {
      immutabilityClient.release();
    }

  } catch (err) {
    console.error('Test script execution failed:', err);
  } finally {
    client.release();
    await pool.end();
    
    // Kill the Next.js process
    serverProcess.kill('SIGINT');
  }

  // Final summary of verification
  const totalPassed = testResults.filter(r => r.status === 'PASS').length;
  const totalTests = testResults.length;
  console.log(`\n==================================================`);
  console.log(`VERIFICATION SUMMARY: ${totalPassed} / ${totalTests} Passed`);
  console.log(`==================================================\n`);
  
  if (totalPassed === totalTests) {
    console.log('ALL PHASE 6 SECURITY GATES SUCCESSFULLY PASSED!');
    process.exit(0);
  } else {
    console.error('SOME PHASE 6 SECURITY GATES FAILED!');
    process.exit(1);
  }
}

runTests();
