// tests/run-security-outbox-tests.js
// Phase 8 Security Event Outbox & Worker Test Suite

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();
const { Client } = require('pg');
const { runSafetyCheck } = require('./db-safety-guard');
const { validateTestRunner } = require('./test-runner-guard');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Ensure compiled dist/ exists
if (!fs.existsSync(path.join(__dirname, '../dist/services/security-outbox-worker.js'))) {
  execSync('npx tsc --skipLibCheck --noEmit false --outDir dist --module commonjs --moduleResolution node --target ES2020 --esModuleInterop src/services/journal-posting-service.ts src/services/security-outbox-worker.ts src/services/audit-service.ts src/services/db/index.ts src/services/db/postgres-service.ts src/services/context-store.ts', { cwd: path.join(__dirname, '..'), stdio: 'inherit' });
}

const { SecurityOutboxWorker } = require('../dist/services/security-outbox-worker');

const dbUrl = process.env.DATABASE_URL;
runSafetyCheck();
validateTestRunner('phase8_acceptance_clean');

async function runTests() {
  console.log('==================================================');
  console.log('RUNNING PHASE 8 SECURITY OUTBOX WORKER SUITE');
  console.log('==================================================\n');

  const client = new Client({
    connectionString: dbUrl.replace(/\?sslmode=require$/, ''),
    ssl: { rejectUnauthorized: false }
  });
  await client.connect();

  const tenantId = 'e8273b50-f8f2-498c-bb07-d3eb7c8a6fdf';
  const companyId = 1;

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

  // Test 1: Worker Claims and Processes Pending Outbox Events
  await test('Worker Claims and Processes Pending Outbox Events', async () => {
    // Insert pending test outbox row
    const insertRes = await client.query(
      `INSERT INTO security_event_outbox (
         tenant_id, legal_company_id, event_type, redacted_metadata, status
       ) VALUES ($1, $2, 'TEST_SECURITY_EVENT', '{"ip": "127.0.0.1"}', 'PENDING')
       RETURNING id, event_id;`,
      [tenantId, companyId]
    );
    const rowId = insertRes.rows[0].id;
    const eventId = insertRes.rows[0].event_id;

    // Process batch
    const summary = await SecurityOutboxWorker.processBatch('worker-test-agent', 10);
    if (summary.processedCount === 0) {
      throw new Error('Worker failed to process pending outbox event.');
    }

    const rowStatus = (await client.query(`SELECT status FROM security_event_outbox WHERE id = $1;`, [rowId])).rows[0].status;
    if (rowStatus !== 'PROCESSED') {
      throw new Error(`Outbox row status should be PROCESSED, got ${rowStatus}`);
    }

    // Verify idempotent delivery to audit_events
    const auditRes = await client.query(`SELECT * FROM audit_events WHERE event_id = $1;`, [eventId]);
    if (auditRes.rows.length !== 1) {
      throw new Error(`Expected exactly 1 audit event for event_id ${eventId}`);
    }
  });

  // Test 2: Worker Lease Expiration Recovery
  await test('Worker Lease Expiration Recovery', async () => {
    // Insert stuck PROCESSING outbox row with 6-minute old lease
    const insertRes = await client.query(
      `INSERT INTO security_event_outbox (
         tenant_id, legal_company_id, event_type, redacted_metadata, status, locked_at, locked_by
       ) VALUES ($1, $2, 'STALE_LEASE_EVENT', '{"ip": "127.0.0.1"}', 'PROCESSING', CURRENT_TIMESTAMP - INTERVAL '6 minutes', 'crashed-worker')
       RETURNING id;`,
      [tenantId, companyId]
    );
    const rowId = insertRes.rows[0].id;

    // Process batch with new worker
    const summary = await SecurityOutboxWorker.processBatch('recovery-worker-agent', 10);
    if (summary.processedCount === 0) {
      throw new Error('Worker failed to reclaim stale processing lease.');
    }

    const rowStatus = (await client.query(`SELECT status FROM security_event_outbox WHERE id = $1;`, [rowId])).rows[0].status;
    if (rowStatus !== 'PROCESSED') {
      throw new Error(`Stale lease outbox row should transition to PROCESSED, got ${rowStatus}`);
    }
  });

  await client.end();

  console.log(`\nSECURITY OUTBOX SUITE COMPLETE: Passed ${passed}/${total} scenarios.`);
  if (passed !== total) process.exit(1);
}

runTests().catch(err => {
  console.error('Security Outbox Suite Crashed:', err);
  process.exit(1);
});
