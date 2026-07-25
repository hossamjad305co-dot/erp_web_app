process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();

async function resolveBaseUrl() {
  const ports = [3099, 3000];
  for (const port of ports) {
    try {
      const res = await fetch(`http://localhost:${port}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (res.status === 200) return `http://localhost:${port}`;
    } catch {}
  }
  throw new Error('NO RUNNING SERVER DETECTED ON PORT 3099 OR 3000. Start next dev before running login regression.');
}

async function runLoginTests() {
  console.log('==================================================');
  console.log('RUNNING AUTHORITATIVE HTTP ROUTE LOGIN REGRESSION SUITE');
  console.log('==================================================\n');

  const BASE_URL = await resolveBaseUrl();
  console.log(`Connected to live application server at: ${BASE_URL}\n`);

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

  let cookieHeader = '';

  // 1. Valid Admin Credentials HTTP POST
  await test('1. Valid Admin Credentials POST /api/auth/login returns 200 & session cookie', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.1' },
      body: JSON.stringify({ username: 'admin', password: 'admin123', tenantId: '00000000-0000-0000-0000-000000000001' })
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
      throw new Error(`Unexpected session payload: ${JSON.stringify(data)}`);
    }
  });

  // 2. Invalid Password HTTP POST
  await test('2. Invalid Password POST /api/auth/login returns HTTP 401 with no cookie', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.2' },
      body: JSON.stringify({ username: 'admin', password: 'wrongpassword' })
    });
    if (res.status !== 401) {
      throw new Error(`Expected HTTP 401, got ${res.status}`);
    }
    const setCookie = res.headers.get('set-cookie');
    if (setCookie && setCookie.includes('token=') && !setCookie.includes('token=;')) {
      throw new Error('Invalid password issued a valid session token cookie!');
    }
  });

  // 3. Non-Existent Username HTTP POST
  await test('3. Non-Existent Username POST /api/auth/login returns HTTP 401', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.3' },
      body: JSON.stringify({ username: 'non_existent_user_999', password: 'somepassword' })
    });
    if (res.status !== 401) {
      throw new Error(`Expected HTTP 401, got ${res.status}`);
    }
  });

  // 4. Authenticated GET /api/auth/me
  await test('4. Authenticated Session GET /api/auth/me returns 200 & verified user context', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/me`, {
      method: 'GET',
      headers: { Cookie: cookieHeader, 'X-Forwarded-For': '10.0.0.4' }
    });
    if (res.status !== 200) {
      throw new Error(`Expected HTTP 200, got ${res.status}`);
    }
    const data = await res.json();
    if (!data.user || !data.user.tenantId) {
      throw new Error(`Incomplete session context returned: ${JSON.stringify(data)}`);
    }
  });

  // 5. Unauthenticated GET /api/auth/me
  await test('5. Unauthenticated GET /api/auth/me fails closed with HTTP 401', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/me`, {
      method: 'GET',
      headers: { 'X-Forwarded-For': '10.0.0.5' }
    });
    if (res.status !== 401) {
      throw new Error(`Expected HTTP 401, got ${res.status}`);
    }
  });

  console.log('\n==================================================');
  console.log(`LOGIN REGRESSION SUITE FINISHED: Passed ${passed}/${total} HTTP scenarios.`);
  console.log('==================================================\n');

  if (passed !== total) process.exit(1);
}

runLoginTests().catch(err => {
  console.error('Login regression suite failed:', err.message);
  process.exit(1);
});
