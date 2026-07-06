import * as XLSX from 'xlsx';

export class BIExportPrintEngine {
  static exportToExcel(title: string, headers: any[], rows: any[], locale: string) {
    if (rows.length === 0) return;

    const excelHeaders = headers.map(h => locale === 'ar' ? h.labelAr : h.labelEn);
    const excelData = rows.map(row => {
      const item: Record<string, any> = {};
      headers.forEach(h => {
        item[locale === 'ar' ? h.labelAr : h.labelEn] = row[h.key];
      });
      return item;
    });

    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Report');
    
    const filename = `${title.toLowerCase().replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(workbook, filename);
  }

  static exportToCSV(title: string, headers: any[], rows: any[], locale: string) {
    if (rows.length === 0) return;

    const excelHeaders = headers.map(h => locale === 'ar' ? h.labelAr : h.labelEn);
    const csvRows = [excelHeaders.join(',')];

    rows.forEach(row => {
      const values = headers.map(h => {
        const val = row[h.key];
        const stringVal = val === undefined || val === null ? '' : String(val);
        // Escape quotes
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

  static printReport(title: string, headers: any[], rows: any[], summary: any, locale: string, logoUrl?: string) {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'absolute';
    iframe.style.width = '0px';
    iframe.style.height = '0px';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);
    
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();

      const tableHeaders = headers.map(h => `<th>${locale === 'ar' ? h.labelAr : h.labelEn}</th>`).join('');
      const tableRows = rows.map(row => {
        const cells = headers.map(h => {
          const val = row[h.key];
          return `<td>${val === undefined || val === null ? '-' : String(val)}</td>`;
        }).join('');
        return `<tr>${cells}</tr>`;
      }).join('');

      doc.write(`
        <html dir="${locale === 'ar' ? 'rtl' : 'ltr'}">
          <head>
            <title>${title}</title>
            <style>
              body {
                font-family: 'Cairo', 'Inter', sans-serif;
                padding: 30px;
                color: #000;
                background: #fff;
              }
              .header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                border-bottom: 2px solid #000;
                padding-bottom: 15px;
                margin-bottom: 30px;
              }
              .logo {
                max-height: 60px;
              }
              .title {
                font-size: 20px;
                font-weight: bold;
              }
              .report-table {
                width: 100%;
                border-collapse: collapse;
                margin-bottom: 30px;
              }
              .report-table th, .report-table td {
                border: 1px solid #ddd;
                padding: 10px;
                font-size: 12px;
                text-align: start;
              }
              .report-table th {
                background-color: #f2f2f2;
                font-weight: bold;
              }
              .footer {
                text-align: center;
                font-size: 10px;
                color: #777;
                margin-top: 50px;
                border-top: 1px solid #eee;
                padding-top: 10px;
              }
            </style>
          </head>
          <body>
            <div class="header">
              <div class="title">${title}</div>
              ${logoUrl ? `<img class="logo" src="${logoUrl}" />` : ''}
            </div>
            <table class="report-table">
              <thead>
                <tr>${tableHeaders}</tr>
              </thead>
              <tbody>
                ${tableRows}
              </tbody>
            </table>
            <div class="footer">
              Generated automatically on ${new Date().toLocaleString()} | Page 1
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
}
