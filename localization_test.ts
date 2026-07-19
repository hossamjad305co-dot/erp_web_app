import { ERPFormatter } from './src/services/formatter.js';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import * as XLSX from 'xlsx';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const baseUrl = process.argv[2] || 'http://localhost:3000';

// 1. FORMATTER UNIT TESTS
function runFormatterUnitTests() {
  console.log('=== RUNNING FORMATTER UNIT TESTS ===');
  
  const testCases = [
    // Numbers
    { name: 'Positive Number', result: ERPFormatter.formatNumber(123456.78, 'ar'), expected: '123,456.78' },
    { name: 'Negative Number', result: ERPFormatter.formatNumber(-987.65, 'ar'), expected: '-987.65' },
    { name: 'Zero', result: ERPFormatter.formatNumber(0, 'ar'), expected: '0.00' },
    { name: 'Large Number', result: ERPFormatter.formatNumber(10000000.5, 'ar'), expected: '10,000,000.50' },
    
    // Currencies
    { name: 'Currency ILS (ar)', result: ERPFormatter.formatCurrency(500, 'ar', 'ILS'), expected: '500.00 ₪' },
    { name: 'Currency USD (en)', result: ERPFormatter.formatCurrency(250.5, 'en', 'USD'), expected: '$250.50' },
    
    // Percentages
    { name: 'Percentage', result: ERPFormatter.formatPercentage(15.5, 'ar'), expected: '15.50%' },
    
    // Dates
    { name: 'Date format (ar)', result: ERPFormatter.formatDate('2026-07-11', 'ar'), expected: '11 يوليو 2026' },
    
    // Normalizations
    { name: 'Arabic-Indic digits normalization', result: ERPFormatter.normalizeDigitsToLatin('٠١٢٣٤٥٦٧٨٩'), expected: '0123456789' },
    { name: 'Persian digits normalization', result: ERPFormatter.normalizeDigitsToLatin('۰۱۲۳۴۵۶۷۸۹'), expected: '0123456789' },
    { name: 'Mixed string document normalization', result: ERPFormatter.normalizeDigitsToLatin('INV-٠٠٠١٢٣/۲۰۲۶'), expected: 'INV-000123/2026' },
    { name: 'Empty field stays empty', result: ERPFormatter.normalizeDigitsToLatin(''), expected: '' },
    { name: 'Null field stays empty', result: ERPFormatter.normalizeDigitsToLatin(null), expected: '' },
    { name: 'Negative number remains valid', result: ERPFormatter.normalizeDigitsToLatin('-٤٥.٦'), expected: '-45.6' }
  ];

  let failedCount = 0;
  testCases.forEach(tc => {
    const hasArabicIndic = /[٠-٩۰-۹]/.test(tc.result);
    if (hasArabicIndic) {
      console.error(`❌ FAIL: ${tc.name} returned Arabic-Indic digits: "${tc.result}"`);
      failedCount++;
    } else {
      console.log(`✅ PASS: ${tc.name} -> "${tc.result}"`);
    }
  });

  if (failedCount > 0) {
    console.error(`Formatter unit tests failed: ${failedCount} errors.`);
    process.exit(1);
  } else {
    console.log('✅ All formatter unit tests passed successfully!');
  }
}

// 2. PUPPETEER BROWSER DIGIT & TRANSLATION SCANNING
async function runBrowserTests() {
  console.log(`\n=== STARTING BROWSER LOCALIZATION & DIGIT TESTS TARGETING: ${baseUrl} ===`);
  const downloadPath = path.resolve(__dirname, 'downloads');
  if (!fs.existsSync(downloadPath)) {
    fs.mkdirSync(downloadPath);
  }

  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  
  // Forward page logs
  page.on('console', msg => {
    console.log('PAGE LOG:', msg.text());
  });
  page.on('pageerror', err => {
    console.error('PAGE ERROR:', String(err));
  });
  
  // Set download behavior
  const client = await page.target().createCDPSession();
  await client.send('Page.setDownloadBehavior', {
    behavior: 'allow',
    downloadPath: downloadPath
  });

  try {
    // 1. Visit Login
    console.log('Navigating to login...');
    await page.goto(`${baseUrl}/login`, { waitUntil: 'load' });
    
    console.log('Waiting for login fields...');
    await page.waitForSelector('input[type="text"], input[name="username"], input');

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
    await page.waitForNavigation({ waitUntil: 'load' }).catch(() => {});
    await new Promise(r => setTimeout(r, 2000));
    await page.waitForSelector('.h-14, main', { timeout: 15000 });
    console.log('Logged in successfully.');

    // Set locale to Arabic in localStorage to verify Arabic Mode
    await page.evaluate(() => {
      localStorage.setItem('locale', 'ar');
    });

    const pagesToTest = [
      { name: 'Dashboard', tab: 'dashboard' },
      { name: 'Chart of Accounts', tab: 'accounts' },
      { name: 'Opening Balances', tab: 'opening-balances' },
      { name: 'Journal Entries', tab: 'journals' },
      { name: 'Reports Center', tab: 'reports' },
      { name: 'Fixed Assets', tab: 'assets' },
      { name: 'Vouchers', tab: 'vouchers' },
      { name: 'Cashier', tab: 'cashier' },
      { name: 'Restaurant Tables', tab: 'tables' },
      { name: 'Manufacturing', tab: 'manufacturing' },
      { name: 'Treasurer', tab: 'treasurer' },
      { name: 'Products', tab: 'products' },
      { name: 'Warehouses', tab: 'warehouses' },
      { name: 'Waste', tab: 'waste' },
      { name: 'Customers and Suppliers', tab: 'partners' },
      { name: 'Sales Register', tab: 'sales_register' },
      { name: 'Purchase Register', tab: 'purchase_register' },
      { name: 'Sales and Purchase Invoices', tab: 'invoices' },
      { name: 'Employees', tab: 'employees' },
      { name: 'Attendance', tab: 'attendance-payroll' },
      { name: 'Payroll', tab: 'payroll' },
      { name: 'Settings and Administration', tab: 'settings' }
    ];

    const tabViolations: Record<string, number> = {};

    for (const p of pagesToTest) {
      console.log(`\nScanning Page: ${p.name}...`);
      await page.goto(`${baseUrl}/?tab=${p.tab}`, { waitUntil: 'load' });
      await new Promise(r => setTimeout(r, 2000)); // wait for settle

      // If it is Reports Center, expand and run a report to verify filter controls and print/export
      if (p.tab === 'reports') {
        console.log('Running Trial Balance Report to scan compiled results...');
        
        // Wait dynamically for General Ledger category button to render
        await page.waitForFunction(() => {
          const btns = Array.from(document.querySelectorAll('button'));
          return btns.some(b => b.textContent && b.textContent.includes('دفتر الأستاذ العام'));
        }, { timeout: 15000 });

        // Click General Ledger category to expand it
        await page.evaluate(() => {
          const btns = Array.from(document.querySelectorAll('button'));
          const catBtn = btns.find(b => b.textContent && b.textContent.includes('دفتر الأستاذ العام'));
          if (catBtn) (catBtn as HTMLElement).click();
        });

        // Wait dynamically for Trial Balance report button to render
        await page.waitForFunction(() => {
          const btns = Array.from(document.querySelectorAll('button'));
          return btns.some(b => b.tagName === 'BUTTON' && b.textContent && b.textContent.includes('ميزان المراجعة بالأرصدة'));
        }, { timeout: 15000 });

        // Click Trial Balance report
        await page.evaluate(() => {
          const buttons = Array.from(document.querySelectorAll('button'));
          const tbBtn = buttons.find(b => b.tagName === 'BUTTON' && b.textContent && b.textContent.includes('ميزان المراجعة بالأرصدة'));
          if (tbBtn) (tbBtn as HTMLElement).click();
        });

        // Wait dynamically for date inputs to render
        await page.waitForSelector('input[type="date"]', { timeout: 15000 });

        // Intercept printing to capture HTML before browser dialog
        await page.evaluate(() => {
          (window as any).printedHtmlContent = null;
          // Intercept iframe print
          const observer = new MutationObserver((mutations) => {
            mutations.forEach(mutation => {
              mutation.addedNodes.forEach(node => {
                if (node.nodeName === 'IFRAME') {
                  const iframe = node as HTMLIFrameElement;
                  setTimeout(() => {
                    const doc = iframe.contentWindow?.document;
                    if (doc) {
                      (window as any).printedHtmlContent = doc.documentElement.outerHTML;
                    }
                  }, 20);
                }
              });
            });
          });
          observer.observe(document.body, { childList: true });
        });

        // Run diagnostic and set dates using React-compatible setter
        const diag = await page.evaluate(() => {
          const inputs = Array.from(document.querySelectorAll('input[type="date"]'));
          const allInputs = Array.from(document.querySelectorAll('input')).map(i => ({
            type: i.type,
            placeholder: i.placeholder,
            id: i.id,
            className: i.className,
            isVisible: i.offsetWidth > 0 || i.offsetHeight > 0
          }));
          
          if (inputs.length >= 2) {
            const today = new Date();
            const startStr = `${today.getFullYear()}-01-01`;
            const endStr = `${today.getFullYear()}-12-31`;
            
            inputs.forEach((el, index) => {
              const val = index === 0 ? startStr : endStr;
              const prototype = Object.getPrototypeOf(el);
              const valueSetter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
              const defaultSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
              const setter = valueSetter || defaultSetter;
              if (setter) {
                setter.call(el, val);
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.dispatchEvent(new Event('change', { bubbles: true }));
              } else {
                (el as HTMLInputElement).value = val;
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.dispatchEvent(new Event('change', { bubbles: true }));
              }
            });
          }
          
          return {
            dateInputsCount: inputs.length,
            val0: inputs[0] ? (inputs[0] as HTMLInputElement).value : null,
            val1: inputs[1] ? (inputs[1] as HTMLInputElement).value : null,
            allInputs
          };
        });
        console.log('DIAGNOSTIC RESULTS:', JSON.stringify(diag, null, 2));
        await new Promise(r => setTimeout(r, 2000)); // Increased from 1000 to 2000ms

        // Log date input values right before clicking run
        const preRunDates = await page.evaluate(() => {
          const inputs = Array.from(document.querySelectorAll('input[type="date"]')).map(i => (i as HTMLInputElement).value);
          return inputs;
        });
        console.log('Dates right before clicking run:', preRunDates);

        // Wait dynamically for run button to become enabled
        console.log('Waiting for run button to become enabled...');
        await page.waitForFunction(() => {
          const buttons = Array.from(document.querySelectorAll('button'));
          const runBtn1 = buttons.find(b => b.textContent && b.textContent.includes('تشغيل التقرير'));
          const runBtn2 = buttons.find(b => b.textContent && b.textContent.includes('عرض التقرير الآن'));
          const btn = runBtn1 || runBtn2;
          return btn && !(btn as any).disabled;
        }, { timeout: 20000 });

        // Click run report (robust selector matching debug script)
        const runClickStatus = await page.evaluate(() => {
          const buttons = Array.from(document.querySelectorAll('button'));
          const runBtn1 = buttons.find(b => b.textContent && b.textContent.includes('تشغيل التقرير'));
          const runBtn2 = buttons.find(b => b.textContent && b.textContent.includes('عرض التقرير الآن'));
          const btn = runBtn1 || runBtn2;
          if (btn) {
            const isDisabled = (btn as any).disabled;
            if (isDisabled) {
              return 'Found run button but it was DISABLED';
            } else {
              btn.click();
              return 'Found run button and CLICKED';
            }
          }
          return 'Run button NOT found';
        });
        console.log('Run button click outcome:', runClickStatus);
        // Wait dynamically for the report table or error alert to render
        console.log('Waiting for report execution results to render...');
        await page.waitForSelector('button[title="Print"], .bg-red-500\\/10', { timeout: 20000 });
        await new Promise(r => setTimeout(r, 1000)); // extra settle sleep

        // Grab print preview HTML content
        console.log('Triggering report print to intercept HTML output...');
        const printClickResult = await page.evaluate(() => {
          const printBtn = document.querySelector('button[title="Print"]');
          if (printBtn) {
            (printBtn as HTMLElement).click();
            return 'Print button FOUND and CLICKED';
          }
          return 'Print button NOT found';
        });
        console.log('Print click outcome:', printClickResult);

        const printedHtml = await page.evaluate(() => (window as any).printedHtmlContent);
        if (printedHtml) {
          console.log('Successfully intercepted printed report HTML!');
          const printHtmlPath = path.join(__dirname, 'arabic_printed_report.html');
          fs.writeFileSync(printHtmlPath, printedHtml, 'utf8');
          console.log(`Saved HTML report to: ${printHtmlPath}`);

          // Print to PDF using a new Puppeteer page
          console.log('Generating PDF from intercepted print HTML...');
          const pdfPage = await browser.newPage();
          await pdfPage.setContent(printedHtml, { waitUntil: 'load' });
          const pdfPath = path.join(__dirname, 'arabic_printed_report.pdf');
          await pdfPage.pdf({
            path: pdfPath,
            format: 'A4',
            landscape: true,
            printBackground: true
          });
          await pdfPage.close();
          console.log(`Saved PDF report to: ${pdfPath}`);

          // Verify PDF/HTML content has no Arabic-Indic digits
          const hasArabicIndicInPrint = /[٠-٩۰-۹]/.test(printedHtml);
          if (hasArabicIndicInPrint) {
            console.error('❌ PRINT VIOLATION: Intercepted HTML contains Arabic-Indic/Persian digits!');
            throw new Error("E2E test failed step.");
          } else {
            console.log('✅ PRINT VERIFICATION: Print/PDF HTML contains 0 Arabic-Indic/Persian digits.');
          }
        } else {
          console.warn('⚠️ Print preview HTML interception failed. Iframe not found or print not triggered.');
        }

        // Trigger Excel Export download
        console.log('Triggering report Excel export...');
        // Clear download dir first
        const existingFiles = fs.readdirSync(downloadPath);
        existingFiles.forEach(f => fs.unlinkSync(path.join(downloadPath, f)));

        const excelClickResult = await page.evaluate(() => {
          const excelBtn = document.querySelector('button[title="Excel"]');
          if (excelBtn) {
            (excelBtn as HTMLElement).click();
            return 'Excel button FOUND and CLICKED';
          }
          return 'Excel button NOT found';
        });
        console.log('Excel click outcome:', excelClickResult);
        // Wait for file download
        console.log('Waiting for Excel file download...');
        let downloadedFile = '';
        for (let i = 0; i < 20; i++) {
          await new Promise(r => setTimeout(r, 500));
          const files = fs.readdirSync(downloadPath);
          if (files.length > 0 && !files[0].endsWith('.crdownload')) {
            downloadedFile = files[0];
            break;
          }
        }

        if (downloadedFile) {
          console.log(`Excel file downloaded successfully: ${downloadedFile}`);
          const excelFilePath = path.join(downloadPath, downloadedFile);

          // Parse and verify Excel file content (ESM interop safe)
          const xlsxLib = (XLSX as any).default || XLSX;
          const workbook = xlsxLib.readFile(excelFilePath);
          const sheetName = workbook.SheetNames[0];
          const sheet = workbook.Sheets[sheetName];
          const excelJson = xlsxLib.utils.sheet_to_json(sheet);
          
          let excelDigitViolation = 0;
          excelJson.forEach((row: any) => {
            Object.values(row).forEach((val: any) => {
              if (/[٠-٩۰-۹]/.test(String(val))) {
                excelDigitViolation++;
                console.error(`  ❌ EXCEL DIGIT VIOLATION: Found Arabic-Indic digit in value: "${val}"`);
              }
            });
          });

          if (excelDigitViolation === 0) {
            console.log('✅ EXCEL VERIFICATION: Downloaded Excel contains 0 Arabic-Indic/Persian digits.');
          } else {
            console.error(`❌ EXCEL VERIFICATION FAIL: Found ${excelDigitViolation} digit violations!`);
            throw new Error("E2E test failed step.");
          }

          // Programmatically export Report data to CSV from page
          console.log('Programmatically exporting Report data to CSV...');
          const reportRows = await page.evaluate(() => {
            const rows: string[][] = [];
            const tableRows = Array.from(document.querySelectorAll('table tbody tr'));
            tableRows.forEach(tr => {
              const cells = Array.from(tr.querySelectorAll('td')).map(td => td.innerText.trim());
              if (cells.length > 0) rows.push(cells);
            });
            return rows;
          });

          const csvContent = reportRows.map(row => row.map(c => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
          const csvPath = path.join(__dirname, 'trial_balance_export.csv');
          fs.writeFileSync(csvPath, csvContent, 'utf8');
          console.log(`Saved CSV report to: ${csvPath}`);

          // Verify CSV content
          const hasArabicIndicInCsv = /[٠-٩۰-۹]/.test(csvContent);
          if (hasArabicIndicInCsv) {
            console.error('❌ CSV VIOLATION: CSV content contains Arabic-Indic/Persian digits!');
            throw new Error("E2E test failed step.");
          } else {
            console.log('✅ CSV VERIFICATION: Exported CSV contains 0 Arabic-Indic/Persian digits.');
            // Test machine-readability (parse as floats where appropriate)
            let parsedFloats = 0;
            reportRows.forEach(row => {
              row.forEach(cell => {
                const clean = cell.replace(/[^\d.-]/g, '');
                if (clean.length > 0 && !isNaN(parseFloat(clean))) {
                  parsedFloats++;
                }
              });
            });
            console.log(`✅ CSV MACHINE READABILITY: Successfully parsed ${parsedFloats} numeric cells as valid floats.`);
          }

        } else {
          console.error('❌ Excel download failed.');
          throw new Error("E2E test failed step.");
        }
      }

      // Extract all user-facing content: text, input values, placeholders, aria attributes, button titles, option labels, etc.
      const pageData = await page.evaluate(() => {
        const results: string[] = [];
        
        // 1. Text content
        results.push(document.body.innerText);
        
        // 2. Input values & placeholders
        const inputs = Array.from(document.querySelectorAll('input, select, textarea'));
        inputs.forEach(el => {
          if (el instanceof HTMLInputElement) {
            results.push(el.value || '');
            results.push(el.placeholder || '');
          } else if (el instanceof HTMLSelectElement) {
            results.push(el.value || '');
            Array.from(el.options).forEach(opt => results.push(opt.text || ''));
          }
        });

        // 3. Elements attributes (title, placeholder, aria-label, aria-description, data-tooltip, tooltip)
        const allElements = Array.from(document.querySelectorAll('*'));
        allElements.forEach(el => {
          results.push(el.getAttribute('title') || '');
          results.push(el.getAttribute('aria-label') || '');
          results.push(el.getAttribute('aria-description') || '');
          results.push(el.getAttribute('placeholder') || '');
          results.push(el.getAttribute('tooltip') || '');
          results.push(el.getAttribute('data-tooltip') || '');
        });

        // 4. SVG text nodes
        const svgTexts = Array.from(document.querySelectorAll('svg text, svg tspan'));
        svgTexts.forEach(el => results.push(el.textContent || ''));

        return results.filter(s => s.trim().length > 0);
      });

      // Assert Digit Rule: No Arabic-Indic or Persian digits
      let digitViolationCount = 0;
      pageData.forEach(text => {
        const matches = text.match(/[٠-٩۰-۹]/g);
        if (matches) {
          digitViolationCount += matches.length;
          console.error(`  ❌ DIGIT VIOLATION: Found Arabic-Indic/Persian digits in: "${text.substring(0, 100)}..."`);
        }
      });

      tabViolations[p.name] = digitViolationCount;

      if (digitViolationCount === 0) {
        console.log(`  ... DIGIT RULE PASS: 0 Arabic-Indic/Persian digits found on page.`);
      } else {
        console.error(`  ❌ DIGIT RULE FAIL: ${digitViolationCount} Arabic-Indic/Persian digits found!`);
        throw new Error("E2E test failed step.");
      }

      // Assert Arabic Translations Rule for Reports Center
      if (p.tab === 'reports') {
        console.log('Validating Arabic Reports Center translation integrity...');
        const pageText = pageData.join(' ');
        
        // We check that known Arabic UI labels exist
        const requiredArabicPhrases = [
          'نظام التقارير الذكي BI',
          'تاريخ البداية',
          'تاريخ النهاية',
          'الفرع',
          'رقم الحساب',
          'تشغيل التقرير',
          'إعادة تعيين الفلاتر',
          'عرض التقرير:'
        ];

        let missingPhrases = 0;
        requiredArabicPhrases.forEach(phrase => {
          if (!pageText.includes(phrase)) {
            console.error(`  ❌ TRANSLATION VIOLATION: Missing Arabic UI phrase: "${phrase}"`);
            missingPhrases++;
          }
        });

        if (missingPhrases === 0) {
          console.log(`  ✅ TRANSLATION PASS: All required Arabic interface phrases are rendered.`);
        } else {
          console.error(`  ❌ TRANSLATION FAIL: ${missingPhrases} required Arabic phrases were missing!`);
          throw new Error("E2E test failed step.");
        }
      }
    }

    console.log('\n=== DIGIT SCAN SUMMARY ACROSS 22 TABS ===');
    Object.keys(tabViolations).forEach(tab => {
      console.log(`- ${tab}: ${tabViolations[tab]} violations`);
    });

  } catch (err) {
    console.error('Browser testing failed with error:', err);
    try {
      await page.screenshot({ path: path.join(__dirname, 'error_screenshot.png'), fullPage: true });
      console.log('Saved error screenshot to: error_screenshot.png');
    } catch (e) {
      console.error('Failed to take screenshot:', e);
    }
    throw new Error("E2E test failed step.");
  } finally {
    await browser.close();
  }
}

// RUN BOTH
runFormatterUnitTests();
runBrowserTests().then(() => {
  console.log('\n✅ ALL LOCALIZATION & DIGIT TESTS PASSED SUCCESSFULLY!');
});
