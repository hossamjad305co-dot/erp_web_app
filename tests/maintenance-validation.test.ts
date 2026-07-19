// C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/tests/maintenance-validation.test.ts
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as http from 'http';

// core imports using relative paths
import { getMaintenanceState, isFullMaintenance, assertApplicationWritesAllowed, MaintenanceModeError } from '../src/services/maintenance/core';
import { PostgresDbService } from '../src/services/db/postgres-service';
import { BIBackgroundQueue } from '../src/services/reports/background-queue';

const mutatingEndpoints = [
  { path: '/api/accounts/adjust-balance', method: 'POST' },
  { path: '/api/accounts/opening-balances', method: 'POST' },
  { path: '/api/accounts', method: 'POST' },
  { path: '/api/accounts', method: 'PUT' },
  { path: '/api/accounts', method: 'DELETE' },
  { path: '/api/assets', method: 'POST' },
  { path: '/api/assets', method: 'PUT' },
  { path: '/api/auth/login', method: 'POST' },
  { path: '/api/auth/logout', method: 'POST' },
  { path: '/api/deleted-records', method: 'POST' },
  { path: '/api/employees/attendance', method: 'POST' },
  { path: '/api/employees/payments', method: 'POST' },
  { path: '/api/employees', method: 'POST' },
  { path: '/api/employees', method: 'PUT' },
  { path: '/api/employees', method: 'DELETE' },
  { path: '/api/invoices/edit', method: 'POST' },
  { path: '/api/invoices/purchase', method: 'POST' },
  { path: '/api/invoices/returns', method: 'POST' },
  { path: '/api/invoices/sales', method: 'POST' },
  { path: '/api/manufacturing', method: 'POST' },
  { path: '/api/notifications', method: 'POST' },
  { path: '/api/partners/customers', method: 'POST' },
  { path: '/api/partners/customers', method: 'PUT' },
  { path: '/api/partners/customers', method: 'DELETE' },
  { path: '/api/partners/suppliers', method: 'POST' },
  { path: '/api/partners/suppliers', method: 'PUT' },
  { path: '/api/partners/suppliers', method: 'DELETE' },
  { path: '/api/payroll', method: 'POST' },
  { path: '/api/payroll', method: 'PUT' },
  { path: '/api/print-log', method: 'POST' },
  { path: '/api/products', method: 'POST' },
  { path: '/api/products', method: 'PUT' },
  { path: '/api/products', method: 'DELETE' },
  { path: '/api/products/transfer', method: 'POST' },
  { path: '/api/reports/favorites', method: 'POST' },
  { path: '/api/reports/favorites', method: 'DELETE' },
  { path: '/api/reports/jobs', method: 'POST' },
  { path: '/api/reports/jobs', method: 'DELETE' },
  { path: '/api/reports/query', method: 'POST' },
  { path: '/api/reports', method: 'POST' },
  { path: '/api/roles', method: 'POST' },
  { path: '/api/settings/maintenance', method: 'POST' },
  { path: '/api/settings/reset', method: 'POST' },
  { path: '/api/settings', method: 'POST' },
  { path: '/api/tables', method: 'POST' },
  { path: '/api/uploads', method: 'POST' },
  { path: '/api/users', method: 'POST' },
  { path: '/api/users', method: 'PUT' },
  { path: '/api/users', method: 'DELETE' },
  { path: '/api/vouchers/expense', method: 'POST' },
  { path: '/api/vouchers/jv', method: 'POST' },
  { path: '/api/vouchers/jv', method: 'PUT' },
  { path: '/api/vouchers/jv', method: 'DELETE' },
  { path: '/api/vouchers/payment', method: 'POST' },
  { path: '/api/vouchers/receipt', method: 'POST' },
  { path: '/api/vouchers/revalue', method: 'POST' },
  { path: '/api/warehouses', method: 'POST' },
  { path: '/api/warehouses', method: 'PUT' },
  { path: '/api/warehouses', method: 'DELETE' },
  { path: '/api/waste', method: 'POST' },
  { path: '/api/waste', method: 'PUT' }
];

function request(options: http.RequestOptions, bodyData: string = ''): Promise<{ statusCode?: number, headers: http.IncomingHttpHeaders, data: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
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
    req.on('error', reject);
    if (bodyData) {
      req.write(bodyData);
    }
    req.end();
  });
}

async function run() {
  console.log("=== STARTING MAINTENANCE MODE VERIFICATION SUITE ===");

  // 1. STATE VALIDATION TESTS
  console.log("\n[1] Running State Validation Tests...");
  
  process.env.ALBARAKA_MAINTENANCE_MODE = 'off';
  if (getMaintenanceState() !== 'off') throw new Error("State validation failed: off");
  
  process.env.ALBARAKA_MAINTENANCE_MODE = 'full';
  if (getMaintenanceState() !== 'full') throw new Error("State validation failed: full");
  
  process.env.ALBARAKA_MAINTENANCE_MODE = 'invalid-val';
  if (getMaintenanceState() !== 'full') throw new Error("State validation failed: invalid-val");

  process.env.ALBARAKA_MAINTENANCE_MODE = ' FULL ';
  if (getMaintenanceState() !== 'full') throw new Error("State validation failed: spaces not trimmed or handled");

  delete process.env.ALBARAKA_MAINTENANCE_MODE;
  (process.env as any).NODE_ENV = 'production';
  if (getMaintenanceState() !== 'full') throw new Error("State validation failed: missing in production must be full");

  (process.env as any).NODE_ENV = 'development';
  if (getMaintenanceState() !== 'off') throw new Error("State validation failed: missing in dev must be off");

  console.log("-> State Validation Tests Passed.");

  // 2. LAYER 2 DIRECT SERVICE GUARD TESTS
  console.log("\n[2] Running Layer 2 Direct Service Guard Tests...");
  process.env.ALBARAKA_MAINTENANCE_MODE = 'full';

  // DB execute guard
  const db = new PostgresDbService();
  try {
    await db.execute("INSERT INTO roles (role) VALUES ('Test')");
    throw new Error("DB execute guard failed to throw");
  } catch (err: any) {
    if (err.code !== 'MAINTENANCE_MODE') throw new Error(`DB execute guard threw incorrect error: ${err.message}`);
  }

  // DB transaction guards
  try {
    await db.beginTransaction();
    throw new Error("DB beginTransaction guard failed to throw");
  } catch (err: any) {
    if (err.code !== 'MAINTENANCE_MODE') throw new Error(`DB beginTransaction guard threw incorrect error: ${err.message}`);
  }

  try {
    await db.runInTransaction(async () => {});
    throw new Error("DB runInTransaction guard failed to throw");
  } catch (err: any) {
    if (err.code !== 'MAINTENANCE_MODE') throw new Error(`DB runInTransaction guard threw incorrect error: ${err.message}`);
  }

  // DB backup/restore guards
  try {
    await db.backup("test_back");
    throw new Error("DB backup guard failed to throw");
  } catch (err: any) {
    if (err.code !== 'MAINTENANCE_MODE') throw new Error(`DB backup guard threw incorrect error: ${err.message}`);
  }

  try {
    await db.restore("dummy_path");
    throw new Error("DB restore guard failed to throw");
  } catch (err: any) {
    if (err.code !== 'MAINTENANCE_MODE') throw new Error(`DB restore guard threw incorrect error: ${err.message}`);
  }

  // Queue guards
  try {
    await BIBackgroundQueue.createJob(1, 1, 'sales', {});
    throw new Error("Queue createJob guard failed to throw");
  } catch (err: any) {
    if (err.code !== 'MAINTENANCE_MODE') throw new Error(`Queue createJob guard threw incorrect error: ${err.message}`);
  }

  try {
    await BIBackgroundQueue.updateProgress(1, 50, 'Running');
    throw new Error("Queue updateProgress guard failed to throw");
  } catch (err: any) {
    if (err.code !== 'MAINTENANCE_MODE') throw new Error(`Queue updateProgress guard threw incorrect error: ${err.message}`);
  }

  try {
    await BIBackgroundQueue.cancelJob(1);
    throw new Error("Queue cancelJob guard failed to throw");
  } catch (err: any) {
    if (err.code !== 'MAINTENANCE_MODE') throw new Error(`Queue cancelJob guard threw incorrect error: ${err.message}`);
  }

  console.log("-> Layer 2 Service Guard Tests Passed.");

  // 3. LAUNCH APP SERVER FOR PROXY & HTTP TESTS
  console.log("\n[3] Spawning Next.js Server on port 3001 for HTTP Rehearsal...");
  process.env.PORT = '3001';
  process.env.ALBARAKA_MAINTENANCE_MODE = 'full';
  (process.env as any).NODE_ENV = 'production';

  const nodePath = process.execPath;
  const npmCliPath = 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js';
  const serverProcess = spawn(nodePath, [npmCliPath, 'run', 'dev', '--', '-p', '3001'], {
    cwd: 'C:/Users/pc/.gemini/antigravity/scratch/erp_web_app',
    shell: false,
    env: {
      ...process.env,
      DB_TYPE: 'postgres',
      DATABASE_URL: process.env.DATABASE_URL,
      JWT_SECRET: process.env.JWT_SECRET,
      PORT: '3001',
      RUNNING_E2E_TESTS: 'true',
      ALBARAKA_MAINTENANCE_MODE: 'full'
    }
  });

  serverProcess.stdout.on('data', (data) => {
    console.log(`[Next.js Server] ${data.toString().trim()}`);
  });
  serverProcess.stderr.on('data', (data) => {
    console.error(`[Next.js Server Error] ${data.toString().trim()}`);
  });

  // Wait for server to be responsive (90 seconds timeout)
  let isReady = false;
  for (let i = 0; i < 90; i++) {
    await new Promise(r => setTimeout(r, 1000));
    try {
      const res = await request({ host: 'localhost', port: 3001, path: '/api/health', method: 'GET' });
      if (res.statusCode === 200) {
        isReady = true;
        break;
      }
    } catch (e) {
      // Ignore connection failures while starting
    }
  }

  if (!isReady) {
    serverProcess.kill();
    throw new Error("Next.js Server failed to start on port 3001 within 90 seconds");
  }

  console.log("Next.js Server is ready.");

  try {
    // 4. HTTP METHOD REJECTION AND ALLOWLIST TESTS
    console.log("\n[4] Running HTTP Method Rejection & Allowlist Tests...");

    // Allowlist: Health endpoint
    const healthRes = await request({ host: 'localhost', port: 3001, path: '/api/health', method: 'GET' });
    if (healthRes.statusCode !== 200) throw new Error("Health endpoint should return 200");
    const healthData = JSON.parse(healthRes.data);
    if (healthData.maintenance !== true) throw new Error("Health endpoint should report maintenance: true");

    // Allowlist: Favicon
    const faviconRes = await request({ host: 'localhost', port: 3001, path: '/favicon.ico', method: 'GET' });
    if (faviconRes.statusCode !== 200 && faviconRes.statusCode !== 404) {
      throw new Error(`Favicon endpoint returned unexpected status: ${faviconRes.statusCode}`);
    }

    // HTML route: Main page (should return 503 and Arabic branded HTML)
    const mainPageRes = await request({
      host: 'localhost',
      port: 3001,
      path: '/',
      method: 'GET',
      headers: { 'Accept': 'text/html' }
    });
    if (mainPageRes.statusCode !== 503) throw new Error(`Main page returned status ${mainPageRes.statusCode}, expected 503`);
    if (!mainPageRes.data.includes('برنامج البركة المحاسبي قيد الصيانة المؤقتة')) {
      throw new Error("Branded Arabic maintenance page content missing");
    }

    // API Route: Blocked GET/POST/PUT/DELETE
    // Verify ALL 61 mutating HTTP handlers return 503 JSON responses
    console.log(`Verifying all ${mutatingEndpoints.length} mutating methods return 503...`);
    for (const ep of mutatingEndpoints) {
      const res = await request({
        host: 'localhost',
        port: 3001,
        path: ep.path,
        method: ep.method,
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }
      }, ep.method === 'POST' || ep.method === 'PUT' ? '{}' : '');

      if (res.statusCode !== 503) {
        throw new Error(`Endpoint ${ep.method} ${ep.path} returned status ${res.statusCode}, expected 503`);
      }
      const data = JSON.parse(res.data);
      if (data.code !== 'MAINTENANCE_MODE') {
        throw new Error(`Endpoint ${ep.method} ${ep.path} did not return code MAINTENANCE_MODE`);
      }
    }

    console.log("-> HTTP Method Rejection & Allowlist Tests Passed.");

    // 5. CONCURRENCY STRESS TEST
    console.log("\n[5] Running 50-Request Concurrency Stress Test...");
    const concurrencyTargets = [
      { path: '/api/partners/customers', method: 'POST' },
      { path: '/api/products', method: 'POST' },
      { path: '/api/vouchers/jv', method: 'POST' },
      { path: '/api/uploads', method: 'POST' },
      { path: '/api/invoices/sales', method: 'POST' }
    ];

    const promises = [];
    for (let i = 0; i < 50; i++) {
      const target = concurrencyTargets[i % concurrencyTargets.length];
      promises.push(request({
        host: 'localhost',
        port: 3001,
        path: target.path,
        method: target.method,
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }
      }, '{}'));
    }

    const results = await Promise.all(promises);
    results.forEach((res, i) => {
      if (res.statusCode !== 503) {
        throw new Error(`Concurrent request #${i} returned status ${res.statusCode}, expected 503`);
      }
    });

    console.log("-> 50-Request Concurrency Stress Test Passed.");

  } finally {
    // 6. TEARDOWN AND CLEANUP
    console.log("\n[6] Tearing down server and cleaning up...");
    try {
      const { spawnSync } = require('child_process');
      if (process.platform === 'win32') {
        spawnSync('taskkill.exe', ['/F', '/T', '/PID', String(serverProcess.pid)]);
      } else {
        serverProcess.kill('SIGKILL');
      }
    } catch (e) {
      serverProcess.kill('SIGINT');
    }
  }

  console.log("\n=== ALL MAINTENANCE MODE TESTS PASSED SUCCESSFULLY ===");
}

run().catch(err => {
  console.error("\nTEST SUITE FAILED:", err);
  process.exitCode = 1;
});
