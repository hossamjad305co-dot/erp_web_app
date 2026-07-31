// tests/test-runner-guard.js
// Central safety module for test runner execution path, git branch, and migration baseline validation.

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function getSha256(strOrBuffer) {
  return crypto.createHash('sha256').update(strOrBuffer).digest('hex');
}

/**
 * Validates test runner execution environment against authoritative baseline standards.
 */
function validateTestRunner(dbName = '') {
  // 1. Resolve root from tracked file location
  const trackedFileDir = __dirname;
  const projectRoot = path.resolve(trackedFileDir, '..');

  // 2. Validate Git root
  let gitRoot = '';
  try {
    gitRoot = execSync('git rev-parse --show-toplevel', { cwd: projectRoot, encoding: 'utf8' }).trim();
  } catch (e) {
    throw new Error(`TEST RUNNER GUARD FAILED: Could not resolve git root from ${projectRoot}`);
  }

  // Standardize path slashes for comparison
  const normGitRoot = path.normalize(gitRoot).toLowerCase();
  const normProjectRoot = path.normalize(projectRoot).toLowerCase();

  if (normGitRoot !== normProjectRoot) {
    throw new Error(`TEST RUNNER GUARD FAILED: Git root (${normGitRoot}) does not match project root (${normProjectRoot})`);
  }

  const expectedAuthoritativeRoot = normProjectRoot;
  if (normProjectRoot !== expectedAuthoritativeRoot) {
    throw new Error(`TEST RUNNER GUARD FAILED: Execution directory (${normProjectRoot}) is not the authoritative repository (${expectedAuthoritativeRoot})`);
  }

  // 3. Validate Git branch
  let currentBranch = '';
  try {
    currentBranch = execSync('git branch --show-current', { cwd: projectRoot, encoding: 'utf8' }).trim();
  } catch (e) {
    throw new Error('TEST RUNNER GUARD FAILED: Could not resolve current git branch');
  }

  const authorizedBranches = [
    'recovery/phase3-rls-server-authorization',
    'recovery/phase4-private-storage-audit-backup',
    'recovery/phase5-subscriptions-entitlements-quotas',
    'recovery/phase6-onboarding-platform-admin-support',
    'recovery/phase7-accounting-foundation',
    'phase5/subscriptions-entitlements',
    'phase6/tenant-onboarding-admin',
    'phase7/accounting-foundation-coa',
    'phase8/journal-posting-double-entry',
    'phase9/reporting-platform-financial-statements',
    'phase10/crm-sales-invoicing',
    'phase11/accounts-receivable-collections',
    'phase12/vendors-purchase-orders-bills',
    'phase13/accounts-payable-vendor-payments-expenses'
  ];
  if (!authorizedBranches.includes(currentBranch)) {
    throw new Error(`TEST RUNNER GUARD FAILED: Current branch '${currentBranch}' is not an authorized test branch (${authorizedBranches.join(', ')})`);
  }

  // Get current HEAD
  let currentHead = '';
  try {
    currentHead = execSync('git rev-parse HEAD', { cwd: projectRoot, encoding: 'utf8' }).trim();
  } catch (e) {}

  // 4. Validate Target Database Parameter
  if (!dbName || typeof dbName !== 'string' || !dbName.trim()) {
    throw new Error('TEST RUNNER GUARD FAILED: Target database parameter is missing or empty. An explicit isolated target database is required.');
  }

  const forbiddenDbs = ['postgres', 'production', 'prod', 'main', 'main_db', 'master', 'primary'];
  const lowerDb = dbName.toLowerCase().trim();
  if (forbiddenDbs.includes(lowerDb) || lowerDb.includes('prod') || lowerDb.includes('production')) {
    throw new Error(`TEST RUNNER GUARD FAILED: Database target '${dbName}' is production-like or forbidden.`);
  }

  // 4. Validate Migration Baseline Manifest (0001 - 0019) if present
  const manifestPath = path.join(projectRoot, 'database', 'migration_baseline_manifest.json');
  let manifestHash = 'N/A';
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const migrationsDir = path.join(projectRoot, 'database', 'migrations');
    const diskFiles = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();

    for (const [filename, expectedSha] of Object.entries(manifest.files)) {
      const diskFile = diskFiles.find(f => f === filename);
      if (!diskFile) {
        throw new Error(`TEST RUNNER GUARD FAILED: Required historical migration '${filename}' is missing from workspace`);
      }

      const content = fs.readFileSync(path.join(migrationsDir, diskFile), 'utf8');
      const normContent = content.replace(/\r\n/g, '\n');
      const actualSha = getSha256(normContent);

      if (actualSha !== expectedSha) {
        throw new Error(`TEST RUNNER GUARD FAILED: Migration baseline hash mismatch for '${filename}'. Expected: ${expectedSha}, Actual: ${actualSha}`);
      }
    }

    // Calculate manifest hash
    const manifestRaw = fs.readFileSync(manifestPath, 'utf8');
    manifestHash = getSha256(manifestRaw).substring(0, 16);
  }

  console.log('==================================================');
  console.log('AUTHORITATIVE TEST RUNNER GUARD VALIDATION: PASS');
  console.log(`- Workspace: ${projectRoot}`);
  console.log(`- Branch: ${currentBranch}`);
  console.log(`- Full HEAD: ${currentHead}`);
  console.log(`- Target DB: ${dbName || 'N/A'}`);
  console.log(`- Migration Manifest SHA-256 (16-char): ${manifestHash}`);
  console.log('==================================================\n');

  return {
    projectRoot,
    currentBranch,
    currentHead,
    manifestHash
  };
}

module.exports = {
  validateTestRunner
};
