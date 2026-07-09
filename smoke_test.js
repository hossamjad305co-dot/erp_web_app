const puppeteer = require('puppeteer-core');

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const tabs = [
  'dashboard',
  'accounts',
  'opening-balances',
  'journals',
  'reports',
  'assets',
  'vouchers',
  'cashier',
  'tables',
  'manufacturing',
  'treasurer',
  'products',
  'waste',
  'partners',
  'sales_register',
  'purchase_register',
  'invoices',
  'employees',
  'attendance-payroll',
  'payroll',
  'warehouses',
  'settings'
];

async function run() {
  console.log('Starting Puppeteer smoke test...');
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  
  // Listen for console messages and page errors
  const errors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.log(`[Browser Console Error] Tab=${currentTab}: ${msg.text()}`);
      errors.push({ tab: currentTab, type: 'console', message: msg.text() });
    }
  });

  page.on('pageerror', err => {
    console.log(`[Browser Page Crash/Error] Tab=${currentTab}: ${err.toString()}`);
    errors.push({ tab: currentTab, type: 'pageerror', message: err.toString() });
  });

  let currentTab = 'login';
  
  try {
    // 1. Visit Login
    console.log('Navigating to login page...');
    await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle2' });
    
    // Login
    console.log('Logging in...');
    await page.type('input[placeholder*="username"], input[name="username"], input[type="text"]', 'admin');
    await page.type('input[placeholder*="password"], input[name="password"], input[type="password"]', 'admin123');
    
    // Find and click submit
    const submitBtn = await page.$('button[type="submit"]');
    if (submitBtn) {
      await submitBtn.click();
    } else {
      console.log('Submit button not found, pressing Enter...');
      await page.keyboard.press('Enter');
    }
    
    // Wait for main page navigation
    await page.waitForNavigation({ waitUntil: 'networkidle2' });
    console.log('Login successful, on main app dashboard.');

    // 2. Iterate over all tabs
    const results = [];
    for (const tab of tabs) {
      currentTab = tab;
      console.log(`\nTesting tab: ${tab}...`);
      
      const tabUrl = `http://localhost:3000/?tab=${tab}`;
      await page.goto(tabUrl, { waitUntil: 'networkidle2' });
      
      // Let it settle for a bit
      await new Promise(r => setTimeout(r, 2000));
      
      // Check if page shows "This page couldn't load"
      const bodyText = await page.evaluate(() => document.body.innerText);
      const isBroken = bodyText.includes("This page couldn’t load") || 
                       bodyText.includes("Internal Server Error") || 
                       bodyText.includes("Application error") || 
                       bodyText.includes("TypeError") ||
                       bodyText.includes("ReferenceError");
      
      const tabErrors = errors.filter(e => e.tab === tab);
      
      results.push({
        tab,
        success: !isBroken && tabErrors.length === 0,
        isBrokenPage: isBroken,
        hasConsoleErrors: tabErrors.length > 0,
        textSnippet: bodyText.substring(0, 100).replace(/\n/g, ' ')
      });
      
      console.log(`Tab ${tab} status: ${isBroken || tabErrors.length > 0 ? 'FAILED / BROKEN' : 'LOADED SUCCESSFULLY'}`);
    }

    console.log('\n=== SMOKE TEST RESULTS ===');
    console.table(results);

    const failedTabs = results.filter(r => !r.success);
    if (failedTabs.length > 0) {
      console.log(`\n❌ Failed Tabs: ${failedTabs.map(f => f.tab).join(', ')}`);
      
      console.log('\nDetailed Errors:');
      errors.forEach(e => {
        console.log(`- Tab ${e.tab} (${e.type}): ${e.message}`);
      });
    } else {
      console.log('\n✅ All tabs loaded successfully without any page or console errors!');
    }

  } catch (err) {
    console.error('Smoke test script execution failed:', err);
  } finally {
    await browser.close();
  }
}

run();
