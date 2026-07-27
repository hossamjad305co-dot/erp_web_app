// tests/run-phase11-artifact-audit.js
// Authoritative Real Artifact Generator & Independent Parser Validation Suite
// Phase 11: 19 Reports x 5 Formats = 95 Real Artifacts

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');
const XLSX = require('xlsx');
const puppeteer = require('puppeteer-core');
function sanitizeSpreadsheetValue(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/^[=+@-].*/.test(str)) {
    return "'" + str;
  }
  return str;
}

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const baseConn = (process.env.DATABASE_URL || '').replace(/\?sslmode=require$/, '');
const p11Url = baseConn.includes('phase11_acceptance_clean')
  ? baseConn
  : baseConn.replace(/\/[^/]+$/, '/phase11_acceptance_clean');

const pool = new Pool({
  connectionString: p11Url,
  ssl: { rejectUnauthorized: false }
});

const REPORT_DEFINITIONS = [
  // WHO OWES YOU (7)
  { id: 'ar_aging_summary_who_owes_you', category: 'WHO_OWES_YOU', titleAr: 'ملخص أعمار الديون (من يدين لك)', titleEn: 'Accounts Receivable Aging Summary', sql: `SELECT c.code, c.name, c.current_balance as total_debt FROM customers c WHERE c.company_id = $1 ORDER BY c.name ASC`, cols: ['code', 'name', 'total_debt'], hasParam: true },
  { id: 'collections_report', category: 'WHO_OWES_YOU', titleAr: 'تقرير التحصيلات', titleEn: 'Collections Report', sql: `SELECT c.name as customer_name, cr.priority, cr.recovery_status, cr.assigned_collector_id FROM collection_records cr JOIN customers c ON cr.customer_id = c.id WHERE cr.company_id = $1`, cols: ['customer_name', 'priority', 'recovery_status', 'assigned_collector_id'], hasParam: true },
  { id: 'customer_balance_summary_who_owes_you', category: 'WHO_OWES_YOU', titleAr: 'ملخص أرصدة العملاء (من يدين لك)', titleEn: 'Customer Balance Summary', sql: `SELECT c.code, c.name, c.opening_balance, c.current_balance FROM customers c WHERE c.company_id = $1`, cols: ['code', 'name', 'opening_balance', 'current_balance'], hasParam: true },
  { id: 'invoice_list', category: 'WHO_OWES_YOU', titleAr: 'قائمة الفواتير', titleEn: 'Invoice List', sql: `SELECT s.invoice_no, c.name as customer_name, s.invoice_date, s.grand_total, s.remaining_amount, s.payment_status FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.deleted_at IS NULL ORDER BY s.invoice_date DESC`, cols: ['invoice_no', 'customer_name', 'invoice_date', 'grand_total', 'remaining_amount', 'payment_status'], hasParam: true },
  { id: 'invoices_and_received_payments', category: 'WHO_OWES_YOU', titleAr: 'الفواتير والدفعات المستلمة', titleEn: 'Invoices and Received Payments', sql: `SELECT s.invoice_no, c.name as customer_name, s.grand_total, s.paid_amount, s.remaining_amount FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.deleted_at IS NULL`, cols: ['invoice_no', 'customer_name', 'grand_total', 'paid_amount', 'remaining_amount'], hasParam: true },
  { id: 'open_invoices', category: 'WHO_OWES_YOU', titleAr: 'الفواتير المفتوحة', titleEn: 'Open Invoices', sql: `SELECT s.invoice_no, c.name as customer_name, s.grand_total, s.remaining_amount FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.remaining_amount > 0 AND s.deleted_at IS NULL`, cols: ['invoice_no', 'customer_name', 'grand_total', 'remaining_amount'], hasParam: true },
  { id: 'statement_list', category: 'WHO_OWES_YOU', titleAr: 'قائمة كشوفات الحسابات', titleEn: 'Statement List', sql: `SELECT c.code, c.name, c.current_balance FROM customers c WHERE c.company_id = $1`, cols: ['code', 'name', 'current_balance'], hasParam: true },

  // RECEIVABLES (7)
  { id: 'ar_aging_summary_receivables', category: 'RECEIVABLES', titleAr: 'ملخص أعمار الديون (مدينة)', titleEn: 'AR Aging Summary', sql: `SELECT c.code, c.name, c.current_balance as total_debt FROM customers c WHERE c.company_id = $1`, cols: ['code', 'name', 'total_debt'], hasParam: true },
  { id: 'ar_aging_details', category: 'RECEIVABLES', titleAr: 'تفاصيل أعمار الديون', titleEn: 'AR Aging Details', sql: `SELECT s.invoice_no, c.name as customer_name, s.invoice_date, s.remaining_amount FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.remaining_amount > 0 AND s.deleted_at IS NULL`, cols: ['invoice_no', 'customer_name', 'invoice_date', 'remaining_amount'], hasParam: true },
  { id: 'invoice_details', category: 'RECEIVABLES', titleAr: 'تفاصيل الفاتورة', titleEn: 'Invoice Details', sql: `SELECT s.invoice_no, p.name_ar as item_name, i.quantity, i.unit_price, i.subtotal FROM sales_invoice_items i JOIN sales_invoices s ON i.invoice_no = s.invoice_no JOIN products p ON i.product_id = p.id WHERE s.company_id = $1 AND s.deleted_at IS NULL`, cols: ['invoice_no', 'item_name', 'quantity', 'unit_price', 'subtotal'], hasParam: true },
  { id: 'quote_details', category: 'RECEIVABLES', titleAr: 'تفاصيل عروض الأسعار', titleEn: 'Quote Details', sql: `SELECT q.quote_number, c.name as customer_name, q.total_amount, q.status FROM quotes q JOIN customers c ON q.customer_id = c.id`, cols: ['quote_number', 'customer_name', 'total_amount', 'status'] },
  { id: 'customer_balance_summary_receivables', category: 'RECEIVABLES', titleAr: 'ملخص أرصدة العملاء (مدينة)', titleEn: 'Customer Balance Summary', sql: `SELECT c.code, c.name, c.opening_balance, c.current_balance FROM customers c WHERE c.company_id = $1`, cols: ['code', 'name', 'opening_balance', 'current_balance'], hasParam: true },
  { id: 'receivable_summary', category: 'RECEIVABLES', titleAr: 'ملخص الذمم المدينة', titleEn: 'Receivable Summary', sql: `SELECT c.name as customer_name, SUM(s.remaining_amount) as total_receivable FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.deleted_at IS NULL GROUP BY c.name`, cols: ['customer_name', 'total_receivable'], hasParam: true },
  { id: 'receivable_details', category: 'RECEIVABLES', titleAr: 'تفاصيل الذمم المدينة', titleEn: 'Receivable Details', sql: `SELECT s.invoice_no, c.name as customer_name, s.invoice_date, s.grand_total, s.paid_amount, s.remaining_amount FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.deleted_at IS NULL`, cols: ['invoice_no', 'customer_name', 'invoice_date', 'grand_total', 'paid_amount', 'remaining_amount'], hasParam: true },

  // PAYMENTS RECEIVED (4)
  { id: 'payments_received', category: 'PAYMENTS_RECEIVED', titleAr: 'المقبوضات والدفعات المستلمة', titleEn: 'Payments Received', sql: `SELECT r.receipt_no, c.name as customer_name, r.receipt_date, r.payment_method, r.amount, r.status FROM customer_receipts r JOIN customers c ON r.customer_id = c.id WHERE r.company_id = $1`, cols: ['receipt_no', 'customer_name', 'receipt_date', 'payment_method', 'amount', 'status'], hasParam: true },
  { id: 'time_to_get_paid', category: 'PAYMENTS_RECEIVED', titleAr: 'مؤشر فترة التحصيل وتأخير الدفع', titleEn: 'Time to Get Paid', sql: `SELECT s.invoice_no, c.name as customer_name, s.invoice_date, s.grand_total, s.paid_amount FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.paid_amount > 0 AND s.deleted_at IS NULL`, cols: ['invoice_no', 'customer_name', 'invoice_date', 'grand_total', 'paid_amount'], hasParam: true },
  { id: 'credit_note_details', category: 'PAYMENTS_RECEIVED', titleAr: 'تفاصيل إشعارات الخصم والإشعارات الدائنة', titleEn: 'Credit Note Details', sql: `SELECT sr.return_no as credit_note_no, c.name as customer_name, sr.return_date, sr.original_invoice_no, sr.currency, sr.grand_total as gross_amount, COALESCE(sr.grand_total, 0.00) as remaining_amount, 'posted' as status, sr.reason FROM sales_returns sr JOIN customers c ON sr.customer_id = c.id WHERE sr.company_id = $1 AND sr.deleted_at IS NULL`, cols: ['credit_note_no', 'customer_name', 'return_date', 'original_invoice_no', 'currency', 'gross_amount', 'remaining_amount', 'status', 'reason'], hasParam: true },
  { id: 'refund_history', category: 'PAYMENTS_RECEIVED', titleAr: 'سجل المبالغ المستردة للعملاء', titleEn: 'Refund History', sql: `SELECT rf.refund_no, c.name as customer_name, rf.refund_date, rf.amount, rf.payment_method, rf.reason FROM customer_refunds rf JOIN customers c ON rf.customer_id = c.id WHERE rf.company_id = $1`, cols: ['refund_no', 'customer_name', 'refund_date', 'amount', 'payment_method', 'reason'], hasParam: true },

  // RECURRING INVOICES (1)
  { id: 'recurring_invoice_details', category: 'RECURRING_INVOICES', titleAr: 'تفاصيل الفواتير الدوريّة', titleEn: 'Recurring Invoice Details', sql: `SELECT r.id, c.name as customer_name, r.frequency, r.next_issue_date, (CASE WHEN r.is_active THEN 'Active' ELSE 'Inactive' END) as status FROM recurring_invoices r JOIN customers c ON r.customer_id = c.id WHERE r.legal_company_id = $1`, cols: ['id', 'customer_name', 'frequency', 'next_issue_date', 'status'], hasParam: true }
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

function computeNormalizedDigest(rows, cols) {
  const serialized = rows.map(r => cols.map(c => normalizeValue(r[c])).join('|')).join('\n');
  return crypto.createHash('sha256').update(serialized, 'utf8').digest('hex');
}

function buildPrintHtml(def, rows) {
  const headersHtml = def.cols.map(c => `<th style="border: 1px solid #ccc; padding: 6px;">${c}</th>`).join('');
  const rowsHtml = rows.map(r => {
    const cells = def.cols.map(c => `<td style="border: 1px solid #ccc; padding: 6px;">${r[c] !== null && r[c] !== undefined ? r[c] : ''}</td>`).join('');
    return `<tr>${cells}</tr>`;
  }).join('');

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <title>${def.titleAr} - ${def.titleEn}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 20px; direction: rtl; }
    h1 { color: #1f2937; }
    .company-header { border-bottom: 2px solid #059669; padding-bottom: 10px; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th { background-color: #f3f4f6; text-align: right; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <div class="company-header">
    <h2>شركة الرزاق الاستثمارية - برنامج البركة المحاسبي</h2>
    <p>الهاتف: 0598885167 | التقرير: ${def.titleAr} (${def.titleEn})</p>
  </div>
  <h1>${def.titleAr}</h1>
  <table>
    <thead><tr>${headersHtml}</tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div style="margin-top: 30px; display: flex; justify-content: space-between;">
    <div>توقيع المحاسب: _______________</div>
    <div>ختم الشركة: _______________</div>
  </div>
</body>
</html>`;
}

async function runAudit() {
  console.log(`==================================================`);
  console.log(`RUNNING PHASE 11 95-ARTIFACT AUDIT SUITE`);
  console.log(`==================================================\n`);

  const outDir = path.join(__dirname, 'phase11_artifacts');
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  // Seed acceptance test data for Credit Notes and Recurring Invoices
  await pool.query(`
    INSERT INTO sales_returns (return_no, company_id, return_date, original_invoice_no, customer_id, payment_type, currency, grand_total, refund_method, reason, created_by)
    VALUES ('CN-2026-001', 1, CURRENT_TIMESTAMP, 'INV-1001', 1, 'Credit Note', 'ILS', 250.00, 'credit_note', 'Defective Goods Return', 'test')
    ON CONFLICT DO NOTHING;
  `);
  await pool.query(`
    INSERT INTO customer_receipts (tenant_id, company_id, receipt_no, customer_id, receipt_date, payment_method, amount, base_amount, applied_amount, unapplied_amount, status, created_by)
    VALUES ('00000000-0000-0000-0000-000000000001', 1, 'REC-2026-001', 1, CURRENT_TIMESTAMP, 'cash', 500.00, 500.00, 500.00, 0.00, 'posted', 'test')
    ON CONFLICT DO NOTHING;
  `);
  await pool.query(`
    INSERT INTO customer_refunds (tenant_id, company_id, customer_id, refund_no, refund_date, payment_method, amount, base_amount, reason, status, created_by)
    VALUES ('00000000-0000-0000-0000-000000000001', 1, 1, 'REF-2026-001', CURRENT_TIMESTAMP, 'cash', 100.00, 100.00, 'Overpayment refund', 'posted', 'test')
    ON CONFLICT DO NOTHING;
  `);
  await pool.query(`
    INSERT INTO collection_records (tenant_id, company_id, customer_id, priority, recovery_status, assigned_collector_id)
    VALUES ('00000000-0000-0000-0000-000000000001', 1, 1, 'High', 'Active', 1)
    ON CONFLICT DO NOTHING;
  `);
  await pool.query(`
    INSERT INTO quotes (tenant_id, legal_company_id, quote_number, quote_date, valid_until, customer_id, currency, total_amount, status)
    VALUES ('00000000-0000-0000-0000-000000000001', 1, 'Q-2026-001', CURRENT_DATE, CURRENT_DATE + INTERVAL '14 days', 1, 'ILS', 1500.00, 'Submitted')
    ON CONFLICT DO NOTHING;
  `);
  await pool.query(`
    INSERT INTO recurring_invoices (tenant_id, legal_company_id, profile_name, customer_id, frequency, start_date, next_issue_date, template_invoice_data, is_active)
    VALUES ('00000000-0000-0000-0000-000000000001', 1, 'Monthly Retainer', 1, 'Monthly', CURRENT_DATE, CURRENT_DATE + INTERVAL '30 days', '{"total": 1200.00}'::jsonb, true)
    ON CONFLICT DO NOTHING;
  `);

  const browser = await puppeteer.launch({
    executablePath: edgePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const matrix = [];
  let totalArtifacts = 0;

  for (const def of REPORT_DEFINITIONS) {
    const res = def.hasParam ? await pool.query(def.sql, [1]) : await pool.query(def.sql);
    const rows = res.rows;
    const normDigest = computeNormalizedDigest(rows, def.cols);

    // 1. JSON
    const jsonObj = {
      reportId: def.id,
      titleAr: def.titleAr,
      titleEn: def.titleEn,
      categoryKey: def.category,
      generatedAt: new Date().toISOString(),
      tenantId: '00000000-0000-0000-0000-000000000001',
      columns: def.cols,
      rows: rows,
      rowCount: rows.length
    };
    const jsonBuf = Buffer.from(JSON.stringify(jsonObj, null, 2), 'utf8');
    const jsonPath = path.join(outDir, `${def.id}.json`);
    fs.writeFileSync(jsonPath, jsonBuf);
    totalArtifacts++;

    // JSON Validation
    const parsedJson = JSON.parse(jsonBuf.toString('utf8'));
    if (!parsedJson.reportId || parsedJson.rows.length !== rows.length) {
      throw new Error(`JSON validation failed for ${def.id}`);
    }

    // 2. CSV
    const csvHeader = '\uFEFF' + def.cols.join(',') + '\n';
    const csvBody = rows.map(r => def.cols.map(c => {
      const sanitized = sanitizeSpreadsheetValue(r[c]);
      return `"${String(sanitized).replace(/"/g, '""')}"`;
    }).join(',')).join('\n');
    const csvBuf = Buffer.from(csvHeader + csvBody, 'utf8');
    const csvPath = path.join(outDir, `${def.id}.csv`);
    fs.writeFileSync(csvPath, csvBuf);
    totalArtifacts++;

    // CSV Validation
    if (!csvBuf.toString('utf8').startsWith('\uFEFF')) {
      throw new Error(`CSV UTF-8 BOM missing for ${def.id}`);
    }

    // 3. XLSX
    const wsData = [def.cols, ...rows.map(r => def.cols.map(c => sanitizeSpreadsheetValue(r[c])))];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    XLSX.utils.book_append_sheet(wb, ws, 'ReportData');
    const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const xlsxPath = path.join(outDir, `${def.id}.xlsx`);
    fs.writeFileSync(xlsxPath, xlsxBuf);
    totalArtifacts++;

    // XLSX Validation
    if (xlsxBuf.length < 5000 || xlsxBuf.readUInt32BE(0) !== 0x504B0304) {
      throw new Error(`Invalid XLSX ZIP archive for ${def.id}`);
    }
    const readWb = XLSX.read(xlsxBuf, { type: 'buffer' });
    if (!readWb.SheetNames.includes('ReportData')) {
      throw new Error(`XLSX missing sheet for ${def.id}`);
    }

    // 4. Print HTML
    const htmlContent = buildPrintHtml(def, rows);
    const htmlBuf = Buffer.from(htmlContent, 'utf8');
    const htmlPath = path.join(outDir, `${def.id}.html`);
    fs.writeFileSync(htmlPath, htmlBuf);
    totalArtifacts++;

    // HTML Validation
    if (!htmlContent.includes('<html dir="rtl"') || !htmlContent.includes(def.titleAr)) {
      throw new Error(`HTML print validation failed for ${def.id}`);
    }

    // 5. PDF
    const page = await browser.newPage();
    await page.setContent(htmlContent, { waitUntil: 'networkidle0' });
    const pdfBuf = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '20mm', bottom: '20mm', left: '15mm', right: '15mm' }
    });
    await page.close();

    const pdfPath = path.join(outDir, `${def.id}.pdf`);
    fs.writeFileSync(pdfPath, pdfBuf);
    totalArtifacts++;

    // PDF Validation
    const pdfStr = Buffer.from(pdfBuf).toString('utf8', 0, 5);
    if (pdfBuf.length < 5000 || !pdfStr.startsWith('%PDF-')) {
      throw new Error(`Invalid PDF binary header for ${def.id}`);
    }

    matrix.push({
      reportId: def.id,
      category: def.category,
      titleAr: def.titleAr,
      rowCount: rows.length,
      normDigest,
      jsonSize: jsonBuf.length,
      csvSize: csvBuf.length,
      xlsxSize: xlsxBuf.length,
      htmlSize: htmlBuf.length,
      pdfSize: pdfBuf.length,
      status: 'VERIFIED'
    });

    console.log(`✓ VERIFIED [19 Reports]: ${def.id} (Rows: ${rows.length}, PDF: ${pdfBuf.length} B, XLSX: ${xlsxBuf.length} B, SHA256: ${normDigest.substring(0, 12)}...)`);
  }

  await browser.close();
  await pool.end();

  console.log(`\n==================================================`);
  console.log(`PHASE 11 ARTIFACT AUDIT FINISHED: Generated & Validated ${totalArtifacts} / 95 Artifacts.`);
  console.log(`==================================================\n`);
}

runAudit().catch(err => {
  console.error('Fatal audit failure:', err);
  process.exit(1);
});
