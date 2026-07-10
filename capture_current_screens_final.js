// capture_current_screens_final.js
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const baseUrl = 'http://localhost:3000';
const outputDir = 'C:\\Users\\pc\\.gemini\\antigravity\\brain\\c830efc8-db1a-4e09-ae96-a1bfa332360c\\screenshots';

if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

const tabs = [
  'dashboard',
  'invoices',
  'journals',
  'products',
  'cashier',
  'reports',
  'settings'
];

async function run() {
  console.log(`Starting screen capture targeting: ${baseUrl}`);
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    defaultViewport: { width: 1440, height: 900 },
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  
  try {
    // 1. Capture Login
    console.log('Navigating to login page...');
    await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 2000));
    await page.screenshot({ path: path.join(outputDir, 'login_after.png') });
    console.log('Login page screenshot captured.');

    // Login
    console.log('Logging in...');
    await page.type('input[placeholder*="username"], input[name="username"], input[type="text"]', 'admin');
    await page.type('input[placeholder*="password"], input[name="password"], input[type="password"]', 'admin123');
    const submitBtn = await page.$('button[type="submit"]');
    if (submitBtn) {
      await submitBtn.click();
    } else {
      await page.keyboard.press('Enter');
    }
    await page.waitForNavigation({ waitUntil: 'networkidle2' });
    console.log('Login successful.');

    // 2. Capture tabs
    for (const tab of tabs) {
      console.log(`Navigating to tab ${tab}...`);
      await page.goto(`${baseUrl}/?tab=${tab}`, { waitUntil: 'networkidle2' });
      await new Promise(r => setTimeout(r, 3000));
      await page.screenshot({ path: path.join(outputDir, `${tab}_after.png`) });
      console.log(`Screenshot for tab ${tab} captured.`);
    }

    // 3. Capture Mobile Viewport version of Dashboard
    console.log('Setting viewport to mobile...');
    await page.setViewport({ width: 375, height: 812 });
    await page.goto(`${baseUrl}/?tab=dashboard`, { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 2000));
    await page.screenshot({ path: path.join(outputDir, 'mobile_dashboard_after.png') });
    console.log('Mobile dashboard screenshot captured.');

    // 4. Capture Mobile view of Cashier
    await page.goto(`${baseUrl}/?tab=cashier`, { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 2000));
    await page.screenshot({ path: path.join(outputDir, 'mobile_cashier_after.png') });
    console.log('Mobile cashier screenshot captured.');

  } catch (err) {
    console.error('Error during screen capture:', err);
  } finally {
    await browser.close();
    console.log('Browser closed. Screen capture done!');
  }
}

run();
