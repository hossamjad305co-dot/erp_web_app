'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from './rtl-provider';
import { useLoading } from './loading-provider';
import { 
  Search, Printer, FileSpreadsheet, Play, Download, AlertCircle, 
  ArrowRightLeft, FileDown, X, RefreshCw, Eye 
} from 'lucide-react';
import * as XLSX from 'xlsx';

interface Account {
  account_code: string;
  name_ar: string;
  name_en: string;
}

interface Partner {
  id: number;
  code: string;
  name: string;
}

interface DetailedJournalEntry {
  journal_id: string;
  entry_date: string;
  ref_type: string;
  ref_no: string;
  description: string;
  authorized_operator: string;
  created_at: string;
  lines: {
    id: number;
    account_code: string;
    name_ar: string;
    name_en: string;
    debit: number;
    credit: number;
    notes: string;
  }[];
}

export default function ReportsCenter({ prefilledAccountCode, clearPrefilled }: { prefilledAccountCode?: string; clearPrefilled?: () => void }) {
  const { locale, t } = useTranslation();
  const { registerLoadingTask } = useLoading();
  
  const [reportType, setReportType] = useState('sales');
  const [startDate, setStartDate] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  
  const [accountCode, setAccountCode] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [customers, setCustomers] = useState<Partner[]>([]);
  const [suppliers, setSuppliers] = useState<Partner[]>([]);
  const [productsList, setProductsList] = useState<any[]>([]);
  const [productId, setProductId] = useState('');
  const [movementTypeFilter, setMovementTypeFilter] = useState('');
  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [docType, setDocType] = useState<string | null>(null);
  const [showDocModal, setShowDocModal] = useState(false);
  const [loadingDoc, setLoadingDoc] = useState(false);

  // Report compiled data
  const [reportData, setReportData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  // JV Detail modal state
  const [selectedJvId, setSelectedJvId] = useState<string | null>(null);
  const [detailedJv, setDetailedJv] = useState<DetailedJournalEntry | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const printModalRef = useRef<HTMLDivElement>(null);

  // Branding & Settings States
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [user, setUser] = useState<any>(null);

  const fetchSettingsAndUser = async () => {
    try {
      const [settingsRes, userRes] = await Promise.all([
        fetch('/api/settings'),
        fetch('/api/auth/me')
      ]);
      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        setSettings(settingsData.settings || {});
      }
      if (userRes.ok) {
        const userData = await userRes.json();
        setUser(userData.user);
      }
    } catch (err) {
      console.error('Error fetching settings/user in reports-center:', err);
    }
  };

  const logPrintAction = async (actionType: 'Print' | 'Export PDF') => {
    try {
      await fetch('/api/print-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentType: `Report: ${reportType}`,
          documentNumber: `${startDate}_to_${endDate}`,
          actionType,
        }),
      });
    } catch (err) {
      console.error('Failed to log print action:', err);
    }
  };

  useEffect(() => {
    fetchFilterOptions();
    fetchSettingsAndUser();
  }, []);

  useEffect(() => {
    if (prefilledAccountCode) {
      setReportType('general_ledger');
      setAccountCode(prefilledAccountCode);
      
      const runPrefilled = async () => {
        setError('');
        setLoading(true);
        setReportData(null);
        try {
          const res = await fetch(`/api/reports?type=general_ledger`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              startDate,
              endDate,
              accountCode: prefilledAccountCode
            }),
          });
          const data = await res.json();
          if (res.ok) {
            setReportData(data.report);
          } else {
            throw new Error(data.message);
          }
        } catch (err: any) {
          setError(err.message || 'Error compiling ledger');
        } finally {
          setLoading(false);
          if (clearPrefilled) clearPrefilled();
        }
      };
      runPrefilled();
    }
  }, [prefilledAccountCode]);

  useEffect(() => {
    const handleSwitchTab = async (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.tab === 'reports') {
        const det = customEvent.detail;
        let rType = det.reportType || 'general_ledger';
        if (det.accountCode) {
          rType = 'general_ledger';
          setAccountCode(det.accountCode);
        }
        if (det.customerId) {
          rType = 'customer_statement';
          setCustomerId(String(det.customerId));
        }
        if (det.supplierId) {
          rType = 'supplier_statement';
          setSupplierId(String(det.supplierId));
        }
        if (det.productId) {
          rType = 'stock_card';
          setProductId(String(det.productId));
        }
        setReportType(rType);
        if (det.startDate) {
          setStartDate(det.startDate);
        }
        if (det.endDate) {
          setEndDate(det.endDate);
        }
        
        setError('');
        setLoading(true);
        setReportData(null);
        try {
          const res = await fetch(`/api/reports?type=${rType}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              startDate: det.startDate || startDate,
              endDate: det.endDate || endDate,
              accountCode: det.accountCode || undefined,
              customerId: det.customerId ? Number(det.customerId) : undefined,
              supplierId: det.supplierId ? Number(det.supplierId) : undefined,
              productId: det.productId ? Number(det.productId) : undefined,
            }),
          });
          const data = await res.json();
          if (res.ok) {
            setReportData(data.report);
          } else {
            throw new Error(data.message);
          }
        } catch (err: any) {
          setError(err.message || 'Error compiling report');
        } finally {
          setLoading(false);
        }
      }
    };
    window.addEventListener('switch-tab', handleSwitchTab);
    return () => window.removeEventListener('switch-tab', handleSwitchTab);
  }, [startDate, endDate]);

  useEffect(() => {
    if (selectedJvId) {
      fetchJvDetails(selectedJvId);
    } else {
      setDetailedJv(null);
    }
  }, [selectedJvId]);

  const fetchFilterOptions = async () => {
    const resolve = registerLoadingTask('reports-filters');
    try {
      const [accRes, custRes, suppRes, prodRes] = await Promise.all([
        fetch('/api/accounts'),
        fetch('/api/partners/customers'),
        fetch('/api/partners/suppliers'),
        fetch('/api/products')
      ]);

      const accData = await accRes.json();
      const custData = await custRes.json();
      const suppData = await suppRes.json();
      const prodData = await prodRes.json();

      if (accRes.ok) setAccounts(accData.accounts || []);
      if (custRes.ok) setCustomers(custData.customers || []);
      if (suppRes.ok) setSuppliers(suppData.suppliers || []);
      if (prodRes.ok) setProductsList(prodData.products || []);
    } catch (err) {
      console.error(err);
    } finally {
      resolve();
    }
  };

  const handleViewDoc = async (refNo: string, movementType: string) => {
    setSelectedDoc(null);
    setDocType(null);
    setLoadingDoc(true);
    setShowDocModal(true);

    try {
      if (movementType === 'Sale' || movementType === 'Sale Return') {
        setDocType('Sale');
        const res = await fetch(`/api/invoices/sales?invoiceNo=${refNo}`);
        if (res.ok) {
          const data = await res.json();
          setSelectedDoc(data);
        }
      } else if (movementType === 'Purchase' || movementType === 'Purchase Return') {
        setDocType('Purchase');
        const res = await fetch(`/api/invoices/purchase?invoiceNo=${refNo}`);
        if (res.ok) {
          const data = await res.json();
          setSelectedDoc(data);
        }
      } else if (movementType.includes('Loss') || movementType.includes('Adjustment') || refNo.startsWith('WST-')) {
        setDocType('Waste');
        const wasteId = refNo.replace('WST-', '');
        const res = await fetch(`/api/waste?id=${wasteId}`);
        if (res.ok) {
          const data = await res.json();
          setSelectedDoc(data.wasteTransaction);
        }
      } else {
        setDocType('Other');
        setSelectedDoc({ refNo, movementType });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingDoc(false);
    }
  };

  const fetchJvDetails = async (id: string) => {
    try {
      setLoadingDetail(true);
      const res = await fetch(`/api/vouchers/jv?id=${id}`);
      const data = await res.json();
      if (res.ok) {
        setDetailedJv(data.journalEntry);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleGenerateReport = async () => {
    setError('');
    const resolve = registerLoadingTask('report-generate');
    setLoading(true);
    setReportData(null);

    if (reportType === 'stock_card' && !productId) {
      setError(locale === 'ar' ? 'يرجى اختيار الصنف لتوليد كارت الحركة' : 'Please select a product to generate the stock card report.');
      setLoading(false);
      resolve();
      return;
    }

    try {
      const res = await fetch(`/api/reports?type=${reportType}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDate,
          endDate,
          accountCode: accountCode || undefined,
          customerId: customerId ? Number(customerId) : undefined,
          supplierId: supplierId ? Number(supplierId) : undefined,
          productId: productId ? Number(productId) : undefined,
          movementType: movementTypeFilter || undefined
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to compile report');
      }

      setReportData(data.report);
    } catch (err: any) {
      setError(err.message || 'Error compiling report');
    } finally {
      setLoading(false);
      resolve();
    }
  };

  const exportToExcel = () => {
    if (!reportData || reportData.rows.length === 0) return;

    const excelHeaders = reportData.headers.map((h: any) => locale === 'ar' ? h.labelAr : h.labelEn);
    const excelData = reportData.rows.map((row: any) => {
      const item: Record<string, any> = {};
      reportData.headers.forEach((h: any) => {
        item[locale === 'ar' ? h.labelAr : h.labelEn] = row[h.key];
      });
      return item;
    });

    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Report');
    
    const filename = `${reportType}_report_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(workbook, filename);
  };

  const handlePrintJv = async () => {
    try {
      await fetch('/api/print-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentType: 'Journal Voucher',
          documentNumber: detailedJv?.journal_id || selectedJvId || 'JV',
          actionType: 'Print',
        }),
      });
    } catch (err) {
      console.error(err);
    }
    const printContent = printModalRef.current?.innerHTML;
    if (printContent) {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'absolute';
      iframe.style.width = '0px';
      iframe.style.height = '0px';
      iframe.style.border = 'none';
      document.body.appendChild(iframe);
      
      const doc = iframe.contentWindow?.document;
      if (doc) {
        doc.open();
        doc.write(`
          <html dir="${locale === 'ar' ? 'rtl' : 'ltr'}">
            <head>
              <title>Journal Voucher</title>
              <style>
                body {
                  font-family: 'Cairo', 'Inter', sans-serif;
                  padding: 20px;
                  color: #000;
                  background: #fff;
                }
                .header {
                  text-align: center;
                  margin-bottom: 30px;
                  border-bottom: 2px solid #000;
                  padding-bottom: 10px;
                }
                .meta-table {
                  width: 100%;
                  margin-bottom: 20px;
                  border-collapse: collapse;
                }
                .meta-table td {
                  padding: 6px;
                  font-size: 14px;
                }
                .lines-table {
                  width: 100%;
                  border-collapse: collapse;
                  margin-bottom: 40px;
                }
                .lines-table th, .lines-table td {
                  border: 1px solid #000;
                  padding: 8px;
                  font-size: 13px;
                  text-align: start;
                }
                .lines-table th {
                  background-color: #f2f2f2;
                }
                .total-row {
                  font-weight: bold;
                  background-color: #f9f9f9;
                }
                .signatures {
                  margin-top: 50px;
                  display: flex;
                  justify-content: space-between;
                }
                .sig-box {
                  text-align: center;
                  width: 30%;
                  border-top: 1px dashed #000;
                  padding-top: 8px;
                  font-size: 14px;
                }
              </style>
            </head>
            <body>
              ${printContent}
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
  };

  // Prepend Opening Balance to the general ledger rows for rendering
  const rowsToRender = reportData ? [...reportData.rows] : [];
  if (
    reportData && 
    reportType === 'general_ledger' && 
    accountCode && 
    reportData.summary?.openingBalance !== undefined
  ) {
    rowsToRender.unshift({
      entry_date: startDate,
      journal_id: '-',
      ref_type: '-',
      ref_no: '-',
      account_code: accountCode,
      account_name: '-',
      debit: 0,
      credit: 0,
      running_balance: reportData.summary.openingBalance,
      notes: locale === 'ar' ? 'الرصيد الافتتاحي' : 'Opening Balance',
      authorized_operator: '-',
      is_opening_balance: true
    });
  }

  const renderReportDocument = (isPrintView = false) => {
    const companyLogoUrl = settings['Company Logo'] || '';
    const companyStampUrl = settings['Company Stamp'] || '';
    const watermarkUrl = settings['Report Watermark'] || '';
    
    const showLogo = settings['Print Show Logo'] === 'Yes' && companyLogoUrl;
    const showStamp = settings['Print Show Stamp'] === 'Yes' && companyStampUrl;
    const showWatermark = settings['Print Show Watermark'] === 'Yes' && watermarkUrl;
    const watermarkOpacity = Number(settings['Print Watermark Opacity']) || 0.15;
    
    const headerLayout = settings['Print Header Layout'] || 'Standard';
    const showSig = settings['Print Show Signature Area'] !== 'No';
    const showStampArea = settings['Print Show Stamp Area'] !== 'No';
    const showPageNum = settings['Print Show Page Numbers'] !== 'No';
    const showPrintDate = settings['Print Show Date'] !== 'No';
    const showPrintedByUser = settings['Print Show Printed By'] !== 'No';
    
    return (
      <div className={`relative bg-white text-black p-8 border border-gray-200 rounded-lg max-w-4xl mx-auto font-sans text-start leading-relaxed ${isPrintView ? 'w-full print:border-none print:shadow-none print:p-0' : 'w-full'}`} style={{ direction: locale === 'ar' ? 'rtl' : 'ltr' }}>
        {/* Watermark Overlay */}
        {showWatermark && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0" style={{ opacity: watermarkOpacity }}>
            <img src={watermarkUrl} alt="Watermark" className="w-[300px] h-[300px] object-contain" />
          </div>
        )}
        
        {/* Content Container */}
        <div className="relative z-10 flex flex-col justify-between space-y-6">
          {/* Header */}
          <div className="border-b-2 border-gray-800 pb-4">
            {headerLayout === 'Standard' && (
              <div className="flex justify-between items-start gap-4">
                <div className="text-start space-y-1">
                  {settings['Company Name Arabic'] && <h2 className="text-lg font-bold text-gray-900">{settings['Company Name Arabic']}</h2>}
                  {settings['Company Address Arabic'] && <p className="text-xs text-gray-600">{settings['Company Address Arabic']}</p>}
                  {settings['Company Phone'] && <p className="text-xs text-gray-600">تلفون: {settings['Company Phone']}</p>}
                  {settings['Company Tax Number'] && <p className="text-xs text-gray-600">الرقم الضريبي: {settings['Company Tax Number']}</p>}
                </div>
                {showLogo && (
                  <div className="flex-shrink-0 flex items-center justify-center h-20 w-24">
                    <img src={companyLogoUrl} alt="Company Logo" className="max-h-full max-w-full object-contain" />
                  </div>
                )}
                <div className="text-end space-y-1">
                  {settings['Company Name English'] && <h2 className="text-lg font-bold text-gray-900">{settings['Company Name English']}</h2>}
                  {settings['Company Address English'] && <p className="text-xs text-gray-600">{settings['Company Address English']}</p>}
                  {settings['Company Mobile'] && <p className="text-xs text-gray-600">Mobile: {settings['Company Mobile']}</p>}
                  {settings['Company Email'] && <p className="text-xs text-gray-600">Email: {settings['Company Email']}</p>}
                </div>
              </div>
            )}
            {headerLayout === 'Simple' && (
              <div className="flex items-center gap-6 justify-center">
                {showLogo && (
                  <div className="h-16 w-20">
                    <img src={companyLogoUrl} alt="Logo" className="max-h-full max-w-full object-contain" />
                  </div>
                )}
                <div className="text-center">
                  <h2 className="text-xl font-bold text-gray-900">{locale === 'ar' ? (settings['Company Name Arabic'] || 'تقرير مالي') : (settings['Company Name English'] || 'Financial Report')}</h2>
                  <p className="text-xs text-gray-600">{locale === 'ar' ? settings['Company Address Arabic'] : settings['Company Address English']}</p>
                </div>
              </div>
            )}
            {headerLayout === 'Compact' && (
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold">{locale === 'ar' ? settings['Company Name Arabic'] : settings['Company Name English']}</span>
                {settings['Company Phone'] && <span>Tel: {settings['Company Phone']}</span>}
                {settings['Company Tax Number'] && <span>Tax: {settings['Company Tax Number']}</span>}
              </div>
            )}
          </div>
          
          {/* Metadata / Title */}
          <div className="text-center space-y-2 mb-4 border-b border-gray-200 pb-4">
            <h1 className="text-2xl font-bold text-gray-900">
              {locale === 'ar' ? reportData.titleAr : reportData.titleEn}
            </h1>
            <p className="text-xs text-gray-600">
              {locale === 'ar' ? `الفترة: من ${startDate} إلى ${endDate}` : `Period: From ${startDate} To ${endDate}`}
            </p>
          </div>

          {/* Product Stock Card Info Grid */}
          {reportType === 'stock_card' && reportData.summary?.productCode && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 mb-4 rounded border border-gray-300 bg-gray-50 text-xs text-start text-black">
              <div>
                <span className="block text-gray-600 mb-1 font-semibold">{locale === 'ar' ? 'كود الصنف:' : 'Product Code:'}</span>
                <span className="font-bold text-teal-700 font-mono text-sm">{reportData.summary.productCode}</span>
              </div>
              <div>
                <span className="block text-gray-600 mb-1 font-semibold">{locale === 'ar' ? 'اسم الصنف (عربي):' : 'Product Name (AR):'}</span>
                <span className="font-semibold">{reportData.summary.productNameAr}</span>
              </div>
              <div>
                <span className="block text-gray-600 mb-1 font-semibold">{locale === 'ar' ? 'اسم الصنف (إنجليزي):' : 'Product Name (EN):'}</span>
                <span className="font-semibold">{reportData.summary.productNameEn}</span>
              </div>
              <div>
                <span className="block text-gray-600 mb-1 font-semibold">{locale === 'ar' ? 'الوحدة الأساسية:' : 'Base Unit:'}</span>
                <span>{reportData.summary.baseUnit}</span>
              </div>
              <div>
                <span className="block text-gray-600 mb-1 font-semibold">{locale === 'ar' ? 'رصيد أول المدة:' : 'Opening Stock:'}</span>
                <span className="font-mono font-bold text-teal-700">{reportData.summary.openingStock} {reportData.summary.baseUnit}</span>
              </div>
              <div>
                <span className="block text-gray-600 mb-1 font-semibold">{locale === 'ar' ? 'رصيد آخر المدة:' : 'Closing Stock:'}</span>
                <span className="font-mono font-bold text-teal-700">{reportData.summary.closingStock} {reportData.summary.baseUnit}</span>
              </div>
            </div>
          )}

          {/* General Ledger Account Info Grid */}
          {reportType === 'general_ledger' && reportData.summary?.account_code && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 mb-4 rounded border border-gray-300 bg-gray-50 text-xs text-start text-black">
              <div>
                <span className="block text-gray-600 mb-1 font-semibold">{locale === 'ar' ? 'رمز الحساب:' : 'Account Code:'}</span>
                <span className="font-bold text-teal-700 font-mono text-sm">{reportData.summary.account_code}</span>
              </div>
              <div>
                <span className="block text-gray-600 mb-1 font-semibold">{locale === 'ar' ? 'اسم الحساب (عربي):' : 'Account Name (AR):'}</span>
                <span className="font-semibold">{reportData.summary.name_ar}</span>
              </div>
              <div>
                <span className="block text-gray-600 mb-1 font-semibold">{locale === 'ar' ? 'اسم الحساب (إنجليزي):' : 'Account Name (EN):'}</span>
                <span className="font-semibold">{reportData.summary.name_en}</span>
              </div>
              <div>
                <span className="block text-gray-600 mb-1 font-semibold">{locale === 'ar' ? 'نوع الحساب:' : 'Account Type:'}</span>
                <span>{reportData.summary.account_type}</span>
              </div>
              <div>
                <span className="block text-gray-600 mb-1 font-semibold">{locale === 'ar' ? 'طبيعة الحساب:' : 'Account Nature:'}</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border bg-teal-50 border-teal-200 text-teal-700`}>
                  {reportData.summary.nature}
                </span>
              </div>
              <div>
                <span className="block text-gray-600 mb-1 font-semibold">{locale === 'ar' ? 'العملة:' : 'Currency:'}</span>
                <span className="font-bold font-mono uppercase">{reportData.summary.currency}</span>
              </div>
              <div>
                <span className="block text-gray-600 mb-1 font-semibold">{locale === 'ar' ? 'الرصيد الافتتاحي:' : 'Opening Balance:'}</span>
                <span className="font-mono">{reportData.summary.openingBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })} {reportData.summary.currency === 'ILS' ? '₪' : '$'}</span>
              </div>
              <div>
                <span className="block text-gray-600 mb-1 font-semibold">{locale === 'ar' ? 'الرصيد الختامي:' : 'Ending Balance:'}</span>
                <span className="font-mono font-bold text-teal-700">{reportData.summary.endingBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })} {reportData.summary.currency === 'ILS' ? '₪' : '$'}</span>
              </div>
            </div>
          )}

          {/* Table */}
          <div>
            {rowsToRender.length === 0 ? (
              <p className="text-sm text-gray-500 italic text-center p-8">
                {locale === 'ar' ? 'لا يوجد حركات متوفرة في هذه الفترة.' : 'No transaction logs found for this period.'}
              </p>
            ) : (
              <table className="w-full text-xs border-collapse border border-gray-300">
                <thead>
                  <tr className="bg-gray-100 text-gray-700">
                    {reportData.headers.map((h: any) => (
                      <th key={h.key} className="border border-gray-300 py-1.5 px-2 text-start font-semibold">
                        {locale === 'ar' ? h.labelAr : h.labelEn}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rowsToRender.map((row: any, idx: number) => (
                    <tr 
                      key={idx} 
                      className={`text-gray-800 border-b border-gray-200 ${
                        row.is_header ? 'bg-gray-50 font-bold text-teal-700' : ''
                      } ${
                        row.is_opening_balance ? 'bg-teal-50 text-teal-800 font-semibold' : ''
                      }`}
                    >
                      {reportData.headers.map((h: any) => {
                        const val = row[h.key];
                        return (
                          <td key={h.key} className="border border-gray-300 py-1 px-2 max-w-[200px] truncate">
                            {h.type === 'currency' ? (
                              <span className="font-mono">{Number(val).toFixed(2)} ₪</span>
                            ) : h.type === 'number' && typeof val === 'number' ? (
                              <span className="font-mono">{val.toFixed(2)}</span>
                            ) : (
                              <span>{val}</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Totals Summary */}
          {reportData.summary && Object.keys(reportData.summary).length > 0 && (
            <div className="flex justify-end pt-4">
              <div className="border border-gray-300 bg-gray-50 p-4 rounded w-full max-w-sm text-start text-black">
                <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                  {locale === 'ar' ? 'خلاصة التقرير المالي' : 'Financial Summary'}
                </h4>
                {Object.entries(reportData.summary).map(([key, val]) => {
                  if (['productCode', 'productNameAr', 'productNameEn', 'baseUnit'].includes(key)) return null;
                  
                  const isQty = ['openingStock', 'totalQtyIn', 'totalQtyOut', 'closingStock'].includes(key);
                  return (
                    <div key={key} className="flex justify-between text-xs py-1 border-b border-gray-200 last:border-0">
                      <span className="text-gray-600 font-sans">
                        {key === 'totalILS' ? (locale === 'ar' ? 'إجمالي المبالغ (ILS)' : 'Total (ILS)') :
                         key === 'totalCostValuation' ? (locale === 'ar' ? 'إجمالي قيمة المخزون' : 'Total Inventory Value') :
                         key === 'totalExpenses' ? (locale === 'ar' ? 'إجمالي المصاريف' : 'Total Expenses') :
                         key === 'netProfit' ? (locale === 'ar' ? 'صافي الربح' : 'Net Profit') :
                         key === 'openingBalance' ? (locale === 'ar' ? 'الرصيد الافتتاحي' : 'Opening Balance') :
                         key === 'endingBalance' ? (locale === 'ar' ? 'الرصيد الختامي' : 'Ending Balance') :
                         key === 'openingStock' ? (locale === 'ar' ? 'رصيد أول المدة (افتتاحي)' : 'Opening Stock') :
                         key === 'closingStock' ? (locale === 'ar' ? 'رصيد آخر المدة (ختامي)' : 'Closing Stock') :
                         key === 'totalQtyIn' ? (locale === 'ar' ? 'إجمالي الكميات الواردة' : 'Total Qty In') :
                         key === 'totalQtyOut' ? (locale === 'ar' ? 'إجمالي الكميات الصادرة' : 'Total Qty Out') :
                         key === 'totalCost' ? (locale === 'ar' ? 'إجمالي تكلفة الشراء' : 'Total Cost') :
                         key === 'totalDeprec' ? (locale === 'ar' ? 'إجمالي مجمع الاستهلاك' : 'Total Depreciation') :
                         key === 'totalNBV' ? (locale === 'ar' ? 'إجمالي القيمة الدفترية' : 'Total NBV') :
                         key === 'totalLossCount' ? (locale === 'ar' ? 'إجمالي الكميات التالفة' : 'Total Loss Qty') :
                         key === 'totalLossValuation' ? (locale === 'ar' ? 'إجمالي قيمة الخسائر' : 'Total Loss Value') : key}
                      </span>
                      <span className="font-mono font-bold">
                        {isQty ? `${val} ${reportData.summary.baseUnit || ''}` : typeof val === 'number' ? `${val.toFixed(2)} ₪` : String(val)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Signatures & Stamp */}
          {(showSig || showStampArea) && (
            <div className="flex justify-between items-end pt-8 mt-4 border-t border-dashed border-gray-200 text-black">
              {showSig && (
                <div className="w-[30%] text-center text-[10px]">
                  <div className="border-t border-dashed border-gray-400 pt-1">
                    {locale === 'ar' ? 'توقيع المستخرج' : 'Prepared By Signature'}
                  </div>
                </div>
              )}
              {showStampArea && (
                <div className="w-[30%] h-24 border border-dashed border-gray-400 rounded-lg flex items-center justify-center p-2 relative">
                  <span className="text-[9px] text-gray-400 select-none absolute top-1">{locale === 'ar' ? 'خاتم الشركة' : 'Company Stamp'}</span>
                  {showStamp && (
                    <img src={companyStampUrl} alt="Stamp" className="max-h-full max-w-full object-contain z-10" />
                  )}
                </div>
              )}
              {showSig && (
                <div className="w-[30%] text-center text-[10px]">
                  <div className="border-t border-dashed border-gray-400 pt-1">
                    {locale === 'ar' ? 'المحاسب المسؤول' : 'Authorized Signature'}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer Page Meta */}
          <div className="border-t border-gray-300 pt-2 flex justify-between text-[9px] text-gray-500 font-mono">
            {showPrintedByUser && (
              <span>
                {locale === 'ar' 
                  ? `المستخرج: ${user ? `${user.username} (${user.fullname})` : 'نظام ERP'}` 
                  : `Printed by: ${user ? `${user.username} (${user.fullname})` : 'ERP System'}`}
              </span>
            )}
            {showPrintDate && (
              <span>
                {locale === 'ar' 
                  ? `تاريخ وقت الطباعة: ${new Date().toLocaleString()}` 
                  : `Printed on: ${new Date().toLocaleString()}`}
              </span>
            )}
            {showPageNum && (
              <span>
                {locale === 'ar' ? 'صفحة 1 من 1' : 'Page 1 of 1'}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="p-6 rounded-xl border border-[#30363d] bg-[#161b22] shadow-lg space-y-6 text-start no-print">
        {/* Breadcrumb */}
        <div className="text-[10px] md:text-xs text-[#8b949e] flex items-center gap-1.5 font-semibold">
          <span>{locale === 'ar' ? 'لوحة التحكم' : 'Dashboard'}</span>
          <span>&larr;</span>
          <span className="text-teal-400 font-bold">{locale === 'ar' ? 'التقرير' : 'Report'}</span>
        </div>

        {/* Header */}
        <div className="border-b border-[#30363d] pb-4 flex items-center justify-between no-print">
          <div>
            <h2 className="text-xl font-bold text-[#f0f6fc]">
              {locale === 'ar' ? 'مركز التقارير المالية والإدارية' : 'Financial & Management Reports Center'}
            </h2>
            <p className="text-xs text-[#8b949e] mt-1">
              {locale === 'ar' ? 'استخراج موازين المراجعة، دفاتر الأستاذ، كشوفات الحسابات وحركة الصندوق والمبيعات' : 'Generate general ledger sheets, trial balance, and account statements'}
            </p>
          </div>
        </div>

        {/* Filter Parameters Widget */}
        <div className="bg-[#0d1117] p-4 rounded-xl border border-[#30363d] space-y-4 no-print">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'نوع التقرير المالي' : 'Report Type'}
              </label>
              <select
                value={reportType}
                onChange={(e) => {
                  setReportType(e.target.value);
                  setReportData(null);
                }}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#161b22] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
              >
                <option value="sales">{locale === 'ar' ? 'تقرير المبيعات التفصيلي' : 'Detailed Sales Report'}</option>
                <option value="purchase">{locale === 'ar' ? 'تقرير المشتريات التفصيلي' : 'Detailed Purchase Report'}</option>
                <option value="inventory">{locale === 'ar' ? 'تقرير تقييم المخزون العام' : 'Inventory Valuation'}</option>
                <option value="customer_statement">{locale === 'ar' ? 'كشف حساب عميل تفصيلي' : 'Customer Statement'}</option>
                <option value="supplier_statement">{locale === 'ar' ? 'كشف حساب مورد تفصيلي' : 'Supplier Statement'}</option>
                <option value="cashbox">{locale === 'ar' ? 'تقرير حركة الصندوق والنقدية' : 'Cashbox Report'}</option>
                <option value="expenses">{locale === 'ar' ? 'تقرير المصاريف التشغيلية' : 'Expenses Report'}</option>
                <option value="general_ledger">{locale === 'ar' ? 'دفتر الأستاذ العام للمعاملات' : 'General Ledger'}</option>
                <option value="trial_balance">{locale === 'ar' ? 'ميزان المراجعة بالأرصدة' : 'Trial Balance Sheet'}</option>
                <option value="profit_loss">{locale === 'ar' ? 'قائمة الأرباح والخسائر (الدخل)' : 'Profit & Loss (Income)'}</option>
                <option value="balance_sheet">{locale === 'ar' ? 'الميزانية العمومية الختامية' : 'Balance Sheet'}</option>
                <option value="low_stock">{locale === 'ar' ? 'تقرير نواقص البضاعة' : 'Low Stock Alert'}</option>
                <option value="best_selling">{locale === 'ar' ? 'تقرير الأصناف الأكثر مبيعاً' : 'Best Selling Items'}</option>
                <option value="profit_by_product">{locale === 'ar' ? 'تقرير أرباح الأصناف المباعة' : 'Profit by Product'}</option>
                <option value="sales_by_user">{locale === 'ar' ? 'تقرير نشاط موظفي المبيعات' : 'Sales by Operator'}</option>
                <option value="stock_card">{locale === 'ar' ? 'كارت حركة الصنف التفصيلي' : 'Detailed Product Stock Card'}</option>
                <option value="sales_returns">{locale === 'ar' ? 'تقرير مردودات المبيعات التفصيلي' : 'Sales Returns Report'}</option>
                <option value="purchase_returns">{locale === 'ar' ? 'تقرير مردودات المشتريات التفصيلي' : 'Purchase Returns Report'}</option>
                <option value="fixed_assets">{locale === 'ar' ? 'تقرير الأصول الثابتة والاهلاكات' : 'Fixed Assets Report'}</option>
                <option value="waste">{locale === 'ar' ? 'تقرير تالف ومفقودات المخزون' : 'Inventory Waste Report'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'تاريخ البداية' : 'Start Date'}
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#161b22] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'تاريخ النهاية' : 'End Date'}
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#161b22] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
              />
            </div>

            {/* Dynamic parameter filters based on report type */}
            <div className="flex items-end">
              {reportType === 'general_ledger' || reportType === 'expenses' ? (
                <div className="w-full text-start">
                  <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                    {locale === 'ar' ? 'فلترة بحساب معين' : 'Filter by Account'}
                  </label>
                  <select
                    value={accountCode}
                    onChange={(e) => setAccountCode(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[#30363d] bg-[#161b22] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                  >
                    <option value="">{locale === 'ar' ? '-- كل الحسابات --' : '-- All Accounts --'}</option>
                    {accounts.map(acc => (
                      <option key={acc.account_code} value={acc.account_code}>
                        {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                      </option>
                    ))}
                  </select>
                </div>
              ) : reportType === 'customer_statement' ? (
                <div className="w-full text-start">
                  <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                    {locale === 'ar' ? 'العميل' : 'Customer'}
                  </label>
                  <select
                    value={customerId}
                    required
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[#30363d] bg-[#161b22] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                  >
                    <option value="">{locale === 'ar' ? '-- اختر العميل --' : '-- Choose Customer --'}</option>
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>{c.code} - {c.name}</option>
                    ))}
                  </select>
                </div>
              ) : reportType === 'supplier_statement' ? (
                <div className="w-full text-start">
                  <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                    {locale === 'ar' ? 'المورد' : 'Supplier'}
                  </label>
                  <select
                    value={supplierId}
                    required
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[#30363d] bg-[#161b22] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                  >
                    <option value="">{locale === 'ar' ? '-- اختر المورد --' : '-- Choose Supplier --'}</option>
                    {suppliers.map(s => (
                      <option key={s.id} value={s.id}>{s.code} - {s.name}</option>
                    ))}
                  </select>
                </div>
              ) : reportType === 'stock_card' ? (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 w-full text-start">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                      {locale === 'ar' ? 'الصنف / المنتج' : 'Product / Item'} <span className="text-red-400">*</span>
                    </label>
                    <select
                      value={productId}
                      required
                      onChange={(e) => setProductId(e.target.value)}
                      className="w-full px-3 py-1.5 border border-[#30363d] bg-[#161b22] rounded-lg text-sm text-[#f0f6fc] focus:outline-none border-teal-500/40"
                    >
                      <option value="">{locale === 'ar' ? '-- اختر الصنف --' : '-- Choose Product --'}</option>
                      {productsList.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.code} - {locale === 'ar' ? p.name_ar : p.name_en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                      {locale === 'ar' ? 'نوع الحركة' : 'Movement Type'}
                    </label>
                    <select
                      value={movementTypeFilter}
                      onChange={(e) => setMovementTypeFilter(e.target.value)}
                      className="w-full px-3 py-1.5 border border-[#30363d] bg-[#161b22] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                    >
                      <option value="">{locale === 'ar' ? '-- الكل --' : '-- All --'}</option>
                      <option value="Purchase">{locale === 'ar' ? 'مشتريات' : 'Purchase'}</option>
                      <option value="Sale">{locale === 'ar' ? 'مبيعات' : 'Sale'}</option>
                      <option value="Sale Return">{locale === 'ar' ? 'مردودات مبيعات' : 'Sale Return'}</option>
                      <option value="Purchase Return">{locale === 'ar' ? 'مردودات مشتريات' : 'Purchase Return'}</option>
                      <option value="Adjustment In">{locale === 'ar' ? 'تسوية وارد' : 'Adjustment In'}</option>
                      <option value="Adjustment Out">{locale === 'ar' ? 'تسوية صادر (تعديل)' : 'Adjustment Out'}</option>
                      <option value="Opening Stock">{locale === 'ar' ? 'رصيد افتتاحي' : 'Opening Stock'}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                      {locale === 'ar' ? 'تصفية بعميل / مورد' : 'Filter by Partner'}
                    </label>
                    <select
                      value={customerId ? `C-${customerId}` : supplierId ? `S-${supplierId}` : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val.startsWith('C-')) {
                          setCustomerId(val.replace('C-', ''));
                          setSupplierId('');
                        } else if (val.startsWith('S-')) {
                          setSupplierId(val.replace('S-', ''));
                          setCustomerId('');
                        } else {
                          setCustomerId('');
                          setSupplierId('');
                        }
                      }}
                      className="w-full px-3 py-1.5 border border-[#30363d] bg-[#161b22] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                    >
                      <option value="">{locale === 'ar' ? '-- بدون فلترة --' : '-- No Partner Filter --'}</option>
                      <optgroup label={locale === 'ar' ? 'العملاء' : 'Customers'}>
                        {customers.map(c => (
                          <option key={`C-${c.id}`} value={`C-${c.id}`}>{c.name}</option>
                        ))}
                      </optgroup>
                      <optgroup label={locale === 'ar' ? 'الموردين' : 'Suppliers'}>
                        {suppliers.map(s => (
                          <option key={`S-${s.id}`} value={`S-${s.id}`}>{s.name}</option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                </div>
              ) : (
                <div className="text-[#8b949e] text-xs italic pb-2 text-start w-full">
                  {locale === 'ar' ? 'لا توجد فلاتر إضافية.' : 'No additional filters.'}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-[#30363d] pt-3">
            <button
              onClick={handleGenerateReport}
              disabled={loading}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer disabled:opacity-50"
            >
              <Play size={16} />
              <span>{loading ? t('loading') : (locale === 'ar' ? 'توليد التقرير' : 'Generate Report')}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2 no-print text-start">
            <AlertCircle size={14} className="flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Compiled Report View Sheet */}
        {reportData && (
          <div className="space-y-4 no-print text-start">
            {/* Action row */}
            <div className="flex items-center justify-between bg-[#0d1117] border border-[#30363d] p-3 rounded-xl no-print">
              <span className="text-xs text-[#8b949e]">
                {locale === 'ar' ? `عدد السجلات المعروضة: ${rowsToRender.length}` : `Records displayed: ${rowsToRender.length}`}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={handleGenerateReport}
                  disabled={loading}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#30363d] bg-[#161b22] hover:bg-[#21262d] text-xs text-[#8b949e] transition-all cursor-pointer"
                >
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                  <span>{locale === 'ar' ? 'تحديث' : 'Refresh'}</span>
                </button>
                <button
                  onClick={exportToExcel}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#30363d] bg-[#161b22] hover:bg-[#21262d] text-xs text-[#8b949e] transition-all cursor-pointer"
                >
                  <FileSpreadsheet size={14} className="text-emerald-400" />
                  <span>{t('exportExcel')}</span>
                </button>
                <button
                  onClick={() => setShowPreviewModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/20 text-xs text-teal-400 transition-all cursor-pointer"
                >
                  <Eye size={14} />
                  <span>{locale === 'ar' ? 'معاينة المطبوع' : 'Print Preview'}</span>
                </button>
                <button
                  onClick={() => {
                    logPrintAction('Export PDF');
                    window.print();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#30363d] bg-[#161b22] hover:bg-[#21262d] text-xs text-[#8b949e] transition-all cursor-pointer"
                >
                  <FileDown size={14} className="text-red-400" />
                  <span>{locale === 'ar' ? 'تصدير PDF' : 'Export PDF'}</span>
                </button>
                <button
                  onClick={() => {
                    logPrintAction('Print');
                    window.print();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#30363d] bg-[#161b22] hover:bg-[#21262d] text-xs text-[#8b949e] transition-all cursor-pointer"
                >
                  <Printer size={14} />
                  <span>{t('print')}</span>
                </button>
              </div>
            </div>

            {/* Compiled Screen Sheet Layout */}
            <div className="bg-[#161b22] border border-[#30363d] p-8 rounded-xl shadow-inner text-[#f0f6fc]">
              {/* Header titles */}
              <div className="text-center space-y-2 mb-8 border-b border-[#30363d] pb-6">
                <h1 className="text-2xl font-bold">
                  {locale === 'ar' ? reportData.titleAr : reportData.titleEn}
                </h1>
                <p className="text-xs text-[#8b949e]">
                  {locale === 'ar' ? `الفترة: من ${startDate} إلى ${endDate}` : `Period: From ${startDate} To ${endDate}`}
                </p>
              </div>

              {/* Product Stock Card Info Grid */}
              {reportType === 'stock_card' && reportData.summary?.productCode && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 mb-6 rounded-lg border border-[#30363d] bg-[#0d1117]/80 text-xs text-start">
                  <div>
                    <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'كود الصنف:' : 'Product Code:'}</span>
                    <span className="font-bold text-teal-400 font-mono text-sm">{reportData.summary.productCode}</span>
                  </div>
                  <div>
                    <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'اسم الصنف (عربي):' : 'Product Name (AR):'}</span>
                    <span className="font-semibold text-[#f0f6fc]">{reportData.summary.productNameAr}</span>
                  </div>
                  <div>
                    <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'اسم الصنف (إنجليزي):' : 'Product Name (EN):'}</span>
                    <span className="font-semibold text-[#f0f6fc]">{reportData.summary.productNameEn}</span>
                  </div>
                  <div>
                    <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'الوحدة الأساسية:' : 'Base Unit:'}</span>
                    <span className="font-medium text-[#f0f6fc]">{reportData.summary.baseUnit}</span>
                  </div>
                  <div>
                    <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'رصيد أول المدة:' : 'Opening Stock:'}</span>
                    <span className="font-mono font-bold text-teal-400">{reportData.summary.openingStock} {reportData.summary.baseUnit}</span>
                  </div>
                  <div>
                    <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'رصيد آخر المدة:' : 'Closing Stock:'}</span>
                    <span className="font-mono font-bold text-teal-400">{reportData.summary.closingStock} {reportData.summary.baseUnit}</span>
                  </div>
                </div>
              )}

              {/* General Ledger Account Info Grid */}
              {reportType === 'general_ledger' && reportData.summary?.account_code && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 mb-6 rounded-lg border border-[#30363d] bg-[#0d1117]/80 text-xs text-start">
                  <div>
                    <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'رمز الحساب:' : 'Account Code:'}</span>
                    <span className="font-bold text-teal-400 font-mono text-sm">{reportData.summary.account_code}</span>
                  </div>
                  <div>
                    <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'اسم الحساب (عربي):' : 'Account Name (AR):'}</span>
                    <span className="font-semibold text-[#f0f6fc]">{reportData.summary.name_ar}</span>
                  </div>
                  <div>
                    <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'اسم الحساب (إنجليزي):' : 'Account Name (EN):'}</span>
                    <span className="font-semibold text-[#f0f6fc]">{reportData.summary.name_en}</span>
                  </div>
                  <div>
                    <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'نوع الحساب:' : 'Account Type:'}</span>
                    <span className="font-medium text-[#f0f6fc]">{reportData.summary.account_type}</span>
                  </div>
                  <div>
                    <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'طبيعة الحساب:' : 'Account Nature:'}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                      reportData.summary.nature?.toLowerCase().includes('debit')
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-teal-500/10 text-teal-400 border-teal-500/20'
                    }`}>
                      {reportData.summary.nature}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'العملة:' : 'Currency:'}</span>
                    <span className="font-bold text-teal-400 font-mono uppercase">{reportData.summary.currency}</span>
                  </div>
                  <div>
                    <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'الرصيد الافتتاحي:' : 'Opening Balance:'}</span>
                    <span className="font-mono text-[#f0f6fc]">{reportData.summary.openingBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })} {reportData.summary.currency === 'ILS' ? '₪' : '$'}</span>
                  </div>
                  <div>
                    <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'الرصيد الختامي:' : 'Ending Balance:'}</span>
                    <span className="font-mono font-bold text-teal-400">{reportData.summary.endingBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })} {reportData.summary.currency === 'ILS' ? '₪' : '$'}</span>
                  </div>
                </div>
              )}

              {/* Table */}
              {rowsToRender.length === 0 ? (
                <p className="text-sm text-[#8b949e] italic text-center p-8">
                  {locale === 'ar' ? 'لا يوجد حركات متوفرة في هذه الفترة.' : 'No transaction logs found for this period.'}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-start">
                    <thead>
                      <tr className="bg-[#0d1117] border-b border-[#30363d] text-[#8b949e]">
                        {reportData.headers.map((h: any) => (
                          <th key={h.key} className="py-2 px-3 text-start font-semibold">
                            {locale === 'ar' ? h.labelAr : h.labelEn}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#21262d]">
                      {rowsToRender.map((row: any, idx: number) => (
                        <tr 
                          key={idx} 
                          className={`hover:bg-[#0d1117]/30 transition-all ${
                            row.is_header ? 'bg-[#0d1117] font-bold text-teal-400' : ''
                          } ${
                            row.is_opening_balance ? 'bg-teal-500/5 text-teal-300 font-semibold' : ''
                          }`}
                        >
                          {reportData.headers.map((h: any) => {
                            const val = row[h.key];
                            
                            // Custom rendering for linking journal entries
                            if (h.key === 'journal_id' && val !== '-' && !row.is_opening_balance) {
                              return (
                                <td key={h.key} className="py-2 px-3 font-mono">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedJvId(val)}
                                    className="text-teal-400 hover:underline hover:text-teal-300 font-bold focus:outline-none text-start cursor-pointer"
                                  >
                                    {val}
                                  </button>
                                </td>
                              );
                            }

                            // Custom rendering for linking stock card movement documents
                            if (reportType === 'stock_card' && h.key === 'ref_no' && val !== '-' && !row.is_opening_balance) {
                              return (
                                <td key={h.key} className="py-2 px-3 font-mono">
                                  <button
                                    type="button"
                                    onClick={() => handleViewDoc(val, row.movement_type)}
                                    className="text-teal-400 hover:underline hover:text-teal-300 font-bold focus:outline-none text-start cursor-pointer"
                                  >
                                    {val}
                                  </button>
                                </td>
                              );
                            }

                            return (
                              <td key={h.key} className="py-2 px-3 max-w-[200px] truncate">
                                {h.type === 'currency' ? (
                                  <span className="font-mono">{Number(val).toFixed(2)} ₪</span>
                                ) : h.type === 'number' && typeof val === 'number' ? (
                                  <span className="font-mono">{val.toFixed(2)}</span>
                                ) : (
                                  <span>{val}</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Totals Summary */}
              {reportData.summary && Object.keys(reportData.summary).length > 0 && (
                <div className="mt-8 border-t border-[#30363d] pt-6 flex justify-end">
                  <div className="bg-[#0d1117] border border-[#30363d] p-4 rounded-xl space-y-2 w-full max-w-sm text-start">
                    <h4 className="text-xs font-bold text-[#8b949e] uppercase tracking-wider mb-2">
                      {locale === 'ar' ? 'خلاصة التقرير المالي' : 'Financial Statement Summary'}
                    </h4>
                    {Object.entries(reportData.summary).map(([key, val]) => {
                      if (['productCode', 'productNameAr', 'productNameEn', 'baseUnit'].includes(key)) return null;
                      
                      const isQty = ['openingStock', 'totalQtyIn', 'totalQtyOut', 'closingStock'].includes(key);
                      return (
                        <div key={key} className="flex justify-between text-sm font-sans">
                          <span className="text-[#8b949e]">
                            {key === 'totalILS' ? (locale === 'ar' ? 'إجمالي المبالغ (ILS)' : 'Total (ILS)') :
                             key === 'totalCostValuation' ? (locale === 'ar' ? 'إجمالي قيمة المخزون' : 'Total Inventory Value') :
                             key === 'totalExpenses' ? (locale === 'ar' ? 'إجمالي المصاريف' : 'Total Expenses') :
                             key === 'netProfit' ? (locale === 'ar' ? 'صافي الربح' : 'Net Profit') :
                             key === 'openingBalance' ? (locale === 'ar' ? 'الرصيد الافتتاحي' : 'Opening Balance') :
                             key === 'endingBalance' ? (locale === 'ar' ? 'الرصيد الختامي' : 'Ending Balance') :
                             key === 'openingStock' ? (locale === 'ar' ? 'رصيد أول المدة (افتتاحي)' : 'Opening Stock') :
                             key === 'closingStock' ? (locale === 'ar' ? 'رصيد آخر المدة (ختامي)' : 'Closing Stock') :
                             key === 'totalQtyIn' ? (locale === 'ar' ? 'إجمالي الكميات الواردة' : 'Total Qty In') :
                             key === 'totalQtyOut' ? (locale === 'ar' ? 'إجمالي الكميات الصادرة' : 'Total Qty Out') :
                             key === 'totalCost' ? (locale === 'ar' ? 'إجمالي تكلفة الشراء' : 'Total Cost') :
                             key === 'totalDeprec' ? (locale === 'ar' ? 'إجمالي مجمع الاستهلاك' : 'Total Depreciation') :
                             key === 'totalNBV' ? (locale === 'ar' ? 'إجمالي القيمة الدفترية' : 'Total NBV') :
                             key === 'totalLossCount' ? (locale === 'ar' ? 'إجمالي الكميات التالفة' : 'Total Loss Qty') :
                             key === 'totalLossValuation' ? (locale === 'ar' ? 'إجمالي قيمة الخسائر' : 'Total Loss Value') : key}
                          </span>
                          <span className="font-mono font-bold text-[#f0f6fc]">
                            {isQty ? `${val} ${reportData.summary.baseUnit || ''}` : typeof val === 'number' ? `${val.toFixed(2)} ₪` : String(val)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* DETAIL VIEW MODAL (linked from ledger movements) */}
        {selectedJvId && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print">
            <div className="bg-[#161b22] border border-[#30363d] rounded-xl max-w-3xl w-full overflow-hidden shadow-2xl animate-scaleIn flex flex-col max-h-[90vh]">
              <div className="p-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
                <h3 className="text-md font-bold text-[#f0f6fc] flex items-center gap-2">
                  <ArrowRightLeft size={18} className="text-teal-400" />
                  <span>{locale === 'ar' ? `تفاصيل الحركة المحاسبية: ${selectedJvId}` : `Accounting JV Details: ${selectedJvId}`}</span>
                </h3>
                <button 
                  onClick={() => setSelectedJvId(null)}
                  className="text-[#8b949e] hover:text-[#f0f6fc] text-xl cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {loadingDetail || !detailedJv ? (
                  <div className="py-12 text-center text-[#8b949e] italic">{t('loading')}</div>
                ) : (
                  <div className="space-y-6 text-start">
                    
                    {/* Print Wrapper */}
                    <div ref={printModalRef} className="p-2 text-start">
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-[#0d1117]/80 p-4 rounded-xl border border-[#30363d] text-xs">
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'رقم السند:' : 'Voucher No:'}</span>
                          <span className="font-bold text-[#f0f6fc] font-mono">{detailedJv.journal_id}</span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'تاريخ السند:' : 'Posting Date:'}</span>
                          <span className="font-medium text-[#f0f6fc] font-mono">{detailedJv.entry_date.split(' ')[0]}</span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'المرجع والنوع:' : 'Ref & Type:'}</span>
                          <span className="font-medium text-[#f0f6fc]">
                            {detailedJv.ref_type} {detailedJv.ref_no ? `(${detailedJv.ref_no})` : ''}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'المحاسب المسؤول:' : 'Prepared By:'}</span>
                          <span className="font-medium text-teal-400">{detailedJv.authorized_operator}</span>
                        </div>
                      </div>

                      <div className="p-3 bg-[#0d1117]/40 rounded-lg border border-[#30363d] text-xs mt-4">
                        <span className="font-semibold text-[#8b949e] block mb-1">{locale === 'ar' ? 'البيان العام:' : 'General Description:'}</span>
                        <p className="text-[#f0f6fc] text-sm">{detailedJv.description}</p>
                      </div>

                      <div className="border border-[#30363d] rounded-lg overflow-hidden bg-[#0d1117] mt-4">
                        <table className="w-full text-xs">
                          <thead className="bg-[#161b22] text-[#8b949e] border-b border-[#30363d]">
                            <tr>
                              <th className="py-2 px-3 text-start w-32">{locale === 'ar' ? 'حساب مالي' : 'Account Code'}</th>
                              <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم الحساب' : 'Account Name'}</th>
                              <th className="py-2 px-3 text-right w-28">{locale === 'ar' ? 'مدين (+)' : 'Debit (+)'}</th>
                              <th className="py-2 px-3 text-right w-28">{locale === 'ar' ? 'دائن (-)' : 'Credit (-)'}</th>
                              <th className="py-2 px-3 text-start">{locale === 'ar' ? 'ملاحظات السطر' : 'Line Notes'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#21262d] text-start font-mono">
                            {detailedJv.lines.map((line) => (
                              <tr key={line.id} className="hover:bg-[#161b22]/30 transition-all">
                                <td className="p-2.5 text-start font-bold text-teal-400">{line.account_code}</td>
                                <td className="p-2.5 text-start font-sans text-[#f0f6fc]">
                                  {locale === 'ar' ? line.name_ar : line.name_en}
                                </td>
                                <td className="p-2.5 text-right font-bold text-emerald-400">
                                  {line.debit > 0 ? line.debit.toFixed(2) + ' ₪' : '-'}
                                </td>
                                <td className="p-2.5 text-right font-bold text-teal-400">
                                  {line.credit > 0 ? line.credit.toFixed(2) + ' ₪' : '-'}
                                </td>
                                <td className="p-2.5 text-start font-sans text-[#8b949e]">{line.notes || '-'}</td>
                              </tr>
                            ))}
                            
                            <tr className="bg-[#161b22] font-bold text-[#f0f6fc] border-t border-[#30363d]">
                              <td colSpan={2} className="p-3 text-start font-sans">
                                {locale === 'ar' ? 'الإجمالي المتوازن' : 'Total Balanced'}
                              </td>
                              <td className="p-3 text-right text-emerald-400">
                                {detailedJv.lines.reduce((sum, l) => sum + l.debit, 0).toFixed(2)} ₪
                              </td>
                              <td className="p-3 text-right text-teal-400">
                                {detailedJv.lines.reduce((sum, l) => sum + l.credit, 0).toFixed(2)} ₪
                              </td>
                              <td>&nbsp;</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      <div className="signatures hidden print:flex mt-12 justify-between text-black">
                        <div className="sig-box border-t border-dashed border-gray-400 pt-2 text-center w-[30%]">
                          {locale === 'ar' ? 'المحاسب المسؤول' : 'Prepared By'}
                        </div>
                        <div className="sig-box border-t border-dashed border-gray-400 pt-2 text-center w-[30%]">
                          {locale === 'ar' ? 'المدير المالي' : 'Checked By'}
                        </div>
                        <div className="sig-box border-t border-dashed border-gray-400 pt-2 text-center w-[30%]">
                          {locale === 'ar' ? 'المدير العام للمؤسسة' : 'Approved By'}
                        </div>
                      </div>
                    </div>

                  </div>
                )}
              </div>

              <div className="p-4 border-t border-[#30363d] flex items-center justify-between bg-[#161b22] no-print">
                <button
                  onClick={() => setSelectedJvId(null)}
                  className="px-4 py-2 border border-[#30363d] rounded-lg text-sm text-[#8b949e] hover:bg-[#21262d] transition-all cursor-pointer"
                >
                  {locale === 'ar' ? 'إغلاق' : 'Close'}
                </button>
                
                <div className="flex gap-2">
                  <button
                    onClick={handlePrintJv}
                    disabled={loadingDetail || !detailedJv}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Printer size={16} />
                    <span>{locale === 'ar' ? 'طباعة السند' : 'Print Voucher'}</span>
                  </button>
                  <button
                    onClick={handlePrintJv}
                    disabled={loadingDetail || !detailedJv}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#30363d] bg-[#161b22] hover:bg-[#21262d] text-sm text-[#8b949e] transition-all cursor-pointer disabled:opacity-50"
                  >
                    <FileDown size={16} />
                    <span>{locale === 'ar' ? 'حفظ PDF' : 'Save PDF'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* DOCUMENT VIEW MODAL (linked from stock card movements) */}
      {showDocModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print">
          <div className="bg-[#161b22] border border-[#30363d] rounded-xl max-w-3xl w-full overflow-hidden shadow-2xl animate-scaleIn flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
              <h3 className="text-md font-bold text-[#f0f6fc] flex items-center gap-2">
                <ArrowRightLeft size={18} className="text-teal-400" />
                <span>
                  {locale === 'ar' 
                    ? `مستند الحركة: ${selectedDoc?.invoice?.invoice_no || selectedDoc?.refNo || selectedDoc?.id || ''}` 
                    : `Source Document: ${selectedDoc?.invoice?.invoice_no || selectedDoc?.refNo || selectedDoc?.id || ''}`}
                </span>
              </h3>
              <button 
                onClick={() => { setShowDocModal(false); setSelectedDoc(null); }}
                className="text-[#8b949e] hover:text-[#f0f6fc] text-xl cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-start">
              {loadingDoc ? (
                <div className="py-12 text-center text-[#8b949e] italic">{t('loading')}</div>
              ) : !selectedDoc ? (
                <div className="py-12 text-center text-[#8b949e] italic">
                  {locale === 'ar' ? 'لم يتم العثور على المستند أو فشل تحميله' : 'Document not found or failed to load.'}
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Render invoice details (Sale or Purchase) */}
                  {(docType === 'Sale' || docType === 'Purchase') && selectedDoc.invoice && (
                    <div className="space-y-6">
                      {/* Summary Grid */}
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-[#0d1117]/80 p-4 rounded-xl border border-[#30363d] text-xs">
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'رقم الفاتورة:' : 'Invoice No:'}</span>
                          <span className="font-bold text-[#f0f6fc] font-mono">{selectedDoc.invoice.invoice_no}</span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'التاريخ:' : 'Invoice Date:'}</span>
                          <span className="font-medium text-[#f0f6fc] font-mono">{selectedDoc.invoice.invoice_date?.split(' ')[0]}</span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">
                            {docType === 'Sale' ? (locale === 'ar' ? 'العميل:' : 'Customer:') : (locale === 'ar' ? 'المورد:' : 'Supplier:')}
                          </span>
                          <span className="font-medium text-[#f0f6fc]">
                            {docType === 'Sale' ? selectedDoc.invoice.customer_name : selectedDoc.invoice.supplier_name}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'طريقة الدفع:' : 'Payment Type:'}</span>
                          <span className="font-medium text-teal-400">{selectedDoc.invoice.payment_type}</span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'العملة:' : 'Currency:'}</span>
                          <span className="font-medium text-[#f0f6fc] font-mono">{selectedDoc.invoice.currency} (Rate: {selectedDoc.invoice.exchange_rate})</span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'الموظف المسؤول:' : 'Prepared By:'}</span>
                          <span className="font-medium text-teal-400">{selectedDoc.invoice.created_by}</span>
                        </div>
                        {selectedDoc.invoice.notes && (
                          <div className="col-span-2">
                            <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'ملاحظات:' : 'Notes:'}</span>
                            <span className="text-[#f0f6fc]">{selectedDoc.invoice.notes}</span>
                          </div>
                        )}
                      </div>

                      {/* Items Table */}
                      <div className="border border-[#30363d] rounded-lg overflow-hidden bg-[#0d1117]">
                        <table className="w-full text-xs">
                          <thead className="bg-[#161b22] text-[#8b949e] border-b border-[#30363d]">
                            <tr>
                              <th className="py-2 px-3 text-start">{locale === 'ar' ? 'الرمز' : 'Code'}</th>
                              <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم البند' : 'Item Name'}</th>
                              <th className="py-2 px-3 text-center">{locale === 'ar' ? 'الكمية' : 'Qty'}</th>
                              <th className="py-2 px-3 text-right">{locale === 'ar' ? 'سعر الوحدة' : 'Unit Price'}</th>
                              <th className="py-2 px-3 text-right">{locale === 'ar' ? 'الإجمالي' : 'Total'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#21262d] text-start font-mono text-[#f0f6fc]">
                            {selectedDoc.items?.map((item: any, idx: number) => (
                              <tr key={idx} className="hover:bg-[#161b22]/30 transition-all">
                                <td className="p-2.5 font-bold text-teal-400">{item.code}</td>
                                <td className="p-2.5 font-sans">
                                  {locale === 'ar' ? (item.name_ar || item.name) : (item.name_en || item.name)}
                                </td>
                                <td className="p-2.5 text-center">{item.quantity} {item.unit_used || item.unitUsed}</td>
                                <td className="p-2.5 text-right">{(item.unit_price || item.unitPrice || 0).toFixed(2)}</td>
                                <td className="p-2.5 text-right font-bold text-teal-300">
                                  {((item.quantity || 0) * (item.unit_price || item.unitPrice || 0)).toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Totals Summary */}
                      <div className="flex justify-end">
                        <div className="bg-[#0d1117] border border-[#30363d] p-4 rounded-xl space-y-2 w-full max-w-xs text-xs">
                          <div className="flex justify-between">
                            <span className="text-[#8b949e]">{locale === 'ar' ? 'المجموع الفرعي:' : 'Subtotal:'}</span>
                            <span className="font-mono text-[#f0f6fc] font-bold">{(selectedDoc.invoice.subtotal || 0).toFixed(2)} {selectedDoc.invoice.currency === 'ILS' ? '₪' : '$'}</span>
                          </div>
                          {selectedDoc.invoice.discount > 0 && (
                            <div className="flex justify-between text-red-400">
                              <span>{locale === 'ar' ? 'الخصم:' : 'Discount:'}</span>
                              <span className="font-mono font-bold">-{(selectedDoc.invoice.discount || 0).toFixed(2)}</span>
                            </div>
                          )}
                          {selectedDoc.invoice.tax > 0 && (
                            <div className="flex justify-between">
                              <span className="text-[#8b949e]">{locale === 'ar' ? 'الضريبة:' : 'Tax:'}</span>
                              <span className="font-mono text-[#f0f6fc] font-bold">{(selectedDoc.invoice.tax || 0).toFixed(2)}</span>
                            </div>
                          )}
                          <div className="flex justify-between border-t border-[#30363d] pt-2 text-sm font-bold">
                            <span className="text-[#8b949e]">{locale === 'ar' ? 'الإجمالي الكلي:' : 'Grand Total:'}</span>
                            <span className="font-mono text-teal-400">{(selectedDoc.invoice.grand_total || 0).toFixed(2)} {selectedDoc.invoice.currency === 'ILS' ? '₪' : '$'}</span>
                          </div>
                          <div className="flex justify-between text-emerald-400">
                            <span>{locale === 'ar' ? 'المبلغ المدفوع:' : 'Paid Amount:'}</span>
                            <span className="font-mono">{(selectedDoc.invoice.paid_amount || 0).toFixed(2)}</span>
                          </div>
                          {selectedDoc.invoice.remaining_amount > 0 && (
                            <div className="flex justify-between text-amber-500 font-bold border-t border-dashed border-[#30363d] pt-1">
                              <span>{locale === 'ar' ? 'المتبقي (آجل):' : 'Remaining (Credit):'}</span>
                              <span className="font-mono">{(selectedDoc.invoice.remaining_amount || 0).toFixed(2)}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Render Waste Details */}
                  {docType === 'Waste' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 bg-[#0d1117]/80 p-4 rounded-xl border border-[#30363d] text-xs">
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'رقم المستند:' : 'Doc No:'}</span>
                          <span className="font-bold text-[#f0f6fc] font-mono">WST-{selectedDoc.id}</span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'تاريخ المعاملة:' : 'Transaction Date:'}</span>
                          <span className="font-medium text-[#f0f6fc] font-mono">{selectedDoc.transaction_date?.split(' ')[0]}</span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'سبب الإتلاف / الخسارة:' : 'Reason:'}</span>
                          <span className="font-medium text-red-400">{selectedDoc.reason}</span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'رمز الصنف التالف:' : 'Product Code:'}</span>
                          <span className="font-medium text-[#f0f6fc] font-mono">{selectedDoc.product_code}</span>
                        </div>
                        <div className="col-span-2">
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'اسم الصنف التالف:' : 'Product Name:'}</span>
                          <span className="font-medium text-[#f0f6fc]">
                            {locale === 'ar' ? selectedDoc.product_name_ar : selectedDoc.product_name_en}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'الكمية التالفة:' : 'Quantity Wasted:'}</span>
                          <span className="font-bold text-teal-400">{selectedDoc.quantity}</span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'تكلفة التالف (للوحدة):' : 'Unit Cost:'}</span>
                          <span className="font-mono">{(selectedDoc.cost_price || 0).toFixed(2)} ₪</span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'إجمالي الخسارة المادية:' : 'Total Value Wasted:'}</span>
                          <span className="font-mono font-bold text-red-400">{((selectedDoc.quantity || 0) * (selectedDoc.cost_price || 0)).toFixed(2)} ₪</span>
                        </div>
                        <div>
                          <span className="block text-[#8b949e] mb-1 font-semibold">{locale === 'ar' ? 'الموظف المسؤول:' : 'Prepared By:'}</span>
                          <span className="font-medium text-teal-400">{selectedDoc.created_by}</span>
                        </div>
                      </div>

                      {selectedDoc.notes && (
                        <div className="p-3 bg-[#0d1117]/40 rounded-lg border border-[#30363d] text-xs">
                          <span className="font-semibold text-[#8b949e] block mb-1">{locale === 'ar' ? 'تفاصيل / ملاحظات:' : 'Details / Notes:'}</span>
                          <p className="text-[#f0f6fc] text-sm">{selectedDoc.notes}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Render Other Details */}
                  {docType === 'Other' && (
                    <div className="p-6 bg-[#0d1117] rounded-xl border border-[#30363d] text-center">
                      <p className="text-[#f0f6fc]">
                        {locale === 'ar' 
                          ? `نوع حركة المخزون: ${selectedDoc.movementType} (${selectedDoc.refNo})` 
                          : `Stock Movement Type: ${selectedDoc.movementType} (${selectedDoc.refNo})`}
                      </p>
                      <p className="text-xs text-[#8b949e] mt-2">
                        {locale === 'ar' ? 'هذا المستند ليس فاتورة بيع أو شراء أو إتلاف.' : 'This document is not a sale, purchase, or waste invoice.'}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-[#30363d] flex justify-end bg-[#161b22] no-print">
              <button
                onClick={() => { setShowDocModal(false); setSelectedDoc(null); }}
                className="px-4 py-2 border border-[#30363d] rounded-lg text-sm text-[#8b949e] hover:bg-[#21262d] transition-all cursor-pointer"
              >
                {locale === 'ar' ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden Print View Container (only visible when printing) */}
      {reportData && (
        <div className="hidden print:block w-full">
          {renderReportDocument(true)}
        </div>
      )}

      {/* On-Screen Print Preview Modal */}
      {showPreviewModal && reportData && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto no-print">
          <div className="bg-[#161b22] border border-[#30363d] rounded-xl max-w-4xl w-full shadow-2xl animate-scaleIn flex flex-col my-8">
            <div className="p-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
              <h3 className="text-md font-bold text-[#f0f6fc] flex items-center gap-2">
                <Eye size={18} className="text-teal-400" />
                <span>{locale === 'ar' ? 'معاينة ترويسة وهندسة المطبوعات للتقرير' : 'Report Layout Print Preview'}</span>
              </h3>
              <button 
                onClick={() => setShowPreviewModal(false)}
                className="text-[#8b949e] hover:text-[#f0f6fc] text-xl cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1 max-h-[70vh] bg-[#0d1117]/30">
              {renderReportDocument(false)}
            </div>

            <div className="p-4 border-t border-[#30363d] flex justify-end gap-3 bg-[#0d1117] no-print">
              <button
                onClick={() => setShowPreviewModal(false)}
                className="px-4 py-2 rounded-lg border border-[#30363d] text-sm text-[#8b949e] hover:bg-[#21262d] transition-all cursor-pointer"
              >
                {locale === 'ar' ? 'إغلاق المعاينة' : 'Close Preview'}
              </button>
              <button
                onClick={() => {
                  setShowPreviewModal(false);
                  logPrintAction('Print');
                  setTimeout(() => window.print(), 100);
                }}
                className="px-6 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer flex items-center gap-1"
              >
                <Printer size={16} />
                <span>{locale === 'ar' ? 'طباعة المستند' : 'Print Document'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
