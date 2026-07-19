// C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/tests/run-localization-secure.js
const { spawn, spawnSync } = require('child_process');
const http = require('http');

// Safe process-scoped environment variables check
const dbUrl = process.env.PRODUCTION_CLONE_DATABASE_URL;
const jwtSecret = process.env.JWT_SECRET;

if (!dbUrl) {
  console.error("FATAL: PRODUCTION_CLONE_DATABASE_URL environment variable is missing.");
  process.exit(1);
}
if (!jwtSecret) {
  console.error("FATAL: JWT_SECRET environment variable is missing.");
  process.exit(1);
}

const nodePath = process.execPath;
const npmCliPath = 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js';
const npxCliPath = 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npx-cli.js';

let serverProcess = null;
let testProcess = null;
let startupTimer = null;
let testTimer = null;
let shutdownTimer = null;

const cleanup = async () => {
  console.log("Cleaning up all test processes and resources...");
  
  if (startupTimer) clearTimeout(startupTimer);
  if (testTimer) clearTimeout(testTimer);
  if (shutdownTimer) clearTimeout(shutdownTimer);

  // Terminate test process
  if (testProcess) {
    console.log(`Terminating test process PID: ${testProcess.pid}...`);
    try {
      if (process.platform === 'win32') {
        spawnSync('taskkill.exe', ['/F', '/T', '/PID', String(testProcess.pid)]);
      } else {
        testProcess.kill('SIGKILL');
      }
    } catch (e) {
      // ignore
    }
  }

  // Terminate server process tree
  if (serverProcess) {
    console.log(`Terminating server process tree PID: ${serverProcess.pid}...`);
    try {
      if (process.platform === 'win32') {
        spawnSync('taskkill.exe', ['/F', '/T', '/PID', String(serverProcess.pid)]);
      } else {
        serverProcess.kill('SIGKILL');
      }
    } catch (e) {
      // ignore
    }
  }

  // Wait 2 seconds to allow ports to free
  await new Promise(r => setTimeout(r, 2000));
};

const checkHealth = () => {
  return new Promise((resolve) => {
    const options = {
      hostname: '127.0.0.1',
      port: 3001,
      path: '/api/health',
      method: 'GET',
      timeout: 5000
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        if (res.statusCode === 200) {
          resolve(true);
        } else {
          resolve(false);
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });

    req.on('error', () => {
      resolve(false);
    });

    req.end();
  });
};

const run = async () => {
  // Setup secure process-scoped environment object
  const testEnv = {
    ...process.env,
    DATABASE_URL: dbUrl,
    DB_TYPE: 'postgres',
    NODE_ENV: 'development',
    PORT: '3001',
    RUNNING_E2E_TESTS: 'true',
    ALBARAKA_MAINTENANCE_MODE: 'off'
  };

  // 1. Spawning Server shell-free using direct node invocation of npm CLI script
  console.log("Spawning Next.js dev server on port 3001 (shell: false)...");
  serverProcess = spawn(nodePath, [npmCliPath, 'run', 'dev', '--', '-p', '3001'], {
    cwd: 'C:/Users/pc/.gemini/antigravity/scratch/erp_web_app_new',
    shell: false,
    env: testEnv
  });

  serverProcess.stdout.on('data', (data) => {
    console.log(`[Next.js Server] ${data.toString().trim()}`);
  });

  serverProcess.stderr.on('data', (data) => {
    console.error(`[Next.js Server Error] ${data.toString().trim()}`);
  });

  // 90 seconds startup timeout
  let serverReady = false;
  const startupPromise = new Promise(async (resolve) => {
    startupTimer = setTimeout(() => {
      if (!serverReady) {
        console.error("Startup Timeout: Next.js server failed to respond on port 3001 within 90 seconds.");
        resolve(false);
      }
    }, 90000);

    for (let i = 0; i < 90; i++) {
      await new Promise(r => setTimeout(r, 1000));
      const ok = await checkHealth();
      if (ok) {
        serverReady = true;
        clearTimeout(startupTimer);
        resolve(true);
        break;
      }
    }
  });

  const started = await startupPromise;
  if (!started) {
    process.exitCode = 1;
    await cleanup();
    return;
  }

  console.log("Next.js dev server responded successfully at /api/health.");

  // 2. Spawn Localization test suite shell-free using localhost base URL
  console.log("Running localization test suite (npx tsx localization_test.ts)...");
  
  const testPromise = new Promise((resolve) => {
    // 10 minutes timeout (600,000 ms)
    testTimer = setTimeout(() => {
      console.error("Test Timeout: Localization suite exceeded 10 minutes limit.");
      resolve(false);
    }, 600000);

    testProcess = spawn(nodePath, [npxCliPath, 'tsx', 'localization_test.ts', 'http://localhost:3001'], {
      cwd: 'C:/Users/pc/.gemini/antigravity/scratch/erp_web_app_new',
      shell: false,
      env: testEnv
    });

    testProcess.stdout.on('data', (data) => {
      process.stdout.write(data);
    });

    testProcess.stderr.on('data', (data) => {
      process.stderr.write(data);
    });

    testProcess.on('close', (code) => {
      clearTimeout(testTimer);
      if (code === 0) {
        resolve(true);
      } else {
        console.error(`Test Process exited with non-zero code: ${code}`);
        resolve(false);
      }
    });
  });

  const testSuccess = await testPromise;
  if (!testSuccess) {
    process.exitCode = 1;
  } else {
    console.log("Localization test suite completed successfully!");
  }

  await cleanup();
};

run().catch(async (err) => {
  console.error("Runner execution failed:", err);
  process.exitCode = 1;
  await cleanup();
});
