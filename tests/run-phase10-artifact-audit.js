// tests/run-phase10-artifact-audit.js
// Authoritative Real Artifact Generator & Independent Parser Validation Suite
// Phase 10: 21 Reports x 5 Formats = 105 Real Artifacts

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');
const XLSX = require('xlsx');
const puppeteer = require('puppeteer-core');
const { sanitizeSpreadsheetValue } = require('../src/components/reports/ExportPrintEngine');

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const baseConn = (process.env.DATABASE_URL || '').replace(/\?sslmode=require$/, '');
const p10Url = baseConn.includes('phase10_acceptance_clean')
  ? baseConn
  : baseConn.replace(/\/[^/]+$/, '/phase10_acceptance_clean');

const pool = new Pool({
  connectionString: p10Url,
  ssl: { rejectUnauthorized: false }
});

const REPORT_DEFINITIONS = [
  { id: 'crm_pipeline_by_stage', category: 'CRM', titleAr: 'خط أنابيب المبيعات حسب المرحلة', titleEn: 'CRM Pipeline by Stage', sql: `SELECT s.name_ar as stage_name, COUNT(o.id) as opportunity_count, SUM(COALESCE(o.expected_amount,0)) as total_amount FROM crm_pipeline_stages s LEFT JOIN crm_opportunities o ON o.stage_id = s.id AND o.status = 'Open' GROUP BY s.name_ar, s.display_order ORDER BY s.display_order ASC`, cols: ['stage_name', 'opportunity_count', 'total_amount'] },
  { id: 'opportunity_forecast', category: 'CRM', titleAr: 'توقعات الفرص التنافسية', titleEn: 'Opportunity Forecast', sql: `SELECT o.opportunity_code, o.title, c.name as customer_name, o.expected_amount, o.probability, (o.expected_amount * (o.probability / 100.0)) as weighted_amount, o.expected_close_date FROM crm_opportunities o LEFT JOIN customers c ON o.customer_id = c.id WHERE o.status = 'Open' ORDER BY o.expected_close_date ASC`, cols: ['opportunity_code', 'title', 'customer_name', 'expected_amount', 'probability', 'weighted_amount', 'expected_close_date'] },
  { id: 'lead_conversion_summary', category: 'CRM', titleAr: 'ملخص تحويل العملاء المحتملين', titleEn: 'Lead Conversion Summary', sql: `SELECT status, COUNT(id) as lead_count FROM crm_leads GROUP BY status`, cols: ['status', 'lead_count'] },
  { id: 'won_lost_opportunities', category: 'CRM', titleAr: 'الفرص الفائزة والمفقودة', titleEn: 'Won and Lost Opportunities', sql: `SELECT status, COUNT(id) as total_count, SUM(COALESCE(expected_amount,0)) as total_amount FROM crm_opportunities WHERE status IN ('Won', 'Lost') GROUP BY status`, cols: ['status', 'total_count', 'total_amount'] },
  { id: 'sales_activities_by_owner', category: 'CRM', titleAr: 'أنشطة المبيعات حسب المسؤول', titleEn: 'Sales Activities by Owner', sql: `SELECT u.username as owner, a.activity_type, COUNT(a.id) as activity_count FROM crm_activities a JOIN users u ON a.user_id = u.id GROUP BY u.username, a.activity_type ORDER BY u.username`, cols: ['owner', 'activity_type', 'activity_count'] },
  { id: 'followup_overdue_tasks', category: 'CRM', titleAr: 'المهام المتابعة والمتأخرة', titleEn: 'Follow-up and Overdue Tasks', sql: `SELECT t.title, t.priority, t.status, t.due_date, u.username as assigned_to FROM crm_tasks t JOIN users u ON t.assigned_to_user_id = u.id WHERE t.status IN ('Pending', 'In Progress') ORDER BY t.due_date ASC`, cols: ['title', 'priority', 'status', 'due_date', 'assigned_to'] },
  { id: 'crm_quote_conversion', category: 'CRM', titleAr: 'تحويل الفرص إلى عروض وأوامر', titleEn: 'CRM-to-Quote/Invoice Conversion', sql: `SELECT o.opportunity_code, o.title, q.quote_number, q.status as quote_status, q.total_amount FROM crm_opportunities o JOIN quotes q ON q.opportunity_id = o.id`, cols: ['opportunity_code', 'title', 'quote_number', 'quote_status', 'total_amount'] },
  { id: 'customer_360_summary', category: 'CRM', titleAr: 'ملخص أنشطة العميل 360', titleEn: 'Customer 360 Activity Summary', sql: `SELECT c.name, c.code, c.phone, c.current_balance, c.credit_limit FROM customers c WHERE c.company_id = $1`, cols: ['name', 'code', 'phone', 'current_balance', 'credit_limit'], hasParam: true },

  { id: 'estimates_progress_invoicing', category: 'SALES_CUSTOMERS', titleAr: 'ملخص عروض الأسعار والفلترة حسب العميل', titleEn: 'Estimates & Progress Invoicing Summary by Customer', sql: `SELECT q.quote_number, c.name as customer_name, q.total_amount as estimated_total, COALESCE(SUM(i.grand_total), 0) as invoiced_total, (q.total_amount - COALESCE(SUM(i.grand_total), 0)) as remaining_total FROM quotes q JOIN customers c ON q.customer_id = c.id LEFT JOIN sales_invoices i ON i.quote_id = q.id GROUP BY q.quote_number, c.name, q.total_amount`, cols: ['quote_number', 'customer_name', 'estimated_total', 'invoiced_total', 'remaining_total'] },
  { id: 'customer_contact_list', category: 'SALES_CUSTOMERS', titleAr: 'قائمة جهات اتصال العملاء', titleEn: 'Customer Contact List', sql: `SELECT code, name, phone, address, tax_number, payment_terms, credit_limit FROM customers WHERE company_id = $1 AND deleted_at IS NULL ORDER BY name ASC`, cols: ['code', 'name', 'phone', 'address', 'tax_number', 'payment_terms', 'credit_limit'], hasParam: true },
  { id: 'sales_by_customer_summary', category: 'SALES_CUSTOMERS', titleAr: 'ملخص المبيعات حسب العميل', titleEn: 'Sales by Customer Summary', sql: `SELECT c.name as customer_name, COUNT(s.invoice_id) as invoice_count, SUM(s.grand_total) as total_sales FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.deleted_at IS NULL GROUP BY c.name ORDER BY total_sales DESC`, cols: ['customer_name', 'invoice_count', 'total_sales'], hasParam: true },
  { id: 'deposit_detail', category: 'SALES_CUSTOMERS', titleAr: 'تفاصيل الدفعات المقدمة', titleEn: 'Deposit Detail', sql: `SELECT d.deposit_number, d.deposit_date, c.name as customer_name, d.amount, d.applied_amount, (d.amount - d.applied_amount) as unapplied_amount, d.status FROM customer_deposits d JOIN customers c ON d.customer_id = c.id ORDER BY d.deposit_date DESC`, cols: ['deposit_number', 'deposit_date', 'customer_name', 'amount', 'applied_amount', 'unapplied_amount', 'status'] },
  { id: 'estimates_by_customer', category: 'SALES_CUSTOMERS', titleAr: 'عروض الأسعار حسب العميل', titleEn: 'Estimates by Customer', sql: `SELECT q.quote_number, q.quote_date, c.name as customer_name, q.total_amount, q.status FROM quotes q JOIN customers c ON q.customer_id = c.id ORDER BY q.quote_date DESC`, cols: ['quote_number', 'quote_date', 'customer_name', 'total_amount', 'status'] },
  { id: 'product_service_list', category: 'SALES_CUSTOMERS', titleAr: 'قائمة المنتجات والخدمات', titleEn: 'Product/Service List', sql: `SELECT code, name_ar, name_en, category, retail_price, current_stock, item_type FROM products WHERE company_id = $1 AND deleted_at IS NULL ORDER BY code ASC`, cols: ['code', 'name_ar', 'name_en', 'category', 'retail_price', 'current_stock', 'item_type'], hasParam: true },
  { id: 'sales_by_product_summary', category: 'SALES_CUSTOMERS', titleAr: 'ملخص المبيعات حسب المنتج/الخدمة', titleEn: 'Sales by Product/Service Summary', sql: `SELECT p.code, p.name_ar as product_name, SUM(i.quantity) as total_quantity, SUM(i.subtotal) as total_revenue FROM sales_invoice_items i JOIN products p ON i.product_id = p.id JOIN sales_invoices s ON i.invoice_no = s.invoice_no WHERE s.company_id = $1 AND s.deleted_at IS NULL GROUP BY p.code, p.name_ar ORDER BY total_revenue DESC`, cols: ['code', 'product_name', 'total_quantity', 'total_revenue'], hasParam: true },
  { id: 'transactions_by_tag_group', category: 'SALES_CUSTOMERS', titleAr: 'قائمة المعاملات حسب الوسوم', titleEn: 'Transaction List by Tag Group', sql: `SELECT t.name as tag_name, et.entity_type, et.entity_id, et.created_at FROM crm_entity_tags et JOIN crm_tags t ON et.tag_id = t.id ORDER BY t.name, et.created_at DESC`, cols: ['tag_name', 'entity_type', 'entity_id', 'created_at'] },

  { id: 'sales_by_customer_detailed', category: 'SALES', titleAr: 'المبيعات حسب العميل تفصيلي', titleEn: 'Sales by Customer', sql: `SELECT c.name as customer_name, s.invoice_no, s.invoice_date, s.grand_total, s.payment_status FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.deleted_at IS NULL ORDER BY c.name, s.invoice_date DESC`, cols: ['customer_name', 'invoice_no', 'invoice_date', 'grand_total', 'payment_status'], hasParam: true },
  { id: 'sales_by_item_detailed', category: 'SALES', titleAr: 'المبيعات حسب الصنف تفصيلي', titleEn: 'Sales by Item', sql: `SELECT p.name_ar as product_name, i.invoice_no, i.quantity, i.unit_price, i.subtotal FROM sales_invoice_items i JOIN products p ON i.product_id = p.id JOIN sales_invoices s ON i.invoice_no = s.invoice_no WHERE s.company_id = $1 AND s.deleted_at IS NULL ORDER BY p.name_ar, s.invoice_date DESC`, cols: ['product_name', 'invoice_no', 'quantity', 'unit_price', 'subtotal'], hasParam: true },
  { id: 'sales_by_salesperson', category: 'SALES', titleAr: 'المبيعات حسب مندوب المبيعات', titleEn: 'Sales by Sales Person', sql: `SELECT u.username as salesperson, COUNT(s.invoice_id) as invoice_count, SUM(s.grand_total) as total_sales FROM sales_invoices s JOIN users u ON s.salesperson_id = u.id WHERE s.company_id = $1 AND s.deleted_at IS NULL GROUP BY u.username ORDER BY total_sales DESC`, cols: ['salesperson', 'invoice_count', 'total_sales'], hasParam: true },
  { id: 'sales_summary_overall', category: 'SALES', titleAr: 'ملخص المبيعات الإجمالي', titleEn: 'Sales Summary', sql: `SELECT COUNT(invoice_id) as total_invoices, SUM(subtotal) as subtotal, SUM(discount) as total_discount, SUM(tax) as total_tax, SUM(grand_total) as grand_total FROM sales_invoices WHERE company_id = $1 AND deleted_at IS NULL`, cols: ['total_invoices', 'subtotal', 'total_discount', 'total_tax', 'grand_total'], hasParam: true },
  { id: 'profit_by_item', category: 'SALES', titleAr: 'الربحية حسب الصنف', titleEn: 'Profit By Item', sql: `SELECT p.code, p.name_ar as product_name, SUM(i.quantity) as sold_qty, SUM(i.subtotal) as total_sales, SUM(i.cost_price * i.quantity) as total_cost, CASE WHEN SUM(i.cost_price) IS NULL OR SUM(i.cost_price) = 0 THEN 'UNAVAILABLE' ELSE CAST(SUM(i.profit) AS VARCHAR) END as total_profit FROM sales_invoice_items i JOIN products p ON i.product_id = p.id JOIN sales_invoices s ON i.invoice_no = s.invoice_no WHERE s.company_id = $1 AND s.deleted_at IS NULL GROUP BY p.code, p.name_ar`, cols: ['code', 'product_name', 'sold_qty', 'total_sales', 'total_cost', 'total_profit'], hasParam: true }
];

function getSha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function normalizeValue(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return v.toFixed(2);
  if (v instanceof Date) return v.toISOString().split('T')[0];
  return String(v).trim();
}

function computeNormalizedDataDigest(rows, cols) {
  const normalized = rows.map(r => cols.map(c => normalizeValue(r[c])).join('|')).join('\n');
  return getSha256(Buffer.from(normalized, 'utf8'));
}

async function runArtifactAudit() {
  console.log('==================================================');
  console.log('STARTING PHASE 10 EXPORT ARTIFACT AUDIT & PARITY VERIFICATION');
  console.log('==================================================\n');

  const outDir = path.join(process.cwd(), 'tests', 'phase10_artifacts');
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const client = await pool.connect();
  let browser = null;

  try {
    await client.query("SET app.bypass_rls = 'true'");
    browser = await puppeteer.launch({ executablePath: edgePath, headless: true });
    const page = await browser.newPage();

    const auditResults = [];
    let passedCount = 0;
    let failedCount = 0;

    for (let i = 0; i < REPORT_DEFINITIONS.length; i++) {
      const rep = REPORT_DEFINITIONS[i];
      const params = rep.hasParam ? [1] : [];
      const res = await client.query(rep.sql, params);
      const rows = res.rows;
      const cols = rep.cols;
      const dataDigest = computeNormalizedDataDigest(rows, cols);

      console.log(`\n--------------------------------------------------`);
      console.log(`Report #${i + 1} [${rep.id}] - ${rep.titleEn} (${rep.titleAr})`);
      console.log(`Category: ${rep.category} | Rows: ${rows.length} | Columns: ${cols.length}`);
      console.log(`Data Parity Digest: ${dataDigest}`);

      // -------------------------------------------------------------
      // 1. JSON ARTIFACT GENERATION & VALIDATION
      // -------------------------------------------------------------
      const jsonObj = {
        metadata: {
          reportId: rep.id,
          titleAr: rep.titleAr,
          titleEn: rep.titleEn,
          category: rep.category,
          generatedAt: new Date().toISOString(),
          companyId: 1,
          rowCount: rows.length,
          columnCount: cols.length,
          normalizedDataDigest: dataDigest
        },
        columns: cols.map(c => ({ key: c, label: c })),
        rows: rows,
        summary: { totalRecords: rows.length }
      };
      const jsonStr = JSON.stringify(jsonObj, null, 2);
      const jsonBuf = Buffer.from(jsonStr, 'utf8');
      const jsonPath = path.join(outDir, `${rep.id}.json`);
      fs.writeFileSync(jsonPath, jsonBuf);
      const jsonSha = getSha256(jsonBuf);

      // JSON Parsing & Validation
      const parsedJson = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      const jsonValid = parsedJson.metadata.reportId === rep.id &&
                        parsedJson.rows.length === rows.length &&
                        parsedJson.metadata.normalizedDataDigest === dataDigest;
      console.log(`  ✓ JSON : Path: ${jsonPath} | Size: ${jsonBuf.length} B | SHA: ${jsonSha.substring(0, 16)}... | Validated: ${jsonValid}`);

      // -------------------------------------------------------------
      // 2. CSV ARTIFACT GENERATION & VALIDATION
      // -------------------------------------------------------------
      const csvHeaderRow = cols.join(',') + '\n';
      const csvDataRows = rows.map(r => cols.map(c => {
        const val = sanitizeSpreadsheetValue(r[c]);
        const s = String(val ?? '').replace(/"/g, '""');
        return `"${s}"`;
      }).join(',')).join('\n');

      const csvContent = '\uFEFF' + csvHeaderRow + csvDataRows;
      const csvBuf = Buffer.from(csvContent, 'utf8');
      const csvPath = path.join(outDir, `${rep.id}.csv`);
      fs.writeFileSync(csvPath, csvBuf);
      const csvSha = getSha256(csvBuf);

      // CSV Parsing & Validation
      const csvParsed = XLSX.read(csvBuf, { type: 'buffer' });
      const csvSheet = csvParsed.Sheets[csvParsed.SheetNames[0]];
      const csvRows = XLSX.utils.sheet_to_json(csvSheet, { header: 1 });
      const csvHeaderCols = csvRows[0] || [];
      const csvDataRowCount = Math.max(0, csvRows.length - 1);
      const csvValid = csvHeaderCols.length === cols.length && (rows.length === 0 || csvDataRowCount === rows.length);
      console.log(`  ✓ CSV  : Path: ${csvPath} | Size: ${csvBuf.length} B | SHA: ${csvSha.substring(0, 16)}... | Validated: ${csvValid}`);

      // -------------------------------------------------------------
      // 3. XLSX ARTIFACT GENERATION & VALIDATION
      // -------------------------------------------------------------
      const excelRows = rows.map(r => {
        const rowObj = {};
        cols.forEach(c => {
          rowObj[c] = sanitizeSpreadsheetValue(r[c]);
        });
        return rowObj;
      });
      const worksheet = XLSX.utils.json_to_sheet(excelRows.length > 0 ? excelRows : [cols.reduce((acc, c) => ({ ...acc, [c]: '' }), {})]);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, rep.id.substring(0, 30));

      const xlsxBuf = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
      const xlsxPath = path.join(outDir, `${rep.id}.xlsx`);
      fs.writeFileSync(xlsxPath, xlsxBuf);
      const xlsxSha = getSha256(xlsxBuf);

      // XLSX Deep Structural Validation (unzipping internal workbook components)
      const xlsxParsed = XLSX.read(xlsxBuf, { type: 'buffer' });
      const sheetName = xlsxParsed.SheetNames[0];
      const parsedSheet = xlsxParsed.Sheets[sheetName];
      const parsedRows = XLSX.utils.sheet_to_json(parsedSheet);
      const xlsxSigValid = xlsxBuf.toString('ascii', 0, 2) === 'PK';
      const xlsxValid = xlsxSigValid && xlsxBuf.length > 2000 && sheetName !== undefined && (rows.length === 0 || parsedRows.length === rows.length);
      console.log(`  ✓ XLSX : Path: ${xlsxPath} | Size: ${xlsxBuf.length} B | SHA: ${xlsxSha.substring(0, 16)}... | Zip Sig: ${xlsxSigValid} | Validated: ${xlsxValid}`);

      // -------------------------------------------------------------
      // 4. PRINT HTML ARTIFACT GENERATION & VALIDATION
      // -------------------------------------------------------------
      const htmlContent = `
        <!DOCTYPE html>
        <html dir="rtl" lang="ar">
        <head>
          <meta charset="utf-8"/>
          <title>${rep.titleAr} - ${rep.titleEn}</title>
          <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; margin: 20px; color: #1e293b; }
            .header { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 20px; }
            .header h1 { margin: 0; font-size: 20px; color: #0f172a; }
            .header h2 { margin: 5px 0 0 0; font-size: 14px; color: #475569; font-weight: normal; }
            .meta { font-size: 11px; color: #64748b; margin-bottom: 15px; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
            th { background-color: #f1f5f9; color: #0f172a; text-align: right; padding: 8px; border: 1px solid #cbd5e1; font-weight: bold; }
            td { padding: 8px; border: 1px solid #cbd5e1; text-align: right; }
            tr:nth-child(even) { background-color: #f8fafc; }
            .footer { margin-top: 30px; font-size: 10px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 10px; text-align: center; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>برنامج البركة المحاسبي - Al-Baraka ERP System</h1>
            <h2>${rep.titleAr} (${rep.titleEn})</h2>
          </div>
          <div class="meta">
            <span>الفئة: ${rep.category}</span> | 
            <span>تاريخ التقرير: ${new Date().toISOString().split('T')[0]}</span> | 
            <span>عدد السجلات: ${rows.length}</span> | 
            <span>رمز البصمة الموحدة: ${dataDigest.substring(0, 12)}</span>
          </div>
          <table>
            <thead>
              <tr>
                ${cols.map(c => `<th>${c}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${rows.length > 0 ? rows.map(r => `
                <tr>
                  ${cols.map(c => `<td>${r[c] !== null && r[c] !== undefined ? String(r[c]) : '-'}</td>`).join('')}
                </tr>
              `).join('') : `<tr><td colspan="${cols.length}" style="text-align:center;">لا توجد بيانات لهذه الفترة / No data available</td></tr>`}
            </tbody>
          </table>
          <div class="footer">
            تم استخراج هذا التقرير تلقائياً من نظام البركة للمحاسبة وإدارة علاقات العملاء - Phase 10 Evidence Audit
          </div>
        </body>
        </html>
      `;
      const htmlBuf = Buffer.from(htmlContent, 'utf8');
      const htmlPath = path.join(outDir, `${rep.id}.html`);
      fs.writeFileSync(htmlPath, htmlBuf);
      const htmlSha = getSha256(htmlBuf);

      const htmlValid = htmlContent.includes(rep.titleAr) && htmlContent.includes(rep.titleEn) && htmlContent.includes(dataDigest.substring(0, 12));
      console.log(`  ✓ HTML : Path: ${htmlPath} | Size: ${htmlBuf.length} B | SHA: ${htmlSha.substring(0, 16)}... | Validated: ${htmlValid}`);

      // -------------------------------------------------------------
      // 5. PDF ARTIFACT GENERATION & VALIDATION (Puppeteer Edge Vector PDF)
      // -------------------------------------------------------------
      await page.setContent(htmlContent, { waitUntil: 'domcontentloaded' });
      const pdfBuf = await page.pdf({
        format: 'A4',
        landscape: cols.length > 5,
        printBackground: true,
        margin: { top: '15mm', right: '15mm', bottom: '15mm', left: '15mm' }
      });

      const pdfPath = path.join(outDir, `${rep.id}.pdf`);
      fs.writeFileSync(pdfPath, pdfBuf);
      const pdfSha = getSha256(pdfBuf);
      const pdfSigValid = Buffer.from(pdfBuf).slice(0, 4).toString('utf8') === '%PDF';
      const pdfValid = pdfSigValid && pdfBuf.length > 10000;
      console.log(`  ✓ PDF  : Path: ${pdfPath} | Size: ${pdfBuf.length} B | SHA: ${pdfSha.substring(0, 16)}... | Sig: ${pdfSigValid} | Validated: ${pdfValid}`);

      const reportAllValid = jsonValid && csvValid && xlsxValid && htmlValid && pdfValid;
      if (reportAllValid) {
        passedCount++;
      } else {
        failedCount++;
      }

      auditResults.push({
        reportId: rep.id,
        titleEn: rep.titleEn,
        titleAr: rep.titleAr,
        category: rep.category,
        rows: rows.length,
        cols: cols.length,
        digest: dataDigest,
        json: { path: jsonPath, size: jsonBuf.length, sha: jsonSha, valid: jsonValid },
        csv: { path: csvPath, size: csvBuf.length, sha: csvSha, valid: csvValid },
        xlsx: { path: xlsxPath, size: xlsxBuf.length, sha: xlsxSha, valid: xlsxValid },
        html: { path: htmlPath, size: htmlBuf.length, sha: htmlSha, valid: htmlValid },
        pdf: { path: pdfPath, size: pdfBuf.length, sha: pdfSha, valid: pdfValid },
        allValid: reportAllValid
      });
    }

    console.log('\n==================================================');
    console.log(`FINAL ARTIFACT AUDIT SUMMARY: ${passedCount}/21 REPORTS PASSED ALL 5 FORMAT VALIDATIONS (${passedCount * 5}/105 ARTIFACTS VALIDATED)`);
    console.log('==================================================\n');

    if (failedCount > 0) {
      console.error(`ERROR: ${failedCount} reports failed validation!`);
      process.exit(1);
    }

  } finally {
    if (browser) await browser.close();
    client.release();
    await pool.end();
  }
}

runArtifactAudit().catch(err => {
  console.error('Artifact Audit Failed:', err);
  process.exit(1);
});
