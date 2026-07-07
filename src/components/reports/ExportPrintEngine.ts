import * as XLSX from 'xlsx';
import { BIFormatter } from '@/services/reports/localization';

export class BIExportPrintEngine {
  static exportToExcel(
    title: string,
    headers: any[],
    rows: any[],
    locale: string,
    displayMode?: 'summary' | 'normal' | 'detailed',
    details?: Record<string, any>,
    detailsHeaders?: any[]
  ) {
    if (rows.length === 0) return;

    const isAr = locale === 'ar';
    let printedHeaders = headers;
    if (displayMode === 'summary') {
      const detailsKeys = [
        'entry_date', 'op_date', 'invoice_date', 'date', 'movement_date', 'transaction_date', 'expense_date',
        'journal_id', 'invoice_no', 'ref_no', 'ref_type', 'return_no', 'voucher_no',
        'created_by', 'authorized_operator', 'notes', 'description'
      ];
      printedHeaders = headers.filter(h => !detailsKeys.includes(h.key));
    }

    const excelData: any[] = [];
    rows.forEach(row => {
      // Add parent transaction header row
      const parentItem: Record<string, any> = {};
      printedHeaders.forEach(h => {
        parentItem[locale === 'ar' ? h.labelAr : h.labelEn] = row[h.key];
      });
      
      if (displayMode === 'detailed') {
        parentItem[isAr ? 'نوع السجل' : 'Record Type'] = isAr ? 'مستند رئيسي' : 'Primary Document';
      }
      excelData.push(parentItem);

      // If detailed mode, append grouped sub-hierarchies under this parent row
      if (displayMode === 'detailed' && details) {
        const parentKey = row.invoice_no || row.journal_id || row.ref_no || row.account_code || row.return_no || row.voucher_no;
        const detailsForKey = details[String(parentKey)];
        
        if (detailsForKey) {
          // 1. Warnings / Exceptions
          if (detailsForKey.warnings && detailsForKey.warnings.length > 0) {
            detailsForKey.warnings.forEach((warn: string) => {
              const warnItem: Record<string, any> = {};
              printedHeaders.forEach((h, idx) => {
                warnItem[locale === 'ar' ? h.labelAr : h.labelEn] = idx === 0 ? `  ⚠️ ${warn}` : '';
              });
              warnItem[isAr ? 'نوع السجل' : 'Record Type'] = isAr ? 'تنبيه تدقيق' : 'Audit Exception';
              excelData.push(warnItem);
            });
          }

          // 2. Document Chain
          if (detailsForKey.documentChain && detailsForKey.documentChain.length > 0) {
            const chainStr = detailsForKey.documentChain
              .map((c: any) => `${isAr ? c.labelAr : c.labelEn} (${c.refNo})`)
              .join(isAr ? ' -> ' : ' -> ');
            const chainItem: Record<string, any> = {};
            printedHeaders.forEach((h, idx) => {
              chainItem[locale === 'ar' ? h.labelAr : h.labelEn] = idx === 0 ? `  🔗 ${chainStr}` : '';
            });
            chainItem[isAr ? 'نوع السجل' : 'Record Type'] = isAr ? 'دورة الحياة' : 'Doc Lifecycle';
            excelData.push(chainItem);
          }

          // 3. Sections (Items, Vouchers, Journal, Inventory) - HIDING empty ones!
          if (detailsForKey.sections && detailsForKey.sections.length > 0) {
            detailsForKey.sections.forEach((section: any) => {
              // Hide empty sections entirely
              if (!section.rows || section.rows.length === 0) return;

              // Section Header row
              const sectionTitleRow: Record<string, any> = {};
              printedHeaders.forEach((h, idx) => {
                sectionTitleRow[locale === 'ar' ? h.labelAr : h.labelEn] = idx === 0 ? `  -- [ ${locale === 'ar' ? section.titleAr : section.titleEn} ] --` : '';
              });
              sectionTitleRow[isAr ? 'نوع السجل' : 'Record Type'] = isAr ? 'رأس القسم' : 'Section Title';
              excelData.push(sectionTitleRow);

              // Section Column Names
              const colNamesRow: Record<string, any> = {};
              section.headers.forEach((dh: any) => {
                colNamesRow[locale === 'ar' ? dh.labelAr : dh.labelEn] = locale === 'ar' ? dh.labelAr : dh.labelEn;
              });
              colNamesRow[isAr ? 'نوع السجل' : 'Record Type'] = isAr ? 'أعمدة القسم' : 'Section Columns';
              excelData.push(colNamesRow);

              // Section Data Rows
              section.rows.forEach((det: any) => {
                const detailItem: Record<string, any> = {};
                section.headers.forEach((dh: any) => {
                  let val = det[dh.key];
                  if (val === undefined || val === null) val = '-';
                  // Indent the value for hierarchical visual structure
                  detailItem[locale === 'ar' ? dh.labelAr : dh.labelEn] = `    ${String(val)}`;
                });
                detailItem[isAr ? 'نوع السجل' : 'Record Type'] = isAr ? 'سجل تفصيلي' : 'Section Row';
                excelData.push(detailItem);
              });
            });
          }

          // 4. Financial Impact
          if (detailsForKey.financialImpact) {
            const fi = detailsForKey.financialImpact;
            const fiStr = isAr 
              ? `الرصيد الجاري: ${fi.balanceAfter} شيكل | تكلفة COGS: ${fi.cogs || 0} شيكل | الإيراد: ${fi.revenue || 0} شيكل`
              : `Balance After: ${fi.balanceAfter} ILS | COGS Cost: ${fi.cogs || 0} ILS | Revenue: ${fi.revenue || 0} ILS`;
            
            const fiItem: Record<string, any> = {};
            printedHeaders.forEach((h, idx) => {
              fiItem[locale === 'ar' ? h.labelAr : h.labelEn] = idx === 0 ? `  📊 ${fiStr}` : '';
            });
            fiItem[isAr ? 'نوع السجل' : 'Record Type'] = isAr ? 'الأثر المالي' : 'Financial Impact';
            excelData.push(fiItem);
          }

          // 5. Audit Info
          if (detailsForKey.audit) {
            const au = detailsForKey.audit;
            const auditStr = isAr
              ? `مُنشأ بواسطة: ${au.createdBy} | ترحيل واعتماد: ${au.postedBy} | الوحدة: ${au.sourceModule}`
              : `Created By: ${au.createdBy} | Approved By: ${au.postedBy} | Module: ${au.sourceModule}`;

            const auItem: Record<string, any> = {};
            printedHeaders.forEach((h, idx) => {
              auItem[locale === 'ar' ? h.labelAr : h.labelEn] = idx === 0 ? `  🛡️ ${auditStr}` : '';
            });
            auItem[isAr ? 'نوع السجل' : 'Record Type'] = isAr ? 'سجل تدقيق' : 'Audit Trail';
            excelData.push(auItem);
          }

          // Empty separator row in Excel for visual clarity between transaction blocks
          excelData.push({});
        }
      }
    });

    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Report');
    
    const filename = `${title.toLowerCase().replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(workbook, filename);
  }

  static printReport(
    title: string,
    headers: any[],
    rows: any[],
    summary: any,
    locale: string,
    settings: Record<string, string>,
    displayMode?: 'summary' | 'normal' | 'detailed',
    details?: Record<string, any>,
    detailsHeaders?: any[],
    showStamp?: boolean,
    showSignature?: boolean,
    username?: string,
    dateRange?: string,
    orientationOverride?: 'auto' | 'portrait' | 'landscape'
  ) {
    const isAr = locale === 'ar';
    const titleLower = title.toLowerCase();
    
    // Auto-detect report type/id from the title or headers
    let reportId = '';
    if (titleLower.includes('customer statement') || titleLower.includes('كشف حساب العميل') || titleLower.includes('حساب عميل') || titleLower.includes('كشف حساب عميل')) {
      reportId = 'customer_statement';
    } else if (titleLower.includes('supplier statement') || titleLower.includes('كشف حساب المورد') || titleLower.includes('حساب مورد') || titleLower.includes('كشف حساب مورد')) {
      reportId = 'supplier_statement';
    } else if (titleLower.includes('general ledger') || titleLower.includes('دفتر الأستاذ') || headers.some(h => h.key === 'running_balance')) {
      reportId = 'general_ledger';
    } else if (titleLower.includes('cashbox') || titleLower.includes('حركة الصندوق') || headers.some(h => h.key === 'amount_ils')) {
      reportId = 'cashbox';
    } else if (titleLower.includes('stock card') || titleLower.includes('حركة صنف') || headers.some(h => h.key === 'qty_in')) {
      reportId = 'stock_card';
    } else if (titleLower.includes('trial balance') || titleLower.includes('ميزان المراجعة') || headers.some(h => h.key === 'account_type')) {
      reportId = 'trial_balance';
    }

    const iframe = document.createElement('iframe');
    iframe.style.position = 'absolute';
    iframe.style.width = '0px';
    iframe.style.height = '0px';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);
    
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();

      let printedHeaders = headers;
      if (displayMode === 'summary') {
        const detailsKeys = [
          'entry_date', 'op_date', 'invoice_date', 'date', 'movement_date', 'transaction_date', 'expense_date',
          'journal_id', 'invoice_no', 'ref_no', 'ref_type', 'return_no', 'voucher_no',
          'created_by', 'authorized_operator', 'notes', 'description'
        ];
        printedHeaders = headers.filter(h => !detailsKeys.includes(h.key));
      }

      // Determine Orientation (Detailed mode print is always landscape for readability)
      let finalOrientation: 'portrait' | 'landscape' = 'portrait';
      if (orientationOverride === 'portrait') {
        finalOrientation = 'portrait';
      } else if (orientationOverride === 'landscape') {
        finalOrientation = 'landscape';
      } else {
        if (printedHeaders.length > 6 || displayMode === 'detailed') {
          finalOrientation = 'landscape';
        }
      }

      // ------------------------------------------
      // Build Content HTML based on displayMode
      // ------------------------------------------
      let printContentHtml = '';

      if (displayMode === 'detailed') {
        // DETAILED MODE: Continuous stream of full monochrome Accounting Blocks
        printContentHtml = rows.map((row, idx) => {
          const parentKey = row.invoice_no || row.journal_id || row.ref_no || row.account_code || row.return_no || row.voucher_no;
          const detailsForKey = details ? details[String(parentKey)] : null;
          
          if (!detailsForKey) {
            return `<div style="border: 1px solid #000; padding: 10px; margin-bottom: 15px;">Loading transaction details...</div>`;
          }

          const warnings = detailsForKey.warnings || [];
          const chain = detailsForKey.documentChain || [];
          const impact = detailsForKey.financialImpact;
          const audit = detailsForKey.audit;

          // Determine document header info
          const isSales = detailsForKey.sections.some((s: any) => s.titleEn.includes('Invoice Details') || s.titleAr.includes('بيانات الفاتورة')) && row.customer_name;
          const isPurchase = detailsForKey.sections.some((s: any) => s.titleEn.includes('Purchase Details') || s.titleAr.includes('بيانات الفاتورة')) && row.supplier_name;
          const isJournal = detailsForKey.sections.some((s: any) => s.titleEn.includes('Journal Entry') || s.titleAr.includes('تفاصيل القيد المحاسبي'));
          const isCashbox = detailsForKey.sections.some((s: any) => s.titleEn.includes('Voucher Details') || s.titleAr.includes('تفاصيل حركة النقدية'));

          let docTypeTitle = isAr ? 'سند مالي تفصيلي' : 'Detailed Financial Document';
          if (isSales) docTypeTitle = isAr ? 'فاتورة مبيعات آجل' : 'Sales Invoice';
          else if (isPurchase) docTypeTitle = isAr ? 'فاتورة مشتريات' : 'Purchase Invoice';
          else if (isJournal) docTypeTitle = isAr ? 'قيد محاسبي تفصيلي' : 'Journal Entry';
          else if (isCashbox) docTypeTitle = isAr ? (row.transaction_type === 'Receipt' ? 'سند قبض مالي' : 'سند صرف مالي') : (row.transaction_type === 'Receipt' ? 'Receipt Voucher' : 'Payment Voucher');

          const extractHeader = () => {
            const mainSec = detailsForKey.sections[0];
            if (!mainSec || !mainSec.rows || mainSec.rows.length === 0) return {};
            return mainSec.rows[0];
          };
          const headerData = extractHeader();

          const itemRows = detailsForKey.sections.find((s: any) => s.titleEn.includes('Item') || s.titleAr.includes('أصناف'))?.rows || [];
          const paymentRows = detailsForKey.sections.find((s: any) => s.titleEn.includes('Receipt') || s.titleEn.includes('Payment') || s.titleAr.includes('الدفعات') || s.titleAr.includes('المسددة'))?.rows || [];
          const journalRows = detailsForKey.sections.find((s: any) => s.titleEn.includes('Journal') || s.titleAr.includes('القيود') || s.titleAr.includes('المحاسبي'))?.rows || [];
          const inventoryRows = detailsForKey.sections.find((s: any) => s.titleEn.includes('Inventory') || s.titleAr.includes('المخازن'))?.rows || [];

          // Compute balance movement
          let balBefore = 0;
          let balMovement = 0;
          let balAfter = 0;

          if (row.balance !== undefined) {
            balAfter = Number(row.balance || 0);
            const deb = Number(row.debit || 0);
            const cred = Number(row.credit || 0);
            balMovement = deb - cred;
            balBefore = balAfter - balMovement;
          }

          // Warnings HTML
          let warningsHtml = '';
          if (warnings.length > 0) {
            warningsHtml = `
              <div style="border: 1px dashed #000; padding: 8px; margin-bottom: 12px; background-color: #f9fafb; font-size: 8.5px;">
                <strong>${isAr ? '⚠️ استثناءات الرقابة وتنبيهات التدقيق:' : '⚠️ Audit Exceptions:'}</strong>
                <ul style="margin: 3px 0 0 0; padding-left: 15px; list-style-type: square;">
                  ${warnings.map((w: string) => `<li>${w}</li>`).join('')}
                </ul>
              </div>
            `;
          }

          // Document Chain HTML
          let chainHtml = '';
          if (chain.length > 0) {
            const chainSteps = chain.map((node: any) => {
              const label = isAr ? node.labelAr : node.labelEn;
              return node.exists ? `[ ${label} (${node.refNo}) ]` : `<span style="text-decoration: line-through; color: #777;">${label}</span>`;
            }).join(' -> ');
            chainHtml = `
              <div style="margin-bottom: 10px; font-size: 8.5px; border-bottom: 1px dashed #000; padding-bottom: 4px;">
                <strong>${isAr ? 'تتبع مسار دورة حياة المستند:' : 'Traceability Chain:'}</strong> ${chainSteps}
              </div>
            `;
          }

          // Items Table HTML - HIDING if empty!
          let itemsTableHtml = '';
          if (itemRows.length > 0) {
            itemsTableHtml = `
              <div style="margin-bottom: 12px;">
                <h4 style="font-size: 9px; font-weight: bold; margin: 4px 0;">${isAr ? 'تفاصيل الأصناف والكميات' : 'Item details'}</h4>
                <table class="detail-table">
                  <thead>
                    <tr>
                      <th>${isAr ? 'كود الصنف' : 'Code'}</th>
                      <th>${isAr ? 'اسم الصنف' : 'Item Name'}</th>
                      <th>${isAr ? 'الكمية' : 'Qty'}</th>
                      <th>${isAr ? 'سعر الوحدة' : 'Price'}</th>
                      <th>${isAr ? 'الخصم' : 'Discount'}</th>
                      <th>${isAr ? 'الإجمالي' : 'Total'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${itemRows.map((it: any) => `
                      <tr>
                        <td>${it.item_code}</td>
                        <td>${it.item_name}</td>
                        <td style="text-align: center;">${it.quantity}</td>
                        <td style="text-align: right;">${Number(it.unit_price || 0).toFixed(2)}</td>
                        <td style="text-align: right;">${Number(it.discount || 0).toFixed(2)}</td>
                        <td style="text-align: right; font-weight: bold;">${Number(it.line_total || (it.quantity * it.unit_price)).toFixed(2)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
                <div style="display: flex; justify-content: flex-end; margin-top: 4px;">
                  <div style="width: 200px; border: 1px solid #000; padding: 6px; font-size: 8.5px;">
                    <div style="display: flex; justify-content: space-between;"><span>${isAr ? 'المجموع الأساسي:' : 'Subtotal:'}</span><span>${Number(headerData.subtotal || row.subtotal || 0).toFixed(2)}</span></div>
                    <div style="display: flex; justify-content: space-between;"><span>${isAr ? 'الضريبة VAT:' : 'VAT:'}</span><span>${Number(headerData.tax || row.tax || 0).toFixed(2)}</span></div>
                    <div style="display: flex; justify-content: space-between; font-weight: bold; border-top: 1px solid #000; border-bottom: 3px double #000; margin-top: 2px; padding: 2px 0;">
                      <span>${isAr ? 'صافي الإجمالي:' : 'Net Total:'}</span>
                      <span>${Number(headerData.grand_total || row.grand_total || 0).toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>
            `;
          }

          // Payments Vouchers HTML - HIDING if empty!
          let paymentsHtml = '';
          if (paymentRows.length > 0) {
            paymentsHtml = `
              <div style="margin-bottom: 12px;">
                <h4 style="font-size: 9px; font-weight: bold; margin: 4px 0;">${isAr ? 'السندات والدفعات المباشرة المرتبطة' : 'Linked Receipts & Vouchers'}</h4>
                <table class="detail-table">
                  <thead>
                    <tr>
                      <th>${isAr ? 'رقم السند' : 'Voucher No'}</th>
                      <th>${isAr ? 'تاريخ السند' : 'Voucher Date'}</th>
                      <th>${isAr ? 'البيان' : 'Notes'}</th>
                      <th>${isAr ? 'المبلغ' : 'Amount'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${paymentRows.map((p: any) => `
                      <tr>
                        <td>${p.ref_no || p.invoice_no}</td>
                        <td>${p.transaction_date || '-'}</td>
                        <td>${p.notes || '-'}</td>
                        <td style="text-align: right; font-weight: bold;">${Number(p.amount || 0).toFixed(2)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            `;
          }

          // Journal Entry Impact HTML - HIDING if empty!
          let journalHtml = '';
          if (journalRows.length > 0) {
            journalHtml = `
              <div style="margin-bottom: 12px;">
                <h4 style="font-size: 9px; font-weight: bold; margin: 4px 0;">${isAr ? 'أثر قيد اليومية المزدوج' : 'Double Entry Journal Entry'}</h4>
                <table class="detail-table">
                  <thead>
                    <tr>
                      <th>${isAr ? 'رمز الحساب' : 'Account Code'}</th>
                      <th>${isAr ? 'اسم الحساب' : 'Account Name'}</th>
                      <th>${isAr ? 'البيان' : 'Description'}</th>
                      <th>${isAr ? 'مدين' : 'Debit'}</th>
                      <th>${isAr ? 'دائن' : 'Credit'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${journalRows.map((j: any) => `
                      <tr>
                        <td>${j.account_code}</td>
                        <td>${j.account_name}</td>
                        <td>${j.notes || '-'}</td>
                        <td style="text-align: right;">${j.debit > 0 ? Number(j.debit).toFixed(2) : '-'}</td>
                        <td style="text-align: right;">${j.credit > 0 ? Number(j.credit).toFixed(2) : '-'}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            `;
          }

          // Inventory Impact HTML - HIDING if empty!
          let inventoryHtml = '';
          if (inventoryRows.length > 0) {
            inventoryHtml = `
              <div style="margin-bottom: 12px;">
                <h4 style="font-size: 9px; font-weight: bold; margin: 4px 0;">${isAr ? 'حركة المخازن وتكلفة المبيعات' : 'Inventory Movements & COGS'}</h4>
                <table class="detail-table">
                  <thead>
                    <tr>
                      <th>${isAr ? 'رمز الصنف' : 'Item Code'}</th>
                      <th>${isAr ? 'نوع الحركة' : 'Type'}</th>
                      <th>${isAr ? 'صادر' : 'Qty Out'}</th>
                      <th>${isAr ? 'وارد' : 'Qty In'}</th>
                      <th>${isAr ? 'سعر التكلفة' : 'Cost Price'}</th>
                      <th>${isAr ? 'تكلفة المبيعات' : 'COGS'}</th>
                      <th>${isAr ? 'المتبقي' : 'Remaining Stock'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${inventoryRows.map((inv: any) => `
                      <tr>
                        <td>${inv.item_code}</td>
                        <td>${inv.movement_type}</td>
                        <td style="text-align: center;">${inv.qty_out || '-'}</td>
                        <td style="text-align: center;">${inv.qty_in || '-'}</td>
                        <td style="text-align: right;">${Number(inv.cost_price).toFixed(2)}</td>
                        <td style="text-align: right;">${inv.qty_out > 0 ? Number(inv.qty_out * inv.cost_price).toFixed(2) : '-'}</td>
                        <td style="text-align: center; font-weight: bold;">${inv.remaining_stock}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            `;
          }

          // Render any additional sections dynamically
          let additionalSectionsHtml = '';
          if (detailsForKey.sections && detailsForKey.sections.length > 0) {
            const customRenderedTitles = ['Item', 'Payment', 'Receipt', 'Journal', 'Inventory', 'المخازن', 'القيود', 'المحاسبي', 'الأصناف', 'الدفعات', 'المسددة'];
            const additionalSections = detailsForKey.sections.slice(1).filter((section: any) => {
              if (!section.rows || section.rows.length === 0) return false;
              const titleEn = section.titleEn || '';
              const titleAr = section.titleAr || '';
              const isCustom = customRenderedTitles.some(t => titleEn.includes(t) || titleAr.includes(t));
              return !isCustom;
            });

            additionalSectionsHtml = additionalSections.map((section: any) => {
              const headersHtml = section.headers.map((dh: any) => `<th>${isAr ? dh.labelAr : dh.labelEn}</th>`).join('');
              const rowsHtml = section.rows.map((detRow: any) => {
                const cellsHtml = section.headers.map((dh: any) => {
                  let val = detRow[dh.key];
                  if (val === undefined || val === null) val = '-';
                  if (dh.type === 'currency') return `<td>ILS ${Number(val).toFixed(2)}</td>`;
                  if (dh.type === 'number') return `<td>${Number(val).toFixed(2)}</td>`;
                  return `<td>${val}</td>`;
                }).join('');
                return `<tr>${cellsHtml}</tr>`;
              }).join('');

              return `
                <div style="margin-bottom: 12px; page-break-inside: avoid;">
                  <h4 style="font-size: 9px; font-weight: bold; margin: 4px 0; border-bottom: 1px solid #000; padding-bottom: 2px;">
                    ${isAr ? section.titleAr : section.titleEn}
                  </h4>
                  <table class="detail-table">
                    <thead>
                      <tr>${headersHtml}</tr>
                    </thead>
                    <tbody>
                      ${rowsHtml}
                    </tbody>
                  </table>
                </div>
              `;
            }).join('');
          }

          // Financial Impact HTML
          let impactHtml = '';
          if (impact) {
            impactHtml = `
              <div style="margin-bottom: 12px; padding: 8px; border: 1px solid #000; font-size: 8px; line-height: 1.5;">
                <strong>${isAr ? 'الأثر المالي والتحليل:' : 'Financial Impact & Margins:'}</strong>
                <div style="display: flex; flex-wrap: wrap; gap: 15px; margin-top: 4px;">
                  <div>${isAr ? 'رصيد الحساب الجاري المتبقي:' : 'Sub-ledger Owed Balance:'} <strong>${Number(impact.balanceAfter || 0).toFixed(2)}</strong></div>
                  <div>${isAr ? 'الإيراد المعترف به:' : 'Revenue recognized:'} <strong>${Number(impact.revenue || 0).toFixed(2)}</strong></div>
                  <div>${isAr ? 'تكلفة المبيعات COGS:' : 'COGS direct cost:'} <strong>${Number(impact.cogs || 0).toFixed(2)}</strong></div>
                  <div>${isAr ? 'صافي هامش الربح:' : 'Net margin profit:'} <strong>${Number((impact.revenue || 0) - (impact.cogs || 0)).toFixed(2)}</strong></div>
                </div>
              </div>
            `;
          }

          // Audit HTML
          let auditHtml = '';
          if (audit) {
            auditHtml = `
              <div style="margin-top: 10px; border-top: 1px dashed #000; padding-top: 6px; font-size: 7.5px; display: flex; justify-content: space-between;">
                <div>
                  <strong>${isAr ? 'مُنشأ بواسطة:' : 'Created By:'}</strong> ${audit.createdBy} | 
                  <strong>${isAr ? 'تاريخ الإنشاء:' : 'Date:'}</strong> ${BIFormatter.formatDate(audit.createdAt, locale)} | 
                  <strong>${isAr ? 'الحالة والترحيل:' : 'Posting Status:'}</strong> ${audit.status}
                </div>
                <div>
                  <strong>${isAr ? 'الوحدة الفرعية:' : 'Source Module:'}</strong> ${audit.sourceModule}
                </div>
              </div>
            `;
          }

          // Running Balance Banner
          let runningBalanceHtml = '';
          if (row.balance !== undefined || row.running_balance !== undefined) {
            runningBalanceHtml = `
              <div style="margin-top: 12px; border: 2px solid #000; padding: 6px 12px; font-weight: bold; font-size: 8.5px; display: flex; justify-content: space-between; background-color: #f9fafb;">
                <span>${isAr ? 'الرصيد الافتتاحي قبل الحركة:' : 'Balance Before Transaction:'} ${Number(balBefore).toFixed(2)}</span>
                <span>${isAr ? 'قيمة الحركة الجارية:' : 'Current Movement:'} ${balMovement > 0 ? '+' : ''}${Number(balMovement).toFixed(2)}</span>
                <span style="border-bottom: 3px double #000;">${isAr ? 'الرصيد الجاري اللاحق:' : 'Running Balance After:'} ${Number(balAfter).toFixed(2)}</span>
              </div>
            `;
          }

          return `
            <div style="border: 2px solid #000; padding: 15px; margin-bottom: 25px; page-break-inside: avoid; box-sizing: border-box;">
              <!-- Sub-header Title -->
              <div style="display: flex; justify-content: space-between; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 12px;">
                <h3 style="font-size: 11px; font-weight: bold; margin: 0;">${docTypeTitle} - <span style="font-family: monospace;">${parentKey}</span></h3>
                <span style="font-size: 9px; font-weight: bold;">${isAr ? 'التاريخ:' : 'Date:'} ${BIFormatter.formatDate(headerData.invoice_date || headerData.entry_date || headerData.transaction_date || row.op_date, locale)}</span>
              </div>
              
              <!-- General Info Block -->
              <table style="width: 100%; border: none !important; font-size: 8.5px; margin-bottom: 10px; line-height: 1.4;">
                <tr style="border: none !important;">
                  <td style="border: none !important; width: 33%; padding: 2px 0;"><strong>${isAr ? 'العميل / المورد:' : 'Partner:'}</strong> ${row.customer_name || row.supplier_name || headerData.customer_name || headerData.supplier_name || '-'}</td>
                  <td style="border: none !important; width: 33%; padding: 2px 0;"><strong>${isAr ? 'الموظف المسؤول:' : 'Operator:'}</strong> ${headerData.created_by || row.created_by || '-'}</td>
                  <td style="border: none !important; width: 33%; padding: 2px 0;"><strong>${isAr ? 'العملة والتبادل:' : 'Currency:'}</strong> ${headerData.currency || row.currency || 'ILS'} (${headerData.exchange_rate || row.exchange_rate || 1.0})</td>
                </tr>
              </table>

              ${warningsHtml}
              ${chainHtml}
              ${itemsTableHtml}
              ${paymentsHtml}
              ${journalHtml}
              ${inventoryHtml}
              ${additionalSectionsHtml}
              ${impactHtml}
              ${auditHtml}
              ${runningBalanceHtml}

              <!-- Document Signatures block -->
              <div style="margin-top: 15px; display: flex; justify-content: space-around; font-size: 7.5px; page-break-inside: avoid;">
                <div style="width: 140px; border-top: 1px dashed #000; text-align: center; padding-top: 3px; margin-top: 20px;">
                  ${isAr ? 'توقيع المحاسب المالي' : 'Accountant Signature'}
                </div>
                <div style="width: 140px; border-top: 1px dashed #000; text-align: center; padding-top: 3px; margin-top: 20px;">
                  ${isAr ? 'توقيع المدقق المالي' : 'Auditor Signature'}
                </div>
                <div style="width: 140px; border-top: 1px dashed #000; text-align: center; padding-top: 3px; margin-top: 20px;">
                  ${isAr ? 'اعتماد الإدارة والمدير المالي' : 'CFO Authorization Stamp'}
                </div>
              </div>
            </div>
          `;
        }).join('');
      } else if (displayMode === 'summary') {
        // SUMMARY MODE: Executive Dashboard Blocks
        const isCustomer = reportId === 'customer_statement';
        const isSupplier = reportId === 'supplier_statement';
        const isGL = reportId === 'general_ledger';
        const isTB = reportId === 'trial_balance';

        if (isCustomer || isSupplier) {
          let openingBalance = 0;
          let totalSales = 0;
          let totalReturns = 0;
          let totalReceipts = 0;
          let closingBalance = 0;

          rows.forEach(row => {
            const type = String(row.op_type || '').toLowerCase();
            if (type.includes('sale') || type.includes('purchase') || type.includes('بيع') || type.includes('شراء')) {
              totalSales += Number(row.debit || row.credit || 0);
            } else if (type.includes('return') || type.includes('مردود')) {
              totalReturns += Number(row.credit || row.debit || 0);
            } else if (type.includes('receipt') || type.includes('payment') || type.includes('قبض') || type.includes('صرف')) {
              totalReceipts += Number(row.credit || row.debit || 0);
            } else {
              if (Number(row.debit) > 0) totalSales += Number(row.debit);
              if (Number(row.credit) > 0) totalReceipts += Number(row.credit);
            }
          });

          if (rows.length > 0) {
            openingBalance = Number(rows[0].balance || 0) - Number(rows[0].debit || 0) + Number(rows[0].credit || 0);
            closingBalance = Number(rows[rows.length - 1].balance || 0);
          }

          printContentHtml = `
            <div style="border: 2px solid #000; padding: 20px; font-family: sans-serif; page-break-inside: avoid;">
              <h3 style="font-size: 13px; text-decoration: underline; margin-bottom: 15px; text-align: center;">
                ${isAr ? 'الملخص المالي التنفيذي للحساب' : 'Financial Executive Statement Summary'}
              </h3>
              <table style="width: 100%; border-collapse: collapse; font-size: 10px; line-height: 2.0; margin-bottom: 20px;">
                <tr>
                  <td style="border: 1px solid #000; padding: 8px;"><strong>${isAr ? 'الرصيد الافتتاحي السابق:' : 'Opening Balance:'}</strong></td>
                  <td style="border: 1px solid #000; padding: 8px; text-align: right; font-family: monospace;">${openingBalance.toFixed(2)}</td>
                </tr>
                <tr>
                  <td style="border: 1px solid #000; padding: 8px;"><strong>${isAr ? 'إجمالي المبيعات / المشتريات الآجلة:' : 'Total Operations:'}</strong></td>
                  <td style="border: 1px solid #000; padding: 8px; text-align: right; font-family: monospace; color: green;">+${totalSales.toFixed(2)}</td>
                </tr>
                <tr>
                  <td style="border: 1px solid #000; padding: 8px;"><strong>${isAr ? 'إجمالي المردودات والتسويات:' : 'Total Returns:'}</strong></td>
                  <td style="border: 1px solid #000; padding: 8px; text-align: right; font-family: monospace; color: orange;">-${totalReturns.toFixed(2)}</td>
                </tr>
                <tr>
                  <td style="border: 1px solid #000; padding: 8px;"><strong>${isAr ? 'إجمالي المقبوضات / المدفوعات المالي:' : 'Total Receipts/Payments:'}</strong></td>
                  <td style="border: 1px solid #000; padding: 8px; text-align: right; font-family: monospace; color: blue;">-${totalReceipts.toFixed(2)}</td>
                </tr>
                <tr style="font-size: 12px; font-weight: bold; background-color: #f1f5f9;">
                  <td style="border: 1px solid #000; padding: 10px;"><strong>${isAr ? 'الرصيد النهائي الجاري:' : 'Closing Balance:'}</strong></td>
                  <td style="border: 1px solid #000; padding: 10px; text-align: right; font-family: monospace; border-bottom: 3px double #000;">${closingBalance.toFixed(2)}</td>
                </tr>
              </table>
            </div>
          `;
        } else if (isGL) {
          let openingBalance = 0;
          let totalDebit = 0;
          let totalCredit = 0;
          let closingBalance = 0;

          rows.forEach(r => {
            totalDebit += Number(r.debit || 0);
            totalCredit += Number(r.credit || 0);
          });

          if (rows.length > 0) {
            openingBalance = Number(rows[0].running_balance || 0) - Number(rows[0].debit || 0) + Number(rows[0].credit || 0);
            closingBalance = Number(rows[rows.length - 1].running_balance || 0);
          }

          printContentHtml = `
            <div style="border: 2px solid #000; padding: 20px; page-break-inside: avoid;">
              <h3 style="font-size: 13px; text-decoration: underline; margin-bottom: 15px; text-align: center;">
                ${isAr ? 'الملخص العام لدفتر الأستاذ' : 'General Ledger Executive Summary'}
              </h3>
              <table style="width: 100%; border-collapse: collapse; font-size: 10px; line-height: 2.0;">
                <tr><td style="border: 1px solid #000; padding: 8px;"><strong>${isAr ? 'الرصيد الافتتاحي:' : 'Opening Balance:'}</strong></td><td style="border: 1px solid #000; padding: 8px; text-align: right; font-family: monospace;">${openingBalance.toFixed(2)}</td></tr>
                <tr><td style="border: 1px solid #000; padding: 8px;"><strong>${isAr ? 'مجموع أرصدة مدين:' : 'Total Debit:'}</strong></td><td style="border: 1px solid #000; padding: 8px; text-align: right; font-family: monospace;">+${totalDebit.toFixed(2)}</td></tr>
                <tr><td style="border: 1px solid #000; padding: 8px;"><strong>${isAr ? 'مجموع أرصدة دائن:' : 'Total Credit:'}</strong></td><td style="border: 1px solid #000; padding: 8px; text-align: right; font-family: monospace;">-${totalCredit.toFixed(2)}</td></tr>
                <tr style="font-size: 12px; font-weight: bold; background-color: #f1f5f9;"><td style="border: 1px solid #000; padding: 10px;"><strong>${isAr ? 'الرصيد النهائي الجاري:' : 'Ending Balance:'}</strong></td><td style="border: 1px solid #000; padding: 10px; text-align: right; font-family: monospace; border-bottom: 3px double #000;">${closingBalance.toFixed(2)}</td></tr>
              </table>
            </div>
          `;
        } else {
          // Trial Balance or other summary
          let totalDebit = 0;
          let totalCredit = 0;
          rows.forEach(r => {
            totalDebit += Number(r.debit || 0);
            totalCredit += Number(r.credit || 0);
          });

          printContentHtml = `
            <div style="border: 2px solid #000; padding: 20px; page-break-inside: avoid;">
              <h3 style="font-size: 13px; text-decoration: underline; margin-bottom: 15px; text-align: center;">
                ${isAr ? 'ملخص ميزان المراجعة بالأرصدة' : 'Trial Balance Executive Summary'}
              </h3>
              <table style="width: 100%; border-collapse: collapse; font-size: 10px; line-height: 2.0;">
                <tr><td style="border: 1px solid #000; padding: 8px;"><strong>${isAr ? 'إجمالي أرصدة مدين:' : 'Total Debits:'}</strong></td><td style="border: 1px solid #000; padding: 8px; text-align: right; font-family: monospace;">${totalDebit.toFixed(2)}</td></tr>
                <tr><td style="border: 1px solid #000; padding: 8px;"><strong>${isAr ? 'إجمالي أرصدة دائن:' : 'Total Credits:'}</strong></td><td style="border: 1px solid #000; padding: 8px; text-align: right; font-family: monospace;">${totalCredit.toFixed(2)}</td></tr>
                <tr style="font-size: 12px; font-weight: bold;"><td style="border: 1px solid #000; padding: 10px;"><strong>${isAr ? 'تطابق ميزان المراجعة:' : 'Reconciliation Status:'}</strong></td><td style="border: 1px solid #000; padding: 10px; text-align: right; font-family: monospace; border-bottom: 3px double #000;">${Math.abs(totalDebit - totalCredit) < 0.05 ? (isAr ? '✓ متوازن ومطابق' : '✓ Reconciled') : (isAr ? '⚠️ غير متطابق' : '⚠️ Unreconciled')}</td></tr>
              </table>
            </div>
          `;
        }
      } else {
        // NORMAL MODE: Date | Document No | Description | Reference | Debit | Credit | Running Balance (Exactly 7 columns)
        const isLedger = ['customer_statement', 'supplier_statement', 'general_ledger', 'cashbox', 'stock_card'].includes(reportId || '');

        let tableHeaders = '';
        let tableRows = '';

        const normalHeaders = [
          { labelAr: 'التاريخ', labelEn: 'Date' },
          { labelAr: 'رقم المستند', labelEn: 'Document No' },
          { labelAr: 'البيان والتفاصيل', labelEn: 'Description' },
          { labelAr: 'رقم المرجع', labelEn: 'Reference' },
          { labelAr: 'مدين (+)', labelEn: 'Debit' },
          { labelAr: 'دائن (-)', labelEn: 'Credit' },
          { labelAr: 'الرصيد الجاري', labelEn: 'Running Balance' }
        ];

        tableHeaders = normalHeaders.map(h => `<th>${isAr ? h.labelAr : h.labelEn}</th>`).join('');
        tableRows = rows.map(r => {
          let date = '-';
          let docNo = '-';
          let desc = '-';
          let ref = '-';
          let debit = 0;
          let credit = 0;
          let balance = 0;

          if (reportId === 'customer_statement' || reportId === 'supplier_statement') {
            date = r.op_date || '-';
            docNo = r.ref_no || '-';
            desc = r.notes || r.op_type || '-';
            ref = r.ref_no || '-';
            debit = r.debit || 0;
            credit = r.credit || 0;
            balance = r.balance !== undefined ? r.balance : 0;
          } else if (reportId === 'general_ledger') {
            date = r.entry_date || '-';
            docNo = r.journal_id || '-';
            desc = r.notes || '-';
            ref = r.ref_no || '-';
            debit = r.debit || 0;
            credit = r.credit || 0;
            balance = r.running_balance !== undefined ? r.running_balance : 0;
          } else if (reportId === 'cashbox') {
            date = r.transaction_date || '-';
            docNo = r.ref_no || '-';
            desc = r.notes || '-';
            ref = r.invoice_no || '-';
            debit = r.transaction_type === 'Receipt' ? r.amount_ils : 0;
            credit = r.transaction_type === 'Payment' ? r.amount_ils : 0;
            balance = r.balance !== undefined ? r.balance : 0;
          } else if (reportId === 'stock_card') {
            date = r.movement_date || '-';
            docNo = r.ref_no || '-';
            desc = r.notes || r.movement_type || '-';
            ref = r.ref_no || '-';
            debit = r.qty_in || 0;
            credit = r.qty_out || 0;
            balance = r.balance !== undefined ? r.balance : 0;
          } else {
            date = r.invoice_date || r.entry_date || r.op_date || r.movement_date || '-';
            docNo = r.invoice_no || r.journal_id || r.ref_no || '-';
            desc = r.item_name || r.notes || r.notes_ar || '-';
            ref = r.barcode || r.item_code || '-';
            debit = r.debit || r.grand_total || r.amount_ils || 0;
            credit = r.credit || 0;
            balance = r.balance || r.remaining_amount || 0;
          }

          return `
            <tr>
              <td>${date}</td>
              <td>${docNo}</td>
              <td>${desc}</td>
              <td>${ref}</td>
              <td style="text-align: left; font-variant-numeric: tabular-nums;">${debit > 0 ? Number(debit).toFixed(2) : '-'}</td>
              <td style="text-align: left; font-variant-numeric: tabular-nums;">${credit > 0 ? Number(credit).toFixed(2) : '-'}</td>
              <td style="text-align: left; font-variant-numeric: tabular-nums; font-weight: bold;">${Number(balance).toFixed(2)}</td>
            </tr>
          `;
        }).join('');

        let totalsRowHtml = '';
        if (summary && Object.keys(summary).length > 0) {
          const totalCells = normalHeaders.map((h, idx) => {
            if (idx === 0) {
              return `<td style="font-weight: bold; background-color: #f8fafc; border-top: 2px solid #000; border-bottom: 3px double #000;">${isAr ? 'المجموع الإجمالي' : 'Grand Total'}</td>`;
            }
            if (idx === 2 || idx === 3) return `<td style="background-color: #f8fafc; border-top: 2px solid #000; border-bottom: 3px double #000;">-</td>`;
            
            // Map debit/credit/balance totals
            const mapKeys: Record<number, string> = { 4: 'totalDebit', 5: 'totalCredit', 6: 'endingBalance' };
            const key = mapKeys[idx] || '';
            const val = summary[key] || summary['totalILS'] || summary['balance'];
            
            if (val !== undefined && val !== null && typeof val === 'number') {
              return `<td style="font-weight: bold; background-color: #f8fafc; border-top: 2px solid #000; border-bottom: 3px double #000; text-align: left; font-variant-numeric: tabular-nums;">${val.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>`;
            }
            return `<td style="background-color: #f8fafc; border-top: 2px solid #000; border-bottom: 3px double #000;">-</td>`;
          }).join('');
          totalsRowHtml = `<tfoot><tr>${totalCells}</tr></tfoot>`;
        }

        printContentHtml = `
          <table class="report-table">
            <thead>
              <tr>${tableHeaders}</tr>
            </thead>
            <tbody>
              ${tableRows}
            </tbody>
            ${totalsRowHtml}
          </table>
        `;
      }

      // Build dynamic company header info
      const companyName = isAr ? (settings['Company Name Arabic'] || settings['Store Name'] || '-') : (settings['Company Name English'] || settings['Store Name'] || '-');
      const companyTax = settings['Company Tax Number'] || '-';
      const companyCR = settings['Company CR Number'] || '';
      const companyPhone = settings['Company Phone'] || '-';
      const companyMobile = settings['Company Mobile'] || '-';
      const companyAddress = isAr ? (settings['Company Address Arabic'] || '-') : (settings['Company Address English'] || '-');
      const companyEmail = settings['Company Email'] || '-';
      const logoUrl = settings['Company Logo'] || '';

      const now = new Date();
      const printDate = now.toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US');
      const printTime = now.toLocaleTimeString(locale === 'ar' ? 'ar-EG' : 'en-US');

      const dynamicFields: { label: string; value: string }[] = [];
      Object.entries(settings).forEach(([key, val]) => {
        if (key.startsWith('Custom_Field_') && val) {
          const fieldLabel = key.replace('Custom_Field_', '');
          dynamicFields.push({ label: fieldLabel, value: val });
        }
      });
      const dynamicFieldsHtml = dynamicFields.map(f => `
        <div><strong>${f.label}:</strong> ${f.value}</div>
      `).join('');

      doc.write(`
        <html dir="${isAr ? 'rtl' : 'ltr'}">
          <head>
            <title>${title}</title>
            <style>
              /* CRITICAL: Disables browser default page headers, footers, Vercel URLs, and titles completely */
              @media print {
                @page {
                  size: A4 ${finalOrientation};
                  margin: 0 !important; /* Forces 0 margins, removing URL and browser header/footers */
                }
                body {
                  padding: 1.5cm 1.2cm !important; /* Re-applies internal padding to prevent text clipping */
                  background: #ffffff !important;
                  color: #000000 !important;
                  -webkit-print-color-adjust: exact;
                  print-color-adjust: exact;
                }
                .no-print { display: none !important; }
              }
              body {
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                margin: 0;
                padding: 1.5cm 1.2cm;
                color: #000;
                background: #fff;
                font-size: 9.5px;
                direction: ${isAr ? 'rtl' : 'ltr'};
              }
              .header-box {
                border: 2px solid #000;
                padding: 12px;
                margin-bottom: 20px;
                box-sizing: border-box;
                width: 100%;
              }
              .header-table {
                width: 100%;
                border-collapse: collapse;
              }
              .header-table td {
                border: none !important;
                padding: 2px !important;
              }
              .report-table {
                width: 100%;
                border-collapse: collapse;
                margin-top: 10px;
                margin-bottom: 20px;
              }
              .report-table th {
                background-color: #f3f4f6 !important;
                color: #000 !important;
                font-weight: bold;
                font-size: 9.5px;
                border: 1px solid #000;
                padding: 6px 8px;
                text-align: center;
              }
              .report-table td {
                font-size: 9px;
                border: 1px solid #000;
                padding: 5px 8px;
              }
              .detail-table {
                width: 100%;
                border-collapse: collapse;
                margin: 4px 0;
              }
              .detail-table th {
                background-color: #f3f4f6 !important;
                color: #000 !important;
                font-weight: bold;
                font-size: 8px;
                border: 1px solid #000;
                padding: 4px 6px;
                text-align: center;
              }
              .detail-table td {
                font-size: 8px;
                border: 1px solid #000;
                padding: 4px 6px;
                background-color: #ffffff;
                color: #000;
              }
              thead { display: table-header-group; }
              tfoot { display: table-footer-group; }
              tr { page-break-inside: avoid; }
              .metadata-footer {
                position: fixed;
                bottom: 0.8cm;
                left: 1.2cm;
                right: 1.2cm;
                border-top: 1px solid #000;
                padding-top: 4px;
                display: flex;
                justify-content: space-between;
                font-size: 8px;
                color: #000;
                background: #fff;
              }
              .page-number::after {
                counter-increment: page;
                content: counter(page);
              }
            </style>
          </head>
          <body>
            <!-- Centered ERP Header Box -->
            <div class="header-box">
              <table class="header-table">
                <tr>
                  <!-- Company info -->
                  <td style="width: 35%; text-align: ${isAr ? 'right' : 'left'}; vertical-align: top; font-size: 9px; line-height: 1.4;">
                    <div style="font-size: 14px; font-weight: bold; color: #000; margin-bottom: 4px;">${companyName}</div>
                    <div><strong>${isAr ? 'الرقم الضريبي' : 'Tax ID'}:</strong> ${companyTax}</div>
                    ${companyCR ? `<div><strong>${isAr ? 'السجل التجاري' : 'CR No'}:</strong> ${companyCR}</div>` : ''}
                    <div><strong>${isAr ? 'الهاتف' : 'Phone'}:</strong> ${companyPhone}</div>
                    <div><strong>${isAr ? 'الجوال' : 'Mobile'}:</strong> ${companyMobile}</div>
                    <div><strong>${isAr ? 'العنوان' : 'Address'}:</strong> ${companyAddress}</div>
                    <div><strong>${isAr ? 'البريد الإلكتروني' : 'Email'}:</strong> ${companyEmail}</div>
                    ${dynamicFieldsHtml}
                  </td>
                  
                  <!-- Center Title -->
                  <td style="width: 30%; text-align: center; vertical-align: middle;">
                    ${logoUrl ? `<img src="${logoUrl}" style="max-height: 50px; max-width: 130px; object-fit: contain; margin-bottom: 6px;" />` : ''}
                    <div style="font-size: 16px; font-weight: 800; text-decoration: underline; color: #000; margin-bottom: 4px;">${title}</div>
                    ${dateRange ? `<div style="font-size: 10px; color: #000; font-weight: bold; margin-top: 2px;">${dateRange}</div>` : ''}
                  </td>
                  
                  <!-- System Details -->
                  <td style="width: 35%; text-align: ${isAr ? 'left' : 'right'}; vertical-align: top; font-size: 9px; line-height: 1.4;">
                    <div style="font-weight: bold; color: #000; margin-bottom: 4px;">${isAr ? 'نظام المحاسبة ERP' : 'ERP Accounting System'}</div>
                    <div><strong>${isAr ? 'إصدار النظام' : 'System Version'}:</strong> v2.4.0</div>
                    <div><strong>${isAr ? 'الترخيص' : 'System License'}:</strong> ${isAr ? 'مرخص للاستخدام الرسمي' : 'Licensed for Official Use'}</div>
                    <div style="margin-top: 8px; border-top: 1px dashed #000; padding-top: 4px; font-size: 8.5px;">
                      <div><strong>${isAr ? 'المستخدم:' : 'User:'}</strong> ${username || 'Guest'}</div>
                      <div><strong>${isAr ? 'الاتجاه:' : 'Orientation:'}</strong> ${finalOrientation === 'landscape' ? (isAr ? 'عرضي' : 'Landscape') : (isAr ? 'طولي' : 'Portrait')}</div>
                    </div>
                  </td>
                </tr>
              </table>
            </div>

            <!-- Print Content -->
            ${printContentHtml}

            <!-- Signatures at the end of simple list table reports -->
            ${(displayMode !== 'detailed' && (showStamp || showSignature)) ? `
              <div style="display: flex; justify-content: space-around; margin-top: 30px; page-break-inside: avoid;">
                ${showStamp ? `
                  <div style="border: 1px dashed #000; width: 180px; height: 80px; display: flex; flex-direction: column; justify-content: space-between; align-items: center; padding: 6px;">
                    <span style="font-size: 9px; font-weight: bold;">${isAr ? 'الختم الرسمي' : 'Official Stamp'}</span>
                    ${settings['Company Stamp'] ? `<img src="${settings['Company Stamp']}" style="max-height: 50px; max-width: 140px; object-fit: contain;" />` : ''}
                    <span></span>
                  </div>
                ` : ''}
                ${showSignature ? `
                  <div style="border: 1px dashed #000; width: 180px; height: 80px; display: flex; flex-direction: column; justify-content: space-between; align-items: center; padding: 6px;">
                    <span style="font-size: 9px; font-weight: bold;">${isAr ? 'التوقيع المعتمد' : 'Authorized Signature'}</span>
                    <div style="border-bottom: 1px solid #000; width: 80%; margin: 15px 0 5px 0;"></div>
                    <span style="font-size: 8px;">${isAr ? 'توقيع المدير المالي' : 'Finance Manager Signature'}</span>
                  </div>
                ` : ''}
              </div>
            ` : ''}

            <!-- Metadata Fixed Footer -->
            <div class="metadata-footer">
              <div><strong>${isAr ? 'المستخرج:' : 'Printed By:'}</strong> ${username || 'Guest'}</div>
              <div><strong>${isAr ? 'تاريخ الطباعة:' : 'Print Date:'}</strong> ${printDate} - ${printTime}</div>
              <div><strong>${isAr ? 'ترخيص النظام:' : 'System License:'}</strong> ${isAr ? 'مرخص للاستخدام الرسمي - شركة البطة للتجارة والمقاولات' : 'Licensed for Official Use'}</div>
              <div>${isAr ? 'صفحة ' : 'Page '} <span class="page-number"></span></div>
            </div>

            <script>
              window.onload = function() {
                window.print();
                setTimeout(function() {
                  window.frameElement.remove();
                }, 150);
              };
            </script>
          </body>
        </html>
      `);
      doc.close();
    }
  }
}
