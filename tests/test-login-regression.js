process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();

const BASE_URL = 'http://localhost:3000';

async function runLoginTests() {
  console.log('==================================================');
  console.log('RUNNING AUTOMATED LOGIN REGRESSION SUITE');
  console.log('==================================================\n');

  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    try {
      await fn();
      console.log(`✓ PASS [${total}]: ${name}`);
      passed++;
    } catch (err) {
      console.error(`✗ FAIL [${total}]: ${name}`);
      console.error(`  Error: ${err.message}`);
    }
  }

  // 1. Valid Admin Credentials Login
  let cookieHeader = '';
  await test('Valid Admin Credentials Login returns 200 & session payload', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '10.0.0.1'
      },
      body: JSON.stringify({ username: 'admin', password: 'admin123' })
    });
    if (res.status !== 200) {
      const txt = await res.text();
      throw new Error(`Expected HTTP 200, got ${res.status}: ${txt}`);
    }
    const setCookie = res.headers.get('set-cookie');
    if (!setCookie || !setCookie.includes('token=')) {
      throw new Error('Response did not set HTTP-only token cookie');
    }
    cookieHeader = setCookie.split(';')[0];
    const data = await res.json();
    if (!data.user || data.user.username !== 'admin' || data.user.role !== 'Administrator') {
      throw new Error(`Unexpected user payload: ${JSON.stringify(data)}`);
    }
  });

  // 2. Invalid Password Returns Controlled 401
  await test('Invalid Password Returns Controlled 401', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '10.0.0.2'
      },
      body: JSON.stringify({ username: 'admin', password: 'wrongpassword' })
    });
    if (res.status !== 401) {
      throw new Error(`Expected HTTP 401, got ${res.status}`);
    }
    const data = await res.json();
    if (!data.message || (!data.message.includes('Invalid') && !data.message.includes('غير صحيحة'))) {
      throw new Error(`Unexpected message format: ${data.message}`);
    }
  });

  // 3. Non-Existent Username Returns Controlled 401
  await test('Non-Existent Username Returns Controlled 401', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '10.0.0.3'
      },
      body: JSON.stringify({ username: 'non_existent_user_999', password: 'somepassword' })
    });
    if (res.status !== 401) {
      throw new Error(`Expected HTTP 401, got ${res.status}`);
    }
  });

  // 4. Authenticated Session /api/auth/me returns 200
  await test('Authenticated Session /api/auth/me returns 200 & session info', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/me`, {
      method: 'GET',
      headers: {
        Cookie: cookieHeader,
        'X-Forwarded-For': '10.0.0.4'
      }
    });
    if (res.status !== 200) {
      throw new Error(`Expected HTTP 200, got ${res.status}`);
    }
    const data = await res.json();
    if (!data.user || !data.user.tenantId) {
      throw new Error(`Session incomplete: ${JSON.stringify(data)}`);
    }
  });

  // 5. Unauthenticated Session /api/auth/me returns 401
  await test('Unauthenticated Session /api/auth/me returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/me`, {
      method: 'GET',
      headers: {
        'X-Forwarded-For': '10.0.0.5'
      }
    });
    if (res.status !== 401) {
      throw new Error(`Expected HTTP 401, got ${res.status}`);
    }
  });

  console.log('\n==================================================');
  console.log(`AUTOMATED LOGIN SUITE FINISHED: Passed ${passed}/${total} scenarios.`);
  console.log('==================================================\n');

  if (passed !== total) process.exit(1);
}

runLoginTests().catch(err => {
  console.error('Login suite crashed:', err);
  process.exit(1);
});
