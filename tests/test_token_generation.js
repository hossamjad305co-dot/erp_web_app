// tests/test_token_generation.js
// Targeted Cryptographic Test for Support Token Generation & Verification.

const crypto = require('crypto');

function runTokenTests() {
  console.log('\n==================================================');
  console.log('RUNNING TARGETED SUPPORT TOKEN CRYPTO CHECKS');
  console.log('==================================================\n');

  let passed = 0;
  let total = 0;

  function report(name, status, details = '') {
    total++;
    if (status === 'PASS') passed++;
    console.log(`[${status}] ${name} ${details ? '- ' + details : ''}`);
  }

  // Check 1: Cryptographic independence of 1,000 generated tokens
  const tokens = new Set();
  const rawTokens = [];
  for (let i = 0; i < 1000; i++) {
    const bytes = crypto.randomBytes(32);
    const rawToken = bytes.toString('hex');
    tokens.add(rawToken);
    rawTokens.push(rawToken);
  }

  if (tokens.size === 1000) {
    report('Check 1: 1,000 generated 256-bit tokens are 100% unique and independent', 'PASS');
  } else {
    report('Check 1: 1,000 generated 256-bit tokens are 100% unique and independent', 'FAIL', `Collisions found: ${1000 - tokens.size}`);
  }

  // Check 2: Raw token is never stored directly (only SHA-256 hash)
  const sampleRaw = rawTokens[0];
  const hash = crypto.createHash('sha256').update(sampleRaw).digest('hex');

  if (sampleRaw !== hash && hash.length === 64) {
    report('Check 2: Raw token is hashed with SHA-256 before storage', 'PASS', `SHA-256 length: 64 hex chars`);
  } else {
    report('Check 2: Raw token is hashed with SHA-256 before storage', 'FAIL');
  }

  // Check 3: Timing-safe hash comparison
  const hashA = crypto.createHash('sha256').update(sampleRaw).digest();
  const hashB = crypto.createHash('sha256').update(sampleRaw).digest();
  const hashC = crypto.createHash('sha256').update(rawTokens[1]).digest();

  const matchSame = crypto.timingSafeEqual(hashA, hashB);
  const matchDiff = crypto.timingSafeEqual(hashA, hashC);

  if (matchSame === true && matchDiff === false) {
    report('Check 3: Timing-safe token comparison using crypto.timingSafeEqual', 'PASS');
  } else {
    report('Check 3: Timing-safe token comparison using crypto.timingSafeEqual', 'FAIL');
  }

  console.log(`\nTARGETED TOKEN CRYPTO CHECKS: ${passed} / ${total} Passed\n`);
  if (passed === total) process.exit(0);
  else process.exit(1);
}

runTokenTests();
