'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import { 
  CreditCard, Calculator, FileText, CheckCircle, AlertCircle, 
  Eye, Printer, RefreshCw, Save, ArrowLeftRight, Check, X 
} from 'lucide-react';

interface PayrollRun {
  id: number;
  period_name: string;
  run_date: string;
  total_basic: number;
  total_allowances: number;
  total_deductions: number;
  total_net: number;
  status: 'Draft' | 'Approved';
  created_at: string;
}

interface PayrollItem {
  employeeId: number;
  employeeCode: string;
  nameAr: string;
  nameEn: string;
  position?: string;
  department?: string;
  basicSalary: number;
  allowances: number;
  overtime: number;
  bonuses: number;
  advancesDeducted: number;
  otherDeductions: number;
  netSalary: number;
}

export default function PayrollManager() {
  const { locale, t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'run' | 'archives'>('archives');

  // Lists
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [draftItems, setDraftItems] = useState<PayrollItem[]>([]);
  
  // Form fields
  const [periodName, setPeriodName] = useState('');
  const [runDate, setRunDate] = useState(new Date().toISOString().split('T')[0]);
  const [editingRunId, setEditingRunId] = useState<number | null>(null);

  // View Archive details state
  const [selectedRun, setSelectedRun] = useState<PayrollRun | null>(null);
  const [archiveItems, setArchiveItems] = useState<any[]>([]);

  // Loading & Alerts
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Branding & Session States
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
      console.error('Error fetching settings/user in payroll-manager:', err);
    }
  };

  const logPrintAction = async (actionType: 'Print' | 'Export PDF') => {
    try {
      await fetch('/api/print-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentType: 'Payroll Sheet',
          documentNumber: selectedRun?.period_name || 'Run',
          actionType,
        }),
      });
    } catch (err) {
      console.error('Failed to log print action:', err);
    }
  };

  useEffect(() => {
    fetchPayrollRuns();
    fetchSettingsAndUser();
    // Default period name is current Year-Month
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    setPeriodName(`${d.getFullYear()}-${mm}`);
  }, []);

  const fetchPayrollRuns = async () => {
    try {
      const res = await fetch('/api/payroll');
      const data = await res.json();
      if (res.ok) setRuns(data.payrollRuns || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleGenerateDraft = async () => {
    if (!periodName) {
      setError(locale === 'ar' ? 'يرجى إدخال اسم الفترة الوظيفية للراتب' : 'Please input payroll period name');
      return;
    }
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const res = await fetch('/api/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate',
          periodName
        })
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.message || 'Error generating draft');
      
      if (data.items.length === 0) {
        setError(locale === 'ar' ? 'لم يتم العثور على أي موظف نشط لتوليد راتبه' : 'No active employees found to process');
        setDraftItems([]);
      } else {
        setDraftItems(data.items);
        setSuccess(locale === 'ar' ? 'تم توليد مسودة مسير الرواتب. يمكنك تعديل الإضافي والخصومات يدوياً' : 'Draft payroll generated. You can adjust overtime, bonuses, and deductions.');
      }
    } catch (err: any) {
      setError(err.message || 'Error generating draft');
    } finally {
      setLoading(false);
    }
  };

  const handleDraftItemChange = (index: number, field: keyof PayrollItem, val: number) => {
    setDraftItems(prev => prev.map((item, idx) => {
      if (idx !== index) return item;

      const updated = { ...item, [field]: val };
      
      // Calculate net salary dynamically:
      // net = basic + allowances + overtime + bonuses - advancesDeducted - otherDeductions
      const gross = updated.basicSalary + updated.allowances + (updated.overtime || 0) + (updated.bonuses || 0);
      const deductions = (updated.advancesDeducted || 0) + (updated.otherDeductions || 0);
      updated.netSalary = Math.max(0, gross - deductions);

      return updated;
    }));
  };

  const handleEditDraft = async (runId: number) => {
    try {
      const res = await fetch(`/api/payroll?id=${runId}`);
      const data = await res.json();
      if (res.ok) {
        const run = data.payrollRun;
        setEditingRunId(run.id);
        setPeriodName(run.period_name);
        setRunDate(run.run_date.split(' ')[0]);
        
        const mappedItems = (data.items || []).map((item: any) => ({
          employeeId: item.employee_id,
          employeeCode: item.employee_code,
          nameAr: item.name_ar,
          nameEn: item.name_en,
          position: item.position,
          department: item.department,
          basicSalary: item.basic_salary,
          allowances: item.allowances,
          overtime: item.overtime,
          bonuses: item.bonuses,
          advancesDeducted: item.advances_deducted,
          otherDeductions: item.other_deductions,
          netSalary: item.net_salary
        }));
        
        setDraftItems(mappedItems);
        setActiveTab('run');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveDraft = async () => {
    if (draftItems.length === 0) return;
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const method = editingRunId ? 'PUT' : 'POST';
      const payload: any = {
        periodName,
        runDate,
        items: draftItems
      };
      if (editingRunId) {
        payload.id = editingRunId;
      } else {
        payload.action = 'save';
      }

      const res = await fetch('/api/payroll', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.message || 'Error saving payroll draft');

      setSuccess(editingRunId 
        ? (locale === 'ar' ? 'تم تعديل وحفظ مسودة الرواتب بنجاح' : 'Payroll draft updated successfully')
        : (locale === 'ar' ? 'تم حفظ مسودة الرواتب بنجاح' : 'Payroll draft saved successfully'));
      
      setDraftItems([]);
      setEditingRunId(null);
      fetchPayrollRuns();
      setActiveTab('archives');
    } catch (err: any) {
      setError(err.message || 'Error saving draft');
    } finally {
      setLoading(false);
    }
  };

  const handleApprovePayroll = async (runId: number) => {
    if (!confirm(locale === 'ar' ? 'هل أنت متأكد من اعتماد هذا المسير وترحيل القيود المحاسبية وتصفية السلف؟' : 'Are you sure you want to approve this payroll, post double-entry JVs, and settle advance balances?')) return;
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const res = await fetch('/api/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          payrollRunId: runId
        })
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.message || 'Error approving payroll');

      setSuccess(locale === 'ar' ? `تم اعتماد الرواتب وترحيل القيود بالقيد: ${data.journalId}` : `Payroll approved. Double-entry JV posted: ${data.journalId}`);
      fetchPayrollRuns();
      if (selectedRun && selectedRun.id === runId) {
        handleViewArchive(runId);
      }
    } catch (err: any) {
      setError(err.message || 'Error approving payroll');
    } finally {
      setLoading(false);
    }
  };

  const handleViewArchive = async (runId: number) => {
    try {
      const res = await fetch(`/api/payroll?id=${runId}`);
      const data = await res.json();
      if (res.ok) {
        setSelectedRun(data.payrollRun);
        setArchiveItems(data.items || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handlePrint = () => {
    logPrintAction('Print');
    window.print();
  };

  return (
    <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start print:border-none print:bg-white print:text-black print:p-0">
      {/* Title Header */}
      <div className="border-b border-[var(--border-base)] pb-4 flex items-center justify-between print:hidden">
        <div className="flex items-center gap-2">
          <CreditCard className="text-teal-400" size={24} />
          <div>
            <h2 className="text-xl font-bold text-[var(--text-bright)]">
              {locale === 'ar' ? 'مسيرات وجدول الرواتب والأجور' : 'Payroll & Salary Sheets'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {locale === 'ar' 
                ? 'توليد الرواتب الشهرية، احتساب الإضافي والحوافز، تصفية السلف المستحقة تلقائياً وترحيل القيود للدفتر العام' 
                : 'Process monthly payroll runs, manage allowances, automatically settle advances, and post double-entry journals'}
            </p>
          </div>
        </div>

        {/* Action tab triggers */}
        <div className="flex gap-2">
          <button
            onClick={() => { setActiveTab('run'); setSelectedRun(null); setEditingRunId(null); setDraftItems([]); }}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
              activeTab === 'run' && !selectedRun ? 'bg-teal-400 text-[#0d1117]' : 'border border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--text-bright)]'
            }`}
          >
            <Calculator size={14} />
            {locale === 'ar' ? 'توليد رواتب جديدة' : 'Run New Payroll'}
          </button>
          <button
            onClick={() => { setActiveTab('archives'); setSelectedRun(null); }}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
              activeTab === 'archives' && !selectedRun ? 'bg-teal-400 text-[#0d1117]' : 'border border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--text-bright)]'
            }`}
          >
            <FileText size={14} />
            {locale === 'ar' ? 'سجل الرواتب المؤرشفة' : 'Payroll Archives'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2 print:hidden animate-pulse">
          <AlertCircle size={14} className="flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2 print:hidden">
          <CheckCircle size={14} className="flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Detail Archive view */}
      {selectedRun ? (
        <>
          <div className="space-y-6 print:hidden">
            <div className="flex justify-between items-center border-b border-[var(--border-base)] pb-4">
              <div>
                <h3 className="text-lg font-bold text-[var(--text-bright)]">
                  {locale === 'ar' ? `كشف رواتب الفترة: ${selectedRun.period_name}` : `Payroll Sheet for: ${selectedRun.period_name}`}
                </h3>
                <p className="text-xs text-[var(--text-muted)] font-mono mt-1">
                  {locale === 'ar' ? 'تاريخ التشغيل: ' : 'Run Date: '} {selectedRun.run_date}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                  selectedRun.status === 'Approved' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'
                }`}>
                  {selectedRun.status}
                </span>
                {selectedRun.status === 'Draft' && (
                  <button
                    onClick={() => handleApprovePayroll(selectedRun.id)}
                    className="px-3 py-1 bg-emerald-500 hover:bg-emerald-400 text-white rounded text-xs font-semibold cursor-pointer"
                  >
                    {locale === 'ar' ? 'اعتماد وترحيل اليومية' : 'Approve & Post JV'}
                  </button>
                )}
                <button
                  onClick={handlePrint}
                  className="px-3 py-1 border border-[var(--border-base)] hover:border-[var(--text-muted)] bg-[var(--bg-base)] text-[var(--text-bright)] rounded text-xs font-semibold cursor-pointer flex items-center gap-1"
                >
                  <Printer size={13} />
                  {locale === 'ar' ? 'طباعة الكشف' : 'Print Sheet'}
                </button>
                <button
                  onClick={() => setSelectedRun(null)}
                  className="px-3 py-1 border border-[var(--border-base)] hover:border-[var(--text-muted)] bg-[var(--bg-base)] text-[var(--text-bright)] rounded text-xs font-semibold cursor-pointer"
                >
                  {locale === 'ar' ? 'إغلاق' : 'Close'}
                </button>
              </div>
            </div>

            {/* Details Table */}
            <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
              <table className="w-full text-[11px] text-start">
                <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                  <tr>
                    <th className="py-2 px-3 text-start">{locale === 'ar' ? 'كود' : 'Code'}</th>
                    <th className="py-2 px-3 text-start">{locale === 'ar' ? 'الموظف' : 'Employee'}</th>
                    <th className="py-2 px-3 text-end">{locale === 'ar' ? 'الأساسي' : 'Basic'}</th>
                    <th className="py-2 px-3 text-end">{locale === 'ar' ? 'البدلات' : 'Allowances'}</th>
                    <th className="py-2 px-3 text-end">{locale === 'ar' ? 'الإضافي' : 'Overtime'}</th>
                    <th className="py-2 px-3 text-end">{locale === 'ar' ? 'مكافآت' : 'Bonuses'}</th>
                    <th className="py-2 px-3 text-end">{locale === 'ar' ? 'خصم سلف' : 'Advances'}</th>
                    <th className="py-2 px-3 text-end">{locale === 'ar' ? 'خصومات' : 'Deductions'}</th>
                    <th className="py-2 px-3 text-end font-bold">{locale === 'ar' ? 'صافي المستحق' : 'Net Salary'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#21262d]">
                  {archiveItems.map(item => (
                    <tr key={item.id} className="hover:bg-[var(--bg-surface)]/30">
                      <td className="p-2 font-mono text-[var(--text-muted)]">{item.employee_code}</td>
                      <td className="p-2 font-bold text-[var(--text-bright)]">
                        {locale === 'ar' ? item.name_ar : item.name_en}
                        <span className="block text-[9px] text-[var(--text-muted)] font-normal">{item.position || '-'} ({item.department || '-'})</span>
                      </td>
                      <td className="p-2 text-end font-mono">{Number(item.basic_salary || 0).toFixed(2)} ₪</td>
                      <td className="p-2 text-end font-mono text-emerald-400">+{Number(item.allowances || 0).toFixed(2)} ₪</td>
                      <td className="p-2 text-end font-mono text-emerald-400">+{Number(item.overtime || 0).toFixed(2)} ₪</td>
                      <td className="p-2 text-end font-mono text-emerald-400">+{Number(item.bonuses || 0).toFixed(2)} ₪</td>
                      <td className="p-2 text-end font-mono text-red-400">-{Number(item.advances_deducted || 0).toFixed(2)} ₪</td>
                      <td className="p-2 text-end font-mono text-red-400">-{Number(item.other_deductions || 0).toFixed(2)} ₪</td>
                      <td className="p-2 text-end font-mono font-bold text-teal-400">{Number(item.net_salary || 0).toFixed(2)} ₪</td>
                    </tr>
                  ))}
                  {/* Total row */}
                  <tr className="bg-[var(--bg-surface)]/60 font-bold border-t-2 border-[var(--border-base)]">
                    <td colSpan={2} className="p-2 text-start">{locale === 'ar' ? 'المجموع الإجمالي' : 'Grand Totals'}</td>
                    <td className="p-2 text-end font-mono">{Number(selectedRun.total_basic || 0).toFixed(2)} ₪</td>
                    <td className="p-2 text-end font-mono text-emerald-400" colSpan={3}>+{Number(selectedRun.total_allowances || 0).toFixed(2)} ₪</td>
                    <td className="p-2 text-end font-mono text-red-400" colSpan={2}>-{Number(selectedRun.total_deductions || 0).toFixed(2)} ₪</td>
                    <td className="p-2 text-end font-mono text-teal-400">{Number(selectedRun.total_net || 0).toFixed(2)} ₪</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Clean A4 Print layout */}
          <div className="hidden print:block w-full text-black bg-white relative p-4 font-sans leading-relaxed text-start">
            {settings['Print Show Watermark'] === 'Yes' && settings['Report Watermark'] && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0" style={{ opacity: Number(settings['Print Watermark Opacity']) || 0.15 }}>
                <img src={settings['Report Watermark']} alt="Watermark" className="w-[300px] h-[300px] object-contain" />
              </div>
            )}
            <div className="relative z-10 flex flex-col justify-between space-y-6">
              {/* Print Header */}
              <div className="border-b-2 border-gray-800 pb-4">
                {(settings['Print Header Layout'] || 'Standard') === 'Standard' && (
                  <div className="flex justify-between items-start gap-4 text-[10px] text-gray-900">
                    <div className="text-start space-y-0.5">
                      {settings['Company Name Arabic'] && <h2 className="text-sm font-bold">{settings['Company Name Arabic']}</h2>}
                      {settings['Company Address Arabic'] && <p>{settings['Company Address Arabic']}</p>}
                      {settings['Company Phone'] && <p>تلفون: {settings['Company Phone']}</p>}
                      {settings['Company Tax Number'] && <p>الرقم الضريبي: {settings['Company Tax Number']}</p>}
                    </div>
                    {settings['Print Show Logo'] === 'Yes' && settings['Company Logo'] && (
                      <div className="flex-shrink-0 flex items-center justify-center h-16 w-20">
                        <img src={settings['Company Logo']} alt="Company Logo" className="max-h-full max-w-full object-contain" />
                      </div>
                    )}
                    <div className="text-end space-y-0.5">
                      {settings['Company Name English'] && <h2 className="text-sm font-bold">{settings['Company Name English']}</h2>}
                      {settings['Company Address English'] && <p>{settings['Company Address English']}</p>}
                      {settings['Company Mobile'] && <p>Mobile: {settings['Company Mobile']}</p>}
                      {settings['Company Email'] && <p>Email: {settings['Company Email']}</p>}
                    </div>
                  </div>
                )}
              </div>

              {/* Title & Period */}
              <div className="text-center space-y-1 mb-4 border-b border-gray-200 pb-4">
                <h1 className="text-xl font-bold text-gray-900">
                  {locale === 'ar' ? `كشف رواتب الفترة: ${selectedRun.period_name}` : `Payroll Sheet for: ${selectedRun.period_name}`}
                </h1>
                <p className="text-xs text-gray-600 font-mono">
                  {locale === 'ar' ? 'تاريخ التشغيل: ' : 'Run Date: '} {selectedRun.run_date}
                </p>
              </div>

              {/* Table */}
              <div className="border border-black overflow-hidden bg-white">
                <table className="w-full text-[10px] text-start text-black">
                  <thead className="bg-gray-100 text-black border-b border-black">
                    <tr>
                      <th className="py-2 px-2 text-start font-bold border-r border-black">{locale === 'ar' ? 'كود' : 'Code'}</th>
                      <th className="py-2 px-2 text-start font-bold border-r border-black">{locale === 'ar' ? 'الموظف' : 'Employee'}</th>
                      <th className="py-2 px-2 text-end font-bold border-r border-black">{locale === 'ar' ? 'الأساسي' : 'Basic'}</th>
                      <th className="py-2 px-2 text-end font-bold border-r border-black">{locale === 'ar' ? 'البدلات' : 'Allowances'}</th>
                      <th className="py-2 px-2 text-end font-bold border-r border-black">{locale === 'ar' ? 'الإضافي' : 'Overtime'}</th>
                      <th className="py-2 px-2 text-end font-bold border-r border-black">{locale === 'ar' ? 'مكافآت' : 'Bonuses'}</th>
                      <th className="py-2 px-2 text-end font-bold border-r border-black">{locale === 'ar' ? 'خصم سلف' : 'Advances'}</th>
                      <th className="py-2 px-2 text-end font-bold border-r border-black">{locale === 'ar' ? 'خصومات' : 'Deductions'}</th>
                      <th className="py-2 px-2 text-end font-bold">{locale === 'ar' ? 'صافي المستحق' : 'Net Salary'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black">
                    {archiveItems.map(item => (
                      <tr key={item.id} className="divide-x divide-black">
                        <td className="p-1.5 font-mono border-r border-black">{item.employee_code}</td>
                        <td className="p-1.5 font-bold border-r border-black">
                          {locale === 'ar' ? item.name_ar : item.name_en}
                          <span className="block text-[8px] text-gray-600 font-normal">{item.position || '-'} ({item.department || '-'})</span>
                        </td>
                        <td className="p-1.5 text-end font-mono border-r border-black">{Number(item.basic_salary || 0).toFixed(2)} ₪</td>
                        <td className="p-1.5 text-end font-mono border-r border-black">+{Number(item.allowances || 0).toFixed(2)} ₪</td>
                        <td className="p-1.5 text-end font-mono border-r border-black">+{Number(item.overtime || 0).toFixed(2)} ₪</td>
                        <td className="p-1.5 text-end font-mono border-r border-black">+{Number(item.bonuses || 0).toFixed(2)} ₪</td>
                        <td className="p-1.5 text-end font-mono border-r border-black">-{Number(item.advances_deducted || 0).toFixed(2)} ₪</td>
                        <td className="p-1.5 text-end font-mono border-r border-black">-{Number(item.other_deductions || 0).toFixed(2)} ₪</td>
                        <td className="p-1.5 text-end font-mono font-bold">{Number(item.net_salary || 0).toFixed(2)} ₪</td>
                      </tr>
                    ))}
                    {/* Total row */}
                    <tr className="bg-gray-50 font-bold border-t border-black">
                      <td colSpan={2} className="p-1.5 text-start border-r border-black">{locale === 'ar' ? 'المجموع الإجمالي' : 'Grand Totals'}</td>
                      <td className="p-1.5 text-end font-mono border-r border-black">{Number(selectedRun.total_basic || 0).toFixed(2)} ₪</td>
                      <td className="p-1.5 text-end font-mono border-r border-black" colSpan={3}>+{Number(selectedRun.total_allowances || 0).toFixed(2)} ₪</td>
                      <td className="p-1.5 text-end font-mono border-r border-black" colSpan={2}>-{Number(selectedRun.total_deductions || 0).toFixed(2)} ₪</td>
                      <td className="p-1.5 text-end font-mono">{Number(selectedRun.total_net || 0).toFixed(2)} ₪</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Signatures */}
              {settings['Print Show Signature Area'] !== 'No' && (
                <div className="flex justify-between items-center mt-12 mb-8 text-[10px] font-bold text-gray-800">
                  <div className="w-[30%] text-center">
                    <div className="border-t border-dashed border-gray-400 pt-1">
                      {locale === 'ar' ? 'المدير العام' : 'General Manager'}
                    </div>
                  </div>
                  <div className="w-[30%] text-center">
                    <div className="border-t border-dashed border-gray-400 pt-1">
                      {locale === 'ar' ? 'المحاسب المسؤول' : 'Authorized Accountant'}
                    </div>
                  </div>
                </div>
              )}

              {/* Print Footer Meta */}
              <div className="border-t border-gray-300 pt-2 flex justify-between text-[9px] text-gray-500 font-mono">
                {settings['Print Show Printed By'] !== 'No' && (
                  <span>
                    {locale === 'ar' 
                      ? `المستخرج: ${user ? `${user.username} (${user.fullname})` : 'نظام ERP'}` 
                      : `Printed by: ${user ? `${user.username} (${user.fullname})` : 'ERP System'}`}
                  </span>
                )}
                {settings['Print Show Date'] !== 'No' && (
                  <span>
                    {locale === 'ar' 
                      ? `تاريخ وقت الطباعة: ${new Date().toLocaleString(locale, { numberingSystem: 'latn' })}` 
                      : `Printed on: ${new Date().toLocaleString(locale, { numberingSystem: 'latn' })}`}
                  </span>
                )}
                {settings['Print Show Page Numbers'] !== 'No' && (
                  <span>
                    {locale === 'ar' ? 'صفحة 1 من 1' : 'Page 1 of 1'}
                  </span>
                )}
              </div>
            </div>
          </div>
        </>
      ) : activeTab === 'run' ? (
        /* Run Payroll tab work space */
        <div className="space-y-6">
          <div className="border border-[var(--border-base)] bg-[var(--bg-base)] p-5 rounded-xl space-y-4">
            <h3 className="text-sm font-bold text-teal-400 border-b border-[var(--border-base)] pb-2">
              {locale === 'ar' ? 'محددات فترة الراتب والأجور' : 'Payroll Period Selector'}
            </h3>
            
            <div className="grid grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'فترة الراتب (YYYY-MM)' : 'Payroll Period (YYYY-MM)'}</label>
                <input
                  type="text"
                  required
                  value={periodName}
                  onChange={(e) => setPeriodName(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none focus:ring-2 focus:ring-teal-500"
                  placeholder="e.g. 2026-06"
                />
              </div>

              <div>
                <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'تاريخ الترحيل والتشغيل' : 'Run/Posting Date'}</label>
                <input
                  type="date"
                  required
                  value={runDate}
                  onChange={(e) => setRunDate(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={handleGenerateDraft}
                  disabled={loading}
                  className="w-full px-4 py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg text-xs font-bold cursor-pointer transition-all disabled:opacity-50"
                >
                  {loading ? t('loading') : (locale === 'ar' ? 'توليد الرواتب' : 'Generate Sheets')}
                </button>
              </div>
            </div>
          </div>

          {draftItems.length > 0 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <h4 className="text-sm font-bold text-teal-400 border-b border-[var(--border-base)] pb-1">
                {locale === 'ar' ? 'تعديل مسير الرواتب المولد' : 'Salary Adjustments Sheet'}
              </h4>

              <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)] overflow-x-auto">
                <table className="w-full text-xs text-start min-w-[800px]">
                  <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'الموظف' : 'Employee'}</th>
                      <th className="py-2.5 px-3 text-end">{locale === 'ar' ? 'الأساسي' : 'Basic'}</th>
                      <th className="py-2.5 px-3 text-end">{locale === 'ar' ? 'البدلات' : 'Allowances'}</th>
                      <th className="py-2.5 px-3 text-end w-20">{locale === 'ar' ? 'إضافي' : 'Overtime'}</th>
                      <th className="py-2.5 px-3 text-end w-20">{locale === 'ar' ? 'مكافآت' : 'Bonuses'}</th>
                      <th className="py-2.5 px-3 text-end w-24">{locale === 'ar' ? 'خصم سلف' : 'Advances'}</th>
                      <th className="py-2.5 px-3 text-end w-20">{locale === 'ar' ? 'خصومات' : 'Deductions'}</th>
                      <th className="py-2.5 px-3 text-end font-bold">{locale === 'ar' ? 'صافي الراتب' : 'Net Salary'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#21262d]">
                    {draftItems.map((item, index) => (
                      <tr key={item.employeeId} className="hover:bg-[var(--bg-surface)]/30">
                        <td className="p-3">
                          <span className="font-bold text-[var(--text-bright)]">{locale === 'ar' ? item.nameAr : item.nameEn}</span>
                          <span className="block text-[10px] text-[var(--text-muted)] font-mono">{item.employeeCode}</span>
                        </td>
                        <td className="p-3 text-end font-mono text-[var(--text-bright)]">{Number(item.basicSalary || 0).toFixed(2)} ₪</td>
                        <td className="p-3 text-end font-mono text-emerald-400">+{Number(item.allowances || 0).toFixed(2)} ₪</td>
                        
                        {/* Overtime input */}
                        <td className="p-2 text-end">
                          <input
                            type="number"
                            step="0.01"
                            value={item.overtime || ''}
                            onChange={(e) => handleDraftItemChange(index, 'overtime', Number(e.target.value) || 0)}
                            className="w-full px-2 py-1 text-center font-mono border border-[var(--border-base)] bg-[var(--bg-surface)] text-[var(--text-bright)] rounded"
                            placeholder="0.0"
                          />
                        </td>

                        {/* Bonuses input */}
                        <td className="p-2 text-end">
                          <input
                            type="number"
                            step="0.01"
                            value={item.bonuses || ''}
                            onChange={(e) => handleDraftItemChange(index, 'bonuses', Number(e.target.value) || 0)}
                            className="w-full px-2 py-1 text-center font-mono border border-[var(--border-base)] bg-[var(--bg-surface)] text-[var(--text-bright)] rounded"
                            placeholder="0.0"
                          />
                        </td>

                        {/* Advances Deducted input */}
                        <td className="p-2 text-end">
                          <input
                            type="number"
                            step="0.01"
                            value={item.advancesDeducted || ''}
                            onChange={(e) => handleDraftItemChange(index, 'advancesDeducted', Number(e.target.value) || 0)}
                            className="w-full px-2 py-1 text-center font-mono border border-[var(--border-base)] bg-[var(--bg-surface)] text-[var(--text-bright)] rounded text-red-400"
                            placeholder="0.0"
                          />
                        </td>

                        {/* Other Deductions input */}
                        <td className="p-2 text-end">
                          <input
                            type="number"
                            step="0.01"
                            value={item.otherDeductions || ''}
                            onChange={(e) => handleDraftItemChange(index, 'otherDeductions', Number(e.target.value) || 0)}
                            className="w-full px-2 py-1 text-center font-mono border border-[var(--border-base)] bg-[var(--bg-surface)] text-[var(--text-bright)] rounded text-red-400"
                            placeholder="0.0"
                          />
                        </td>

                        <td className="p-3 text-end font-mono font-bold text-teal-400">{Number(item.netSalary || 0).toFixed(2)} ₪</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Action Save Draft buttons */}
              <div className="flex justify-end gap-2 bg-[var(--bg-base)] p-4 rounded-xl border border-[var(--border-base)]">
                <button
                  type="button"
                  onClick={() => setDraftItems([])}
                  className="px-4 py-2 border border-[var(--border-base)] hover:border-[var(--text-muted)] bg-[var(--bg-base)] text-[var(--text-bright)] rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {locale === 'ar' ? 'إلغاء المسودة' : 'Discard Draft'}
                </button>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={loading}
                  className="px-5 py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1 transition-all disabled:opacity-50"
                >
                  <Save size={13} />
                  {loading ? t('loading') : (locale === 'ar' ? 'حفظ كمسودة' : 'Save Draft Run')}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Archives logs list workspace */
        <div className="space-y-4">
          <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
            <table className="w-full text-xs text-start">
              <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'الفترة' : 'Period'}</th>
                  <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'تاريخ التشغيل' : 'Run Date'}</th>
                  <th className="py-2.5 px-3 text-end">{locale === 'ar' ? 'الرواتب الأساسية' : 'Total Basic'}</th>
                  <th className="py-2.5 px-3 text-end">{locale === 'ar' ? 'الإضافات والبدلات' : 'Total Allowances'}</th>
                  <th className="py-2.5 px-3 text-end">{locale === 'ar' ? 'الخصومات والسلف' : 'Total Deductions'}</th>
                  <th className="py-2.5 px-3 text-end font-bold">{locale === 'ar' ? 'صافي الأجور' : 'Total Net Paid'}</th>
                  <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'إجراءات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d]">
                {runs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-[var(--text-muted)]">
                      {locale === 'ar' ? 'لا يوجد سجل رواتب مؤرشف حالياً' : 'No payroll runs archived yet'}
                    </td>
                  </tr>
                ) : (
                  runs.map(run => (
                    <tr key={run.id} className="hover:bg-[var(--bg-surface)]/40 transition-all">
                      <td className="p-3 font-bold text-teal-400 font-mono">{run.period_name}</td>
                      <td className="p-3 text-[var(--text-muted)] font-mono">{run.run_date}</td>
                      <td className="p-3 text-end font-mono text-[var(--text-bright)]">{Number(run.total_basic || 0).toFixed(2)} ₪</td>
                      <td className="p-3 text-end font-mono text-emerald-400">+{Number(run.total_allowances || 0).toFixed(2)} ₪</td>
                      <td className="p-3 text-end font-mono text-red-400">-{Number(run.total_deductions || 0).toFixed(2)} ₪</td>
                      <td className="p-3 text-end font-mono text-teal-400 font-bold">{Number(run.total_net || 0).toFixed(2)} ₪</td>
                      <td className="p-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          run.status === 'Approved' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                        }`}>
                          {locale === 'ar' ? (run.status === 'Approved' ? 'معتمد ومرحل' : 'مسودة') : run.status}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleViewArchive(run.id)}
                            title={locale === 'ar' ? 'استعراض التفاصيل' : 'View Details'}
                            className="p-1 rounded text-blue-400 hover:bg-blue-500/10 cursor-pointer"
                          >
                            <Eye size={13} />
                          </button>
                          {run.status === 'Draft' && (
                            <>
                              <button
                                onClick={() => handleEditDraft(run.id)}
                                title={locale === 'ar' ? 'تعديل' : 'Edit'}
                                className="p-1 rounded text-teal-400 hover:bg-teal-500/10 cursor-pointer"
                              >
                                <span className="text-[10px] font-bold">{locale === 'ar' ? 'تعديل' : 'Edit'}</span>
                              </button>
                              <button
                                onClick={() => handleApprovePayroll(run.id)}
                                title={locale === 'ar' ? 'اعتماد' : 'Approve'}
                                className="p-1 rounded text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                              >
                                <Check size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
