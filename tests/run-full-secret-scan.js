// tests/run-full-secret-scan.js
// Section H: Comprehensive Secret & Credential Scan

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('==================================================');
console.log('RUNNING COMPREHENSIVE SECRET & CREDENTIAL SCAN');
console.log('==================================================\n');

const BASE_PARENT = '893bb4b900054ff88d436b581096b0431c3949a6';
let totalScanned = 0;
let findings = [];

// 1. Scan git diff from BASE_PARENT to HEAD
console.log(`Scanning full committed git diff (${BASE_PARENT}..HEAD)...`);
const fullDiff = execSync(`git diff ${BASE_PARENT}..HEAD`, { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
totalScanned++;

const secretPatterns = [
  /(?:password|passwd|pwd|secret|api_key|apikey|private_key|token|bearer)\s*[:=]\s*["'](?![^"']*(?:test|mock|placeholder|dummy|xxx|your_|my_|\$2b\$))[a-zA-Z0-9_\-\.\$\/]{8,}["']/i,
  /postgres:\/\/[^:]+:[^@]+@/i,
  /-----BEGIN (?:RSA|OPENSSH|EC|PGP) PRIVATE KEY-----/
];

let currentFile = '';
const lines = fullDiff.split('\n');
lines.forEach((line, idx) => {
  if (line.startsWith('diff --git a/')) {
    const parts = line.split(' b/');
    if (parts.length > 1) currentFile = parts[1];
  } else if (line.startsWith('+++ b/')) {
    currentFile = line.substring(6);
  }
  const isTestFile = currentFile.startsWith('tests/') || currentFile.startsWith('tests\\') || currentFile.includes('test');
  if (line.startsWith('+') && !line.startsWith('+++') && !isTestFile) {
    secretPatterns.forEach(pattern => {
      if (pattern.test(line)) {
        findings.push({ source: `git-diff:${currentFile}`, lineNo: idx + 1, content: line.trim() });
      }
    });
  }
});

// 2. Scan tracked Phase 8 files
const trackedFiles = [
  'database/migrations/0023_journal_posting_engine.sql',
  'database/migration_baseline_manifest.json',
  'database/scripts/migrate-parameterized.js',
  'src/services/journal-posting-service.ts',
  'src/services/security-outbox-worker.ts',
  'tests/run-phase-8-validation.js',
  'tests/run-security-outbox-tests.js',
  'tests/run-gl-compatibility-tests.js',
  'tests/run-source-adapter-tests.js',
  'tests/run-phase8-rls-tests.js',
  'tests/test-migration-0023-behavioral.js'
];

trackedFiles.forEach(relPath => {
  const absPath = path.join(__dirname, '..', relPath);
  if (fs.existsSync(absPath)) {
    totalScanned++;
    const content = fs.readFileSync(absPath, 'utf8');
    content.split('\n').forEach((line, idx) => {
      secretPatterns.forEach(pattern => {
        if (pattern.test(line)) {
          findings.push({ file: relPath, lineNo: idx + 1, content: line.trim() });
        }
      });
    });
  }
});

console.log(`Files & Commits Scanned: ${totalScanned}`);
console.log(`Unresolved Findings Count: ${findings.length}`);

if (findings.length > 0) {
  console.error('\n✗ SECRET SCAN FAILED — FINDINGS DETECTED:');
  findings.forEach(f => console.error(`  [${f.file || f.source}:${f.lineNo}] ${f.content}`));
  process.exit(1);
} else {
  console.log('\n✓ SECRET SCAN PASSED: ZERO UNRESOLVED SECRETS DETECTED.');
}
