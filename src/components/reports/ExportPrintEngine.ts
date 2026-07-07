import * as XLSX from 'xlsx';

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
      // Add parent row
      const parentItem: Record<string, any> = {};
      printedHeaders.forEach(h => {
        parentItem[locale === 'ar' ? h.labelAr : h.labelEn] = row[h.key];
      });
      excelData.push(parentItem);

      // If detailed mode, find details
      if (displayMode === 'detailed' && details) {
        const parentKey = row.invoice_no || row.journal_id || row.ref_no || row.account_code || row.return_no || row.voucher_no;
        const detailsForKey = details[String(parentKey)];
        
        if (detailsForKey) {
          if (Array.isArray(detailsForKey)) {
            if (detailsForKey.length > 0 && detailsHeaders) {
              // Add a sub-header row
              const subHeader: Record<string, any> = {};
              printedHeaders.forEach((h, idx) => {
                if (idx === 0) {
                  subHeader[locale === 'ar' ? h.labelAr : h.labelEn] = locale === 'ar' ? '  -- تفاصيل البند --' : '  -- Details --';
                } else {
                  subHeader[locale === 'ar' ? h.labelAr : h.labelEn] = '';
                }
              });
              excelData.push(subHeader);
              
              detailsForKey.forEach((det: any) => {
                const detailItem: Record<string, any> = {};
                detailsHeaders.forEach((dh: any) => {
                  detailItem[locale === 'ar' ? `    ${dh.labelAr}` : `    ${dh.labelEn}`] = det[dh.key];
                });
                excelData.push(detailItem);
              });
              excelData.push({});
            }
          } else if ((detailsForKey as any).sections && (detailsForKey as any).sections.length > 0) {
            (detailsForKey as any).sections.forEach((section: any) => {
              // Add section title
              const sectionTitleRow: Record<string, any> = {};
              printedHeaders.forEach((h, idx) => {
                if (idx === 0) {
                  sectionTitleRow[locale === 'ar' ? h.labelAr : h.labelEn] = `  -- ${locale === 'ar' ? section.titleAr : section.titleEn} --`;
                } else {
                  sectionTitleRow[locale === 'ar' ? h.labelAr : h.labelEn] = '';
                }
              });
              excelData.push(sectionTitleRow);

              if (section.rows.length === 0) {
                const emptyRow: Record<string, any> = {};
                printedHeaders.forEach((h, idx) => {
                  if (idx === 0) {
                    emptyRow[locale === 'ar' ? h.labelAr : h.labelEn] = locale === 'ar' ? '    (لا توجد تفاصيل إضافية)' : '    (No additional details)';
                  } else {
                    emptyRow[locale === 'ar' ? h.labelAr : h.labelEn] = '';
                  }
                });
                excelData.push(emptyRow);
              } else {
                // Add section columns headers
                const columnsHeaderRow: Record<string, any> = {};
                section.headers.forEach((dh: any) => {
                  columnsHeaderRow[locale === 'ar' ? `    ${dh.labelAr}` : `    ${dh.labelEn}`] = locale === 'ar' ? dh.labelAr : dh.labelEn;
                });
                excelData.push(columnsHeaderRow);

                // Add section rows
                section.rows.forEach((det: any) => {
                  const detailItem: Record<string, any> = {};
                  section.headers.forEach((dh: any) => {
                    let val = det[dh.key];
                    if (val === undefined || val === null) val = '-';
                    detailItem[locale === 'ar' ? `    ${dh.labelAr}` : `    ${dh.labelEn}`] = val;
                  });
                  excelData.push(detailItem);
                });
              }
            });
            excelData.push({});
          }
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
    details?: Record<string, any[]>,
    detailsHeaders?: any[],
    showStamp?: boolean,
    showSignature?: boolean,
    username?: string,
    dateRange?: string,
    orientationOverride?: 'auto' | 'portrait' | 'landscape'
  ) {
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

      // Determine Orientation
      let finalOrientation: 'portrait' | 'landscape' = 'portrait';
      if (orientationOverride === 'portrait') {
        finalOrientation = 'portrait';
      } else if (orientationOverride === 'landscape') {
        finalOrientation = 'landscape';
      } else {
        // Auto orientation detection
        let totalEstimatedWidth = 0;
        printedHeaders.forEach(h => {
          const key = h.key.toLowerCase();
          if (key.includes('notes') || key.includes('name') || key.includes('description') || key.includes('authorized')) {
            totalEstimatedWidth += 180;
          } else if (key.includes('code') || key.includes('date') || key.includes('no') || key.includes('id')) {
            totalEstimatedWidth += 100;
          } else {
            totalEstimatedWidth += 90;
          }
        });

        if (totalEstimatedWidth > 720 || displayMode === 'detailed') {
          finalOrientation = 'landscape';
        } else {
          finalOrientation = 'portrait';
        }
      }

      const tableHeaders = printedHeaders.map(h => `<th>${locale === 'ar' ? h.labelAr : h.labelEn}</th>`).join('');
      const tableRows = rows.map(row => {
        const cells = printedHeaders.map(h => {
          let val = row[h.key];
          if (val === undefined || val === null) return `<td>-</td>`;
          
          const isNum = h.type === 'number' || h.type === 'currency';
          const alignStyle = isNum ? 'text-align: left; font-variant-numeric: tabular-nums;' : '';
          
          if (typeof val === 'number') {
            val = val.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          }
          return `<td ${alignStyle ? `style="${alignStyle}"` : ''}>${String(val)}</td>`;
        }).join('');

        let detailHtml = '';
        if (displayMode === 'detailed' && details) {
          const parentKey = row.invoice_no || row.journal_id || row.ref_no || row.account_code || row.return_no || row.voucher_no;
          const detailsForKey = details[String(parentKey)];

          if (detailsForKey) {
            if (Array.isArray(detailsForKey)) {
              if (detailsForKey.length > 0 && detailsHeaders) {
                const detailHeadersHtml = detailsHeaders.map((dh: any) => `<th>${locale === 'ar' ? dh.labelAr : dh.labelEn}</th>`).join('');
                const detailRowsHtml = detailsForKey.map((det: any) => {
                  const detCells = detailsHeaders.map((dh: any) => {
                    let val = det[dh.key];
                    if (val === undefined || val === null) return `<td>-</td>`;
                    
                    const isNum = dh.type === 'number' || dh.type === 'currency';
                    const alignStyle = isNum ? 'text-align: left; font-variant-numeric: tabular-nums;' : '';
                    
                    if (typeof val === 'number') {
                      val = val.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                    }
                    return `<td ${alignStyle ? `style="${alignStyle}"` : ''}>${String(val)}</td>`;
                  }).join('');
                  return `<tr>${detCells}</tr>`;
                }).join('');

                detailHtml = `
                  <tr class="detail-row">
                    <td colspan="${printedHeaders.length}" style="padding: 6px 12px; background-color: #f8fafc;">
                      <table class="detail-table">
                        <thead>
                          <tr>${detailHeadersHtml}</tr>
                        </thead>
                        <tbody>
                          ${detailRowsHtml}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                `;
              }
            } else if ((detailsForKey as any).sections && (detailsForKey as any).sections.length > 0) {
              const res = detailsForKey as any;
              const isAr = locale === 'ar';
              const warnings = res.warnings || [];
              const chain = res.documentChain || [];
              const impact = res.financialImpact;
              const audit = res.audit;

              // Build Warnings HTML
              let warningsHtml = '';
              if (warnings.length > 0) {
                warningsHtml = `
                  <div style="border: 1px solid #dc2626; padding: 6px; margin-bottom: 8px; border-radius: 4px; background-color: #fef2f2; color: #991b1b; font-size: 8.5px;">
                    <strong>${isAr ? '⚠️ تنبيهات تدقيقية نشطة:' : '⚠️ Active audit exceptions:'}</strong>
                    <ul style="margin: 3px 0 0 0; padding-left: 15px; list-style-type: disc;">
                      ${warnings.map((w: string) => `<li>${w}</li>`).join('')}
                    </ul>
                  </div>
                `;
              } else {
                warningsHtml = `
                  <div style="border: 1px solid #10b981; padding: 5px; margin-bottom: 8px; border-radius: 4px; background-color: #ecfdf5; color: #065f46; font-size: 8.5px; font-weight: 500;">
                    ✓ ${isAr ? 'حالة المطابقة: القيد متوازن ومطابق للدفاتر الفرعية والمستندات بنسبة 100%' : 'Reconciliation Status: Balanced & fully matched with sub-ledgers (100%)'}
                  </div>
                `;
              }

              // Build Document Chain HTML
              let chainHtml = '';
              if (chain.length > 0) {
                const chainSteps = chain.map((node: any) => {
                  const label = isAr ? node.labelAr : node.labelEn;
                  if (node.exists) {
                    return `<strong>${label} (${node.refNo})</strong>`;
                  } else {
                    return `<span style="color: #94a3b8; text-decoration: line-through;">${label}</span>`;
                  }
                }).join(isAr ? ' ← ' : ' → ');

                chainHtml = `
                  <div style="margin-bottom: 8px; font-size: 8.5px; border-bottom: 1px dashed #cbd5e1; padding-bottom: 4px;">
                    <strong>${isAr ? 'سلسلة المستندات المرتبطة:' : 'Related Document Chain:'}</strong> ${chainSteps}
                  </div>
                `;
              }

              // Build Financial Impact HTML
              let impactHtml = '';
              if (impact) {
                impactHtml = `
                  <div style="margin-bottom: 8px; padding: 6px; border: 1px solid #cbd5e1; border-radius: 4px; background-color: #f8fafc; font-size: 8px;">
                    <strong>${isAr ? 'الأثر المالي للعملية:' : 'Transaction Financial Impact:'}</strong>
                    <span style="margin: 0 10px;">${isAr ? 'رصيد الحساب الجاري:' : 'Account Balance:'} ${impact.balanceAfter.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', { minimumFractionDigits: 2 })}</span> | 
                    <span style="margin: 0 10px;">${isAr ? 'تكلفة المبيعات:' : 'COGS:'} ${(impact.cogs || 0).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', { minimumFractionDigits: 2 })}</span> | 
                    <span style="margin: 0 10px;">${isAr ? 'الضرائب المتولدة:' : 'VAT Generated:'} ${(impact.vat || 0).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', { minimumFractionDigits: 2 })}</span>
                  </div>
                `;
              }

              // Build Sections Tables
              const sectionsHtml = res.sections.map((section: any) => {
                const sectionTitle = isAr ? section.titleAr : section.titleEn;
                if (section.rows.length === 0) {
                  return `
                    <div style="margin-bottom: 10px;">
                      <h4 style="font-size: 9px; font-weight: bold; color: #000; margin: 4px 0; border-bottom: 1px dashed #94a3b8; padding-bottom: 2px;">${sectionTitle}</h4>
                      <div style="font-size: 8.5px; color: #64748b; font-style: italic; padding: 2px;">
                        ${isAr ? 'لا توجد تفاصيل إضافية لهذا السجل.' : 'No additional details found for this record.'}
                      </div>
                    </div>
                  `;
                }

                const detailHeadersHtml = section.headers.map((dh: any) => `<th>${isAr ? dh.labelAr : dh.labelEn}</th>`).join('');
                const detailRowsHtml = section.rows.map((det: any) => {
                  const detCells = section.headers.map((dh: any) => {
                    let val = det[dh.key];
                    if (val === undefined || val === null) return `<td>-</td>`;
                    
                    const isNum = dh.type === 'number' || dh.type === 'currency';
                    const alignStyle = isNum ? 'text-align: left; font-variant-numeric: tabular-nums;' : '';
                    
                    if (typeof val === 'number') {
                      val = val.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                    }
                    return `<td ${alignStyle ? `style="${alignStyle}"` : ''}>${String(val)}</td>`;
                  }).join('');
                  return `<tr>${detCells}</tr>`;
                }).join('');

                return `
                  <div style="margin-bottom: 10px; page-break-inside: avoid;">
                    <h4 style="font-size: 9px; font-weight: bold; color: #000; margin: 4px 0; border-bottom: 1px dashed #94a3b8; padding-bottom: 2px;">${sectionTitle}</h4>
                    <table class="detail-table">
                      <thead>
                        <tr>${detailHeadersHtml}</tr>
                      </thead>
                      <tbody>
                        ${detailRowsHtml}
                      </tbody>
                    </table>
                  </div>
                `;
              }).join('');

              // Build Audit Footer HTML
              let auditHtml = '';
              if (audit) {
                auditHtml = `
                  <div style="margin-top: 10px; display: flex; justify-content: space-between; font-size: 7.5px; color: #475569; page-break-inside: avoid; border-top: 1px solid #e2e8f0; padding-top: 4px;">
                    <div>
                      <div>${isAr ? 'منشأ بواسطة:' : 'Created By:'} ${audit.createdBy} | ${isAr ? 'حالة السند:' : 'Status:'} ${audit.status}</div>
                    </div>
                    <div style="display: flex; gap: 40px;">
                      <div style="border-bottom: 1px dashed #94a3b8; width: 100px; text-align: center;">${isAr ? 'توقيع المحاسب' : 'Accountant Sig'}</div>
                      <div style="border-bottom: 1px dashed #94a3b8; width: 100px; text-align: center;">${isAr ? 'اعتماد الإدارة المالي' : 'CFO Sig'}</div>
                    </div>
                  </div>
                `;
              }

              detailHtml = `
                <tr class="detail-row" style="page-break-inside: avoid;">
                  <td colspan="${printedHeaders.length}" style="padding: 8px 12px; background-color: #f8fafc; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0;">
                    ${warningsHtml}
                    ${chainHtml}
                    ${impactHtml}
                    ${sectionsHtml}
                    ${auditHtml}
                  </td>
                </tr>
              `;
            }
          }
        }

        return `<tr>${cells}</tr>${detailHtml}`;
      }).join('');

      let totalsRowHtml = '';
      if (summary && Object.keys(summary).length > 0) {
        const totalCells = printedHeaders.map((h, idx) => {
          if (idx === 0) {
            return `<td style="font-weight: bold; background-color: #f1f5f9; border-top: 2px double #1e293b; border-bottom: 2px double #1e293b;">${locale === 'ar' ? 'المجموع الإجمالي' : 'Grand Total'}</td>`;
          }
          const val = summary[h.key];
          if (val !== undefined && val !== null && typeof val === 'number') {
            return `<td style="font-weight: bold; background-color: #f1f5f9; border-top: 2px double #1e293b; border-bottom: 2px double #1e293b; text-align: left; font-variant-numeric: tabular-nums;">${val.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>`;
          }
          return `<td style="background-color: #f1f5f9; border-top: 2px double #1e293b; border-bottom: 2px double #1e293b;">-</td>`;
        }).join('');
        totalsRowHtml = `<tr class="totals-row">${totalCells}</tr>`;
      }

      // Build Dynamic Company Info from Settings
      const companyName = locale === 'ar' ? (settings['Company Name Arabic'] || settings['Store Name'] || '-') : (settings['Company Name English'] || settings['Store Name'] || '-');
      const companyTax = settings['Company Tax Number'] || '-';
      const companyCR = settings['Company CR Number'] || '';
      const companyPhone = settings['Company Phone'] || '-';
      const companyMobile = settings['Company Mobile'] || '-';
      const companyAddress = locale === 'ar' ? (settings['Company Address Arabic'] || '-') : (settings['Company Address English'] || '-');
      const companyEmail = settings['Company Email'] || '-';
      const logoUrl = settings['Company Logo'] || '';

      // Print Date & Time
      const now = new Date();
      const printDate = now.toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US');
      const printTime = now.toLocaleTimeString(locale === 'ar' ? 'ar-EG' : 'en-US');

      // Extensible dynamic fields collector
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
        <html dir="${locale === 'ar' ? 'rtl' : 'ltr'}">
          <head>
            <title>${title}</title>
            <style>
              @media print {
                @page {
                  size: A4 ${finalOrientation};
                  margin: 1cm;
                }
                body {
                  margin: 0;
                  color: #000;
                  background: #fff;
                  -webkit-print-color-adjust: exact;
                  print-color-adjust: exact;
                }
                .no-print {
                  display: none !important;
                }
                header, footer {
                  display: none !important;
                }
              }
              body {
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                padding: 5px;
                color: #000;
                background: #fff;
                font-size: 9.5px;
                direction: ${locale === 'ar' ? 'rtl' : 'ltr'};
              }
              .header-box {
                border: 2px solid #1e293b;
                padding: 10px;
                margin-bottom: 15px;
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
                background-color: #e2e8f0 !important;
                color: #000 !important;
                font-weight: bold;
                font-size: 9.5px;
                border: 1px solid #1e293b;
                padding: 6px 8px;
                text-align: center;
              }
              .report-table td {
                font-size: 9px;
                border: 1px solid #1e293b;
                padding: 5px 8px;
              }
              .detail-table {
                width: 100%;
                border-collapse: collapse;
                margin: 4px 0;
              }
              .detail-table th {
                background-color: #cbd5e1 !important;
                color: #000 !important;
                font-weight: bold;
                font-size: 8.5px;
                border: 1px solid #94a3b8;
                padding: 4px 6px;
                text-align: center;
              }
              .detail-table td {
                font-size: 8.5px;
                border: 1px solid #94a3b8;
                padding: 4px 6px;
                background-color: #ffffff;
                color: #1e293b;
              }
              thead {
                display: table-header-group;
              }
              tfoot {
                display: table-footer-group;
              }
              tr {
                page-break-inside: avoid;
              }
              .footer-stamp-sig {
                display: flex;
                justify-content: space-around;
                margin-top: 30px;
                page-break-inside: avoid;
              }
              .stamp-box, .sig-box {
                border: 1px dashed #475569;
                border-radius: 4px;
                width: 200px;
                height: 90px;
                display: flex;
                flex-direction: column;
                justify-content: space-between;
                align-items: center;
                padding: 6px;
                box-sizing: border-box;
                background-color: #f8fafc;
              }
              .metadata-footer {
                position: fixed;
                bottom: 0;
                left: 0;
                right: 0;
                border-top: 1px solid #1e293b;
                padding-top: 4px;
                display: flex;
                justify-content: space-between;
                font-size: 8px;
                color: #000;
              }
              .page-number::after {
                counter-increment: page;
                content: counter(page);
              }
            </style>
          </head>
          <body>
            <!-- Al Aseel Centered Header Box -->
            <div class="header-box">
              <table class="header-table">
                <tr>
                  <!-- Company details -->
                  <td style="width: 35%; text-align: ${locale === 'ar' ? 'right' : 'left'}; vertical-align: top; font-size: 9px; line-height: 1.4;">
                    <div style="font-size: 14px; font-weight: bold; color: #000; margin-bottom: 4px;">${companyName}</div>
                    <div><strong>${locale === 'ar' ? 'الرقم الضريبي' : 'Tax ID'}:</strong> ${companyTax}</div>
                    ${companyCR ? `<div><strong>${locale === 'ar' ? 'السجل التجاري' : 'CR No'}:</strong> ${companyCR}</div>` : ''}
                    <div><strong>${locale === 'ar' ? 'الهاتف' : 'Phone'}:</strong> ${companyPhone}</div>
                    <div><strong>${locale === 'ar' ? 'الجوال' : 'Mobile'}:</strong> ${companyMobile}</div>
                    <div><strong>${locale === 'ar' ? 'العنوان' : 'Address'}:</strong> ${companyAddress}</div>
                    <div><strong>${locale === 'ar' ? 'البريد الإلكتروني' : 'Email'}:</strong> ${companyEmail}</div>
                    ${dynamicFieldsHtml}
                  </td>
                  
                  <!-- Center title and range -->
                  <td style="width: 30%; text-align: center; vertical-align: middle;">
                    ${logoUrl ? `<img src="${logoUrl}" style="max-height: 50px; max-width: 130px; object-fit: contain; margin-bottom: 6px;" />` : ''}
                    <div style="font-size: 16px; font-weight: 800; text-decoration: underline; color: #000; margin-bottom: 4px;">${title}</div>
                    ${dateRange ? `<div style="font-size: 10px; color: #334155; font-weight: bold; margin-top: 2px;">${dateRange}</div>` : ''}
                  </td>
                  
                  <!-- System Details -->
                  <td style="width: 35%; text-align: ${locale === 'ar' ? 'left' : 'right'}; vertical-align: top; font-size: 9px; line-height: 1.4;">
                    <div style="font-weight: bold; color: #000; margin-bottom: 4px;">${locale === 'ar' ? 'نظام المحاسبة ERP' : 'ERP Accounting System'}</div>
                    <div><strong>${locale === 'ar' ? 'إصدار النظام' : 'System Version'}:</strong> v2.4.0</div>
                    <div><strong>${locale === 'ar' ? 'الشركة الأم' : 'Parent Company'}:</strong> ${locale === 'ar' ? 'حلول الجاذبية المتكاملة' : 'Integrated Gravity Solutions'}</div>
                    <div><strong>${locale === 'ar' ? 'جوال الشركة الأم' : 'Parent Mobile'}:</strong> 0598885167</div>
                    <div style="margin-top: 8px; border-top: 1px dashed #94a3b8; padding-top: 4px; font-size: 8.5px;">
                      <div><strong>${locale === 'ar' ? 'المستخدم:' : 'User:'}</strong> ${username || 'Guest'}</div>
                      <div><strong>${locale === 'ar' ? 'الجهة:' : 'Orientation:'}</strong> ${finalOrientation === 'landscape' ? (locale === 'ar' ? 'عرضي' : 'Landscape') : (locale === 'ar' ? 'طولي' : 'Portrait')}</div>
                    </div>
                  </td>
                </tr>
              </table>
            </div>

            <!-- Report Grid Table -->
            <table class="report-table">
              <thead>
                <tr>${tableHeaders}</tr>
              </thead>
              <tbody>
                ${tableRows}
              </tbody>
              ${totalsRowHtml ? `<tfoot>${totalsRowHtml}</tfoot>` : ''}
            </table>

            <!-- Signature and Stamp -->
            ${(showStamp || showSignature) ? `
              <div class="footer-stamp-sig">
                ${showStamp ? `
                  <div class="stamp-box">
                    <span style="font-size: 9px; font-weight: bold; color: #1e293b;">${locale === 'ar' ? 'الختم الرسمي' : 'Official Stamp'}</span>
                    ${settings['Company Stamp'] ? `<img src="${settings['Company Stamp']}" style="max-height: 55px; max-width: 160px; object-fit: contain;" />` : ''}
                    <span></span>
                  </div>
                ` : ''}
                ${showSignature ? `
                  <div class="sig-box">
                    <span style="font-size: 9px; font-weight: bold; color: #1e293b;">${locale === 'ar' ? 'التوقيع المعتمد' : 'Authorized Signature'}</span>
                    <div style="border-bottom: 1px solid #94a3b8; width: 80%; margin: 15px 0 5px 0;"></div>
                    <span style="font-size: 8px; color: #475569;">${locale === 'ar' ? 'توقيع المدير المالي' : 'Finance Manager Signature'}</span>
                  </div>
                ` : ''}
              </div>
            ` : ''}

            <!-- Metadata Fixed Footer -->
            <div class="metadata-footer">
              <div><strong>${locale === 'ar' ? 'المستخرج:' : 'Printed By:'}</strong> ${username || 'Guest'}</div>
              <div><strong>${locale === 'ar' ? 'تاريخ الطباعة:' : 'Print Date:'}</strong> ${printDate} - ${printTime}</div>
              <div><strong>${locale === 'ar' ? 'ترخيص النظام:' : 'System License:'}</strong> ${locale === 'ar' ? 'مرخص للاستخدام الرسمي - شركة البطل للتجارة والمقاولات' : 'Licensed for Official Use - Al-Batal Trading & Contracting'}</div>
              <div>${locale === 'ar' ? 'صفحة ' : 'Page '} <span class="page-number"></span></div>
            </div>

            <script>
              window.onload = function() {
                window.print();
                setTimeout(function() {
                  window.frameElement.remove();
                }, 100);
              };
            </script>
          </body>
        </html>
      `);
      doc.close();
    }
  }


  static exportToCSV(title: string, headers: any[], rows: any[], locale: string) {
    if (rows.length === 0) return;

    const excelHeaders = headers.map(h => locale === 'ar' ? h.labelAr : h.labelEn);
    const csvRows = [excelHeaders.join(',')];

    rows.forEach(row => {
      const values = headers.map(h => {
        const val = row[h.key];
        const stringVal = val === undefined || val === null ? '' : String(val);
        return `"${stringVal.replace(/"/g, '""')}"`;
      });
      csvRows.push(values.join(','));
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + csvRows.join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${title.toLowerCase().replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  static exportToJSON(title: string, rows: any[]) {
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(rows, null, 2))}`;
    const link = document.createElement('a');
    link.setAttribute('href', jsonString);
    link.setAttribute('download', `${title.toLowerCase().replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  static exportToXML(title: string, rows: any[]) {
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<report>\n';
    rows.forEach(row => {
      xml += '  <row>\n';
      Object.entries(row).forEach(([key, val]) => {
        const cleanKey = key.replace(/[^a-zA-Z0-9_]/g, '');
        xml += `    <${cleanKey}>${val === null || val === undefined ? '' : String(val)}</${cleanKey}>\n`;
      });
      xml += '  </row>\n';
    });
    xml += '</report>';

    const xmlString = `data:text/xml;charset=utf-8,${encodeURIComponent(xml)}`;
    const link = document.createElement('a');
    link.setAttribute('href', xmlString);
    link.setAttribute('download', `${title.toLowerCase().replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xml`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  static copyToClipboard(headers: any[], rows: any[], locale: string) {
    if (rows.length === 0) return;

    const excelHeaders = headers.map(h => locale === 'ar' ? h.labelAr : h.labelEn);
    let clipboardText = excelHeaders.join('\t') + '\n';

    rows.forEach(row => {
      const values = headers.map(h => {
        const val = row[h.key];
        return val === undefined || val === null ? '' : String(val);
      });
      clipboardText += values.join('\t') + '\n';
    });

    navigator.clipboard.writeText(clipboardText);
  }
}
