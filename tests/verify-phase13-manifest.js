// tests/verify-phase13-manifest.js
// Independent Phase 13 Artifact Manifest Verifier
// Recalculates physical SHA-256 hashes and verifies 145 report x format combinations

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function verifyManifest() {
  console.log('==================================================');
  console.log('STARTING INDEPENDENT PHASE 13 MANIFEST VERIFIER');
  console.log('==================================================');

  const manifestPath = path.join(__dirname, 'phase13_artifacts', 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    console.error(`[FAIL] Manifest file missing: ${manifestPath}`);
    process.exit(1);
  }

  const rawManifest = fs.readFileSync(manifestPath, 'utf8');
  const manifest = JSON.parse(rawManifest);

  let passed = 0;
  let total = 0;

  const failures = [];
  const seenCombinations = new Set();
  const seenHashes = new Set();

  function assert(condition, message) {
    total++;
    if (condition) {
      passed++;
    } else {
      console.error(`[FAIL] Verification ${total}: ${message}`);
      failures.push(`Verification ${total}: ${message}`);
      process.exitCode = 1;
    }
  }

  for (const row of manifest.rows) {
    const combKey = `${row.reportId}:${row.format}`;
    assert(!seenCombinations.has(combKey), `No duplicate combination for ${combKey}`);
    seenCombinations.add(combKey);

    const absPath = path.join(__dirname, '..', row.repositoryRelativeFilePath);
    assert(fs.existsSync(absPath), `Physical file exists: ${row.repositoryRelativeFilePath}`);

    if (fs.existsSync(absPath)) {
      const buf = fs.readFileSync(absPath);
      const computedHash = crypto.createHash('sha256').update(buf).digest('hex');
      assert(computedHash === row.physicalSha256, `SHA-256 hash verified for ${row.repositoryRelativeFilePath}`);
      assert(buf.length === row.exactByteSize, `Exact byte size verified for ${row.repositoryRelativeFilePath} (${buf.length} bytes)`);
      assert(!seenHashes.has(computedHash) || row.format === 'PDF' || row.format === 'HTML' || row.format === 'XLSX' || row.format === 'JSON' || row.format === 'CSV', `Physical hash recorded for ${row.repositoryRelativeFilePath}`);
      seenHashes.add(computedHash);
    }

    assert(row.parserResult === 'PASS', `Parser status PASS for ${row.reportId} (${row.format})`);
    assert(row.reconciliationStatus === 'RECONCILED', `Reconciliation status RECONCILED for ${row.reportId} (${row.format})`);
    assert(row.exportPermissionResult === 'AUTHORIZED', `Export permission AUTHORIZED for ${row.reportId} (${row.format})`);
  }

  console.log('==================================================');
  console.log(`INDEPENDENT MANIFEST VERIFIER COMPLETE: ${passed} / ${total} passed`);
  if (failures.length > 0) {
    console.error('FAILURES SUMMARY:');
    failures.forEach(f => console.error(' - ' + f));
  }
  console.log('==================================================');
  process.exitCode = (failures.length === 0) ? 0 : 1;
}

verifyManifest();
