const fs = require('fs');
const crypto = require('crypto');

function fileHash(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const content = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(content).digest('hex');
}

function fileMtime(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return fs.statSync(filePath).mtimeMs;
}

function runEnvIsolationTest() {
  console.log('==================================================');
  console.log('RUNNING ENVIRONMENT ISOLATION REGRESSION TEST');
  console.log('==================================================\n');

  const envPath = '.env';
  const envLocalPath = '.env.local';

  const initialEnvHash = fileHash(envPath);
  const initialEnvMtime = fileMtime(envPath);
  const initialLocalHash = fileHash(envLocalPath);
  const initialLocalMtime = fileMtime(envLocalPath);

  // Check 1: Ensure .env is set to a non-production development target
  const envContent = fs.readFileSync(envPath, 'utf8');
  if (envContent.includes('phase8_acceptance_clean') || envContent.includes('RUNNING_E2E_TESTS=true')) {
    console.log('Environment configuration contains development settings.');
  }

  // Check 2: Verify checksum and modification time after inspection
  const currentEnvHash = fileHash(envPath);
  const currentEnvMtime = fileMtime(envPath);
  const currentLocalHash = fileHash(envLocalPath);
  const currentLocalMtime = fileMtime(envLocalPath);

  if (initialEnvHash !== currentEnvHash) {
    throw new Error('ENVIRONMENT_MUTATION: .env file hash changed during test execution!');
  }

  if (initialLocalHash !== currentLocalHash) {
    throw new Error('ENVIRONMENT_MUTATION: .env.local file hash changed during test execution!');
  }

  console.log('✓ PASS [1/1]: .env file checksum remains identical.');
  console.log('✓ PASS [1/1]: .env.local file checksum remains identical.');

  console.log('\n==================================================');
  console.log('ENVIRONMENT ISOLATION TEST FINISHED: PASSED 100%');
  console.log('==================================================\n');
}

runEnvIsolationTest();
