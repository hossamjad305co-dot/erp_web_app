import * as XLSX from 'xlsx';

export class BIExportPrintEngine {
  static exportToExcel(
    title: string,
    headers: any[],
    rows: any[],
    locale: string,
    displayMode?: 'summary' | 'normal' | 'detailed',
    details?: Record<string, any[]>,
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
      if (displayMode === 'detailed' && details && detailsHeaders) {
        const parentKey = row.invoice_no || row.journal_id || row.ref_no || row.account_code || row.return_no || row.voucher_no;
        const rowDetails = details[String(parentKey)] || [];
        if (rowDetails.length > 0) {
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
          
          rowDetails.forEach((det: any) => {
            const detailItem: Record<string, any> = {};
            // Map details fields using parent columns to keep width alignment
            detailsHeaders.forEach((dh: any) => {
              detailItem[locale === 'ar' ? `    ${dh.labelAr}` : `    ${dh.labelEn}`] = det[dh.key];
            });
            excelData.push(detailItem);
          });

          // Add empty row for spacing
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
    details?: Record<string, any[]>,
    detailsHeaders?: any[],
    showStamp?: boolean,
    showSignature?: boolean,
    username?: string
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

      const tableHeaders = printedHeaders.map(h => `<th>${locale === 'ar' ? h.labelAr : h.labelEn}</th>`).join('');
      const tableRows = rows.map(row => {
        const cells = printedHeaders.map(h => {
          const val = row[h.key];
          return `<td>${val === undefined || val === null ? '-' : String(val)}</td>`;
        }).join('');

        let detailHtml = '';
        if (displayMode === 'detailed' && details && detailsHeaders) {
          const parentKey = row.invoice_no || row.journal_id || row.ref_no || row.account_code || row.return_no || row.voucher_no;
          const rowDetails = details[String(parentKey)] || [];
          if (rowDetails.length > 0) {
            const detailHeadersHtml = detailsHeaders.map((dh: any) => `<th>${locale === 'ar' ? dh.labelAr : dh.labelEn}</th>`).join('');
            const detailRowsHtml = rowDetails.map((det: any) => {
              const detCells = detailsHeaders.map((dh: any) => `<td>${det[dh.key] === undefined || det[dh.key] === null ? '-' : String(det[dh.key])}</td>`).join('');
              return `<tr>${detCells}</tr>`;
            }).join('');

            detailHtml = `
              <tr class="detail-row">
                <td colspan="${printedHeaders.length}" style="padding: 8px 15px; background-color: #f8fafc;">
                  <table class="detail-table" style="width: 100%; border-collapse: collapse; margin: 5px 0; border: 1px solid #e2e8f0;">
                    <thead>
                      <tr style="background-color: #f1f5f9; color: #475569; font-weight: bold; font-size: 10px;">${detailHeadersHtml}</tr>
                    </thead>
                    <tbody style="font-size: 10px; color: #334155;">
                      ${detailRowsHtml}
                    </tbody>
                  </table>
                </td>
              </tr>
            `;
          }
        }

        return `<tr>${cells}</tr>${detailHtml}`;
      }).join('');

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
        <div style="font-size: 10px; line-height: 1.4;"><strong>${f.label}:</strong> ${f.value}</div>
      `).join('');

      doc.write(`
        <html dir="${locale === 'ar' ? 'rtl' : 'ltr'}">
          <head>
            <title>${title}</title>
            <style>
              @media print {
                @page {
                  size: A4;
                  margin: 1.5cm;
                }
                body {
                  margin: 0;
                  color: #000;
                  background: #fff;
                }
                .no-print {
                  display: none !important;
                }
              }
              body {
                font-family: 'Cairo', 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                padding: 10px;
                color: #1e293b;
                background: #fff;
                font-size: 11px;
              }
              .print-header-grid {
                display: grid;
                grid-template-columns: 1fr 1fr 1fr;
                gap: 15px;
                border-bottom: 2px solid #0f766e;
                padding-bottom: 15px;
                margin-bottom: 20px;
              }
              .comp-details {
                text-align: start;
              }
              .sys-details {
                text-align: end;
              }
              .center-title {
                text-align: center;
                display: flex;
                flex-direction: column;
                justify-content: center;
                align-items: center;
              }
              .logo {
                max-height: 55px;
                max-width: 150px;
                object-fit: contain;
                margin-bottom: 8px;
              }
              .report-title-lbl {
                font-size: 16px;
                font-weight: 800;
                color: #0f766e;
                margin: 4px 0;
              }
              .report-table {
                width: 100%;
                border-collapse: collapse;
                margin-bottom: 20px;
              }
              .report-table th, .report-table td {
                border: 1px solid #cbd5e1;
                padding: 8px 10px;
                text-align: start;
              }
              .report-table th {
                background-color: #f1f5f9;
                font-weight: bold;
                color: #334155;
              }
              .report-table tr:nth-child(even) {
                background-color: #f8fafc;
              }
              .report-table tr.detail-row {
                background-color: transparent !important;
              }
              .detail-table th, .detail-table td {
                padding: 5px 8px !important;
              }
              .footer-stamp-sig {
                display: flex;
                justify-content: space-around;
                margin-top: 40px;
                page-break-inside: avoid;
              }
              .stamp-box, .sig-box {
                border: 1px dashed #94a3b8;
                border-radius: 6px;
                width: 220px;
                height: 110px;
                display: flex;
                flex-direction: column;
                justify-content: space-between;
                align-items: center;
                padding: 8px;
                box-sizing: border-box;
                background-color: #f8fafc;
              }
              .metadata-footer {
                margin-top: 30px;
                border-top: 1px solid #e2e8f0;
                padding-top: 8px;
                display: flex;
                justify-content: space-between;
                font-size: 9px;
                color: #64748b;
                page-break-inside: avoid;
              }
            </style>
          </head>
          <body>
            <div class="print-header-grid">
              <!-- Active Company Info -->
              <div class="comp-details">
                <div style="font-size: 12px; font-weight: bold; color: #0f766e; margin-bottom: 4px;">${companyName}</div>
                <div style="line-height: 1.4;"><strong>${locale === 'ar' ? 'الرقم الضريبي' : 'Tax Number'}:</strong> ${companyTax}</div>
                ${companyCR ? `<div style="line-height: 1.4;"><strong>${locale === 'ar' ? 'السجل التجاري' : 'CR Number'}:</strong> ${companyCR}</div>` : ''}
                <div style="line-height: 1.4;"><strong>${locale === 'ar' ? 'الهاتف' : 'Phone'}:</strong> ${companyPhone}</div>
                <div style="line-height: 1.4;"><strong>${locale === 'ar' ? 'الجوال' : 'Mobile'}:</strong> ${companyMobile}</div>
                <div style="line-height: 1.4;"><strong>${locale === 'ar' ? 'العنوان' : 'Address'}:</strong> ${companyAddress}</div>
                <div style="line-height: 1.4;"><strong>${locale === 'ar' ? 'البريد الإلكتروني' : 'Email'}:</strong> ${companyEmail}</div>
                ${dynamicFieldsHtml}
              </div>
              
              <!-- Center Section -->
              <div class="center-title">
                ${logoUrl ? `<img class="logo" src="${logoUrl}" />` : ''}
                <div class="report-title-lbl">${title}</div>
                <div style="font-size: 10px; color: #64748b;">${locale === 'ar' ? 'عرض التقرير:' : 'View Mode:'} ${displayMode === 'summary' ? (locale === 'ar' ? 'ملخص' : 'Summary') : displayMode === 'detailed' ? (locale === 'ar' ? 'مفصل' : 'Detailed') : (locale === 'ar' ? 'عادي' : 'Normal')}</div>
              </div>

              <!-- System / Parent Company Info -->
              <div class="sys-details">
                <div style="font-size: 11px; font-weight: bold; color: #334155; margin-bottom: 4px;">${locale === 'ar' ? 'اسم النظام: نظام المحاسبة ERP' : 'System Name: ERP Accounting System'}</div>
                <div style="line-height: 1.4;"><strong>${locale === 'ar' ? 'إصدار النظام' : 'System Version'}:</strong> v2.4.0</div>
                <div style="line-height: 1.4;"><strong>${locale === 'ar' ? 'الشركة الأم' : 'Parent Company'}:</strong> ${locale === 'ar' ? 'حلول الجاذبية المتكاملة' : 'Integrated Gravity Solutions'}</div>
                <div style="line-height: 1.4;"><strong>${locale === 'ar' ? 'رقم جوال الشركة الأم' : 'Parent Company Mobile'}:</strong> 0598885167</div>
              </div>
            </div>

            <!-- Report Grid -->
            <table class="report-table">
              <thead>
                <tr>${tableHeaders}</tr>
              </thead>
              <tbody>
                ${tableRows}
              </tbody>
            </table>

            <!-- Signature and Stamp options -->
            ${(showStamp || showSignature) ? `
              <div class="footer-stamp-sig">
                ${showStamp ? `
                  <div class="stamp-box">
                    <span style="font-size: 10px; font-weight: bold; color: #475569;">${locale === 'ar' ? 'الختم الرسمي' : 'Official Stamp'}</span>
                    ${settings['Company Stamp'] ? `<img src="${settings['Company Stamp']}" style="max-height: 70px; max-width: 180px; object-fit: contain;" />` : ''}
                    <span></span>
                  </div>
                ` : ''}
                ${showSignature ? `
                  <div class="sig-box">
                    <span style="font-size: 10px; font-weight: bold; color: #475569;">${locale === 'ar' ? 'التوقيع المعتمد' : 'Authorized Signature'}</span>
                    <div style="border-bottom: 1px solid #cbd5e1; width: 80%; margin: 20px 0 5px 0;"></div>
                    <span style="font-size: 9px; color: #64748b;">${locale === 'ar' ? 'توقيع المدير المالي' : 'Finance Manager Signature'}</span>
                  </div>
                ` : ''}
              </div>
            ` : ''}

            <!-- Metadata Footer -->
            <div class="metadata-footer">
              <div><strong>${locale === 'ar' ? 'المستخرج:' : 'Printed By:'}</strong> ${username || 'Guest'}</div>
              <div><strong>${locale === 'ar' ? 'تاريخ الطباعة:' : 'Print Date:'}</strong> ${printDate} - ${printTime}</div>
              <div>Page 1 of 1</div>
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
