'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import { 
  Plus, Trash, DollarSign, Upload, History, FileText, 
  Printer, ShieldAlert, CheckCircle2, User, Loader2, Calendar
} from 'lucide-react';

interface Employee {
  id: number;
  code: string;
  name: string;
  weekly_salary: number;
  current_balance: number;
}

interface AttendanceLog {
  id: number;
  employee_id: number;
  log_date: string;
  check_in: string;
  check_out: string;
  employee_name: string;
  employee_code: string;
}

interface PaymentLog {
  id: number;
  employee_id: number;
  amount_paid: number;
  payment_date: string;
  notes: string;
  created_by: string;
  employee_name: string;
  employee_code: string;
}

export default function AttendancePayroll() {
  const { locale, t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'import' | 'worksheet' | 'payouts'>('import');

  // Lists
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLog[]>([]);
  const [paymentLogs, setPaymentLogs] = useState<PaymentLog[]>([]);

  // CSV Import State
  const [csvText, setCsvText] = useState('');
  const [importing, setImporting] = useState(false);

  // Worksheet State
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [startDate, setStartDate] = useState(new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [worksheetData, setWorksheetData] = useState<any>(null);

  // Payment Form State
  const [payEmpId, setPayEmpId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().split('T')[0]);
  const [payNotes, setPayNotes] = useState('');

  // UI States
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    fetchEmployees();
    if (activeTab === 'import') fetchAttendance();
    else if (activeTab === 'payouts') fetchPayments();
  }, [activeTab]);

  const fetchEmployees = async () => {
    try {
      const res = await fetch('/api/employees');
      const data = await res.json();
      if (res.ok) setEmployees(data.employees || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAttendance = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/employees/attendance');
      const data = await res.json();
      if (res.ok) setAttendanceLogs(data.logs || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPayments = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/employees/payments');
      const data = await res.json();
      if (res.ok) setPaymentLogs(data.payments || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    
    if (!csvText.trim()) {
      setError(locale === 'ar' ? 'الرجاء إدخال بيانات سجلات البصمة بتنسيق CSV.' : 'Please enter CSV attendance text.');
      return;
    }

    setImporting(true);
    try {
      const res = await fetch('/api/employees/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvText })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Import failed');

      setSuccess(locale === 'ar' ? `تم استيراد ومعالجة ${data.processedCount || 0} سجل بنجاح!` : `Imported ${data.processedCount || 0} logs successfully!`);
      setCsvText('');
      fetchAttendance();
    } catch (err: any) {
      setError(err.message || 'Import error');
    } finally {
      setImporting(false);
    }
  };

  const handleGenerateWorksheet = async () => {
    setError('');
    setSuccess('');
    if (!selectedEmpId) {
      setError(locale === 'ar' ? 'يرجى اختيار الموظف أولاً.' : 'Please choose an employee.');
      return;
    }

    setLoading(true);
    try {
      // Calculate days attended in date range
      const res = await fetch(`/api/employees/attendance?employeeId=${selectedEmpId}&startDate=${startDate}&endDate=${endDate}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error fetching data');

      const emp = employees.find(e => String(e.id) === selectedEmpId);
      if (!emp) return;

      const daysAttended = data.logs?.length || 0;
      // Formula: 6 days is a standard workweek in local context. Portion = Weekly Salary * (Days Attended / 6)
      const weeklySalary = Number(emp.weekly_salary) || 0;
      const earnings = weeklySalary * (daysAttended / 6.0);

      setWorksheetData({
        employee: emp,
        startDate,
        endDate,
        daysAttended,
        weeklySalary,
        earnings: Number(earnings.toFixed(2)),
        currentBalance: Number(emp.current_balance || 0),
        netOwed: Number((earnings + (emp.current_balance || 0)).toFixed(2))
      });
    } catch (err: any) {
      setError(err.message || 'Error generating worksheet');
    } finally {
      setLoading(false);
    }
  };

  const handlePostPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!payEmpId || Number(payAmount) <= 0 || !payDate) {
      setError(locale === 'ar' ? 'الرجاء تعبئة بيانات الصرف بشكل صحيح.' : 'Please enter payment details correctly.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/employees/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: Number(payEmpId),
          amountPaid: Number(payAmount),
          paymentDate: payDate,
          notes: payNotes || 'صرف دفعة راتب'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Payment recording failed');

      setSuccess(locale === 'ar' ? 'تم تسجيل سداد الراتب وتحديث الأرصدة وقيود اليومية بنجاح!' : 'Salary payout recorded successfully!');
      // Reset
      setPayEmpId('');
      setPayAmount('');
      setPayNotes('');
      fetchEmployees();
    } catch (err: any) {
      setError(err.message || 'Payment error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 text-start no-print" style={{ direction: locale === 'ar' ? 'rtl' : 'ltr' }}>
      {/* Breadcrumbs */}
      <div className="text-[10px] md:text-xs text-[var(--text-muted)] flex items-center gap-1.5 font-semibold">
        <span>{locale === 'ar' ? 'لوحة التحكم' : 'Dashboard'}</span>
        <span>&larr;</span>
        <span className="text-teal-400 font-bold">{locale === 'ar' ? 'إدارة حضور ورواتب الموظفين' : 'Attendance & Payroll'}</span>
      </div>

      {/* Header */}
      <div className="border-b border-[var(--border-base)] pb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-bright)]">
            {locale === 'ar' ? 'رواتب الموظفين واستيراد البصمة' : 'Payroll Worksheet & Attendance'}
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {locale === 'ar' ? 'استيراد حضور الموظفين من ملفات أجهزة البصمة، حساب المستحقات قياساً بالراتب الأسبوعي، وصرف الدفعات مع الترحيل للحسابات' : 'Process fingerprint device logs, calculate earnings, and register salary payouts'}
          </p>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
          <ShieldAlert size={16} className="flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 size={16} className="flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Tab selection */}
      <div className="flex border-b border-[var(--border-base)] gap-2 pb-1">
        <button
          onClick={() => { setActiveTab('import'); setError(''); setSuccess(''); }}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
            activeTab === 'import' 
              ? 'border-teal-400 text-teal-400 bg-teal-400/5' 
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)] hover:bg-[var(--bg-hover)]/30'
          }`}
        >
          <Upload size={14} />
          <span>{locale === 'ar' ? 'استيراد سجلات البصمة' : 'Import Logs'}</span>
        </button>

        <button
          onClick={() => { setActiveTab('worksheet'); setError(''); setSuccess(''); }}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
            activeTab === 'worksheet' 
              ? 'border-teal-400 text-teal-400 bg-teal-400/5' 
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)] hover:bg-[var(--bg-hover)]/30'
          }`}
        >
          <Calendar size={14} />
          <span>{locale === 'ar' ? 'مسيرة الرواتب القياسية' : 'Payroll Worksheet'}</span>
        </button>

        <button
          onClick={() => { setActiveTab('payouts'); setError(''); setSuccess(''); }}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
            activeTab === 'payouts' 
              ? 'border-teal-400 text-teal-400 bg-teal-400/5' 
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)] hover:bg-[var(--bg-hover)]/30'
          }`}
        >
          <DollarSign size={14} />
          <span>{locale === 'ar' ? 'أرشيف وصرف رواتب الموظفين' : 'Salary Payouts'}</span>
        </button>
      </div>

      {loading && activeTab !== 'worksheet' && (
        <div className="py-12 text-center text-[var(--text-muted)] italic flex items-center justify-center gap-2">
          <Loader2 className="animate-spin text-teal-400" size={20} />
          <span>{t('loading')}</span>
        </div>
      )}

      {/* Tab 1: CSV Import */}
      {!loading && activeTab === 'import' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleImportCsv} className="lg:col-span-2 p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-bright)] border-b border-[var(--border-base)] pb-2">
              {locale === 'ar' ? 'استيراد بيانات البصمة بصيغة CSV' : 'Paste CSV Attendance Logs'}
            </h3>

            <div className="p-3 bg-[var(--bg-base)] rounded-lg border border-[var(--border-base)] text-[10px] text-[var(--text-muted)] font-mono leading-relaxed space-y-1">
              <p className="font-bold text-[var(--text-base)]">{locale === 'ar' ? 'التنسيق المطلوب للأسطر (بدون ترويسة):' : 'Expected Line Format (No header):'}</p>
              <p>employeeCode, Date(YYYY-MM-DD), CheckInTime(HH:MM), CheckOutTime(HH:MM)</p>
              <p className="pt-2 text-teal-400 font-bold">{locale === 'ar' ? 'مثال:' : 'Example:'}</p>
              <p>E1001, 2026-06-25, 08:00, 16:30</p>
              <p>E1002, 2026-06-25, 08:15, 17:00</p>
            </div>

            <div>
              <textarea
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="E1001,2026-06-25,08:00,16:30..."
                rows={8}
                className="w-full px-3 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none font-mono text-left"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={importing || !csvText.trim()}
                className="px-6 py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg font-bold text-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {importing ? (
                  <>
                    <Loader2 size={12} className="animate-spin text-[#0d1117]" />
                    <span>جاري الرفع والمعالجة...</span>
                  </>
                ) : (
                  <>
                    <Upload size={14} />
                    <span>{locale === 'ar' ? 'معالجة واستيراد البيانات' : 'Process & Upload Logs'}</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Logs sidebar history */}
          <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-bright)] border-b border-[var(--border-base)] pb-2 flex items-center gap-1.5">
              <History size={16} className="text-teal-400" />
              <span>{locale === 'ar' ? 'آخر البصمات المستوردة' : 'Import History'}</span>
            </h3>

            <div className="divide-y divide-[#21262d] max-h-96 overflow-y-auto font-mono text-[10px] space-y-2">
              {attendanceLogs.length === 0 ? (
                <p className="text-center text-[var(--text-muted)] italic font-sans py-8">
                  {locale === 'ar' ? 'لا توجد سجلات بصمة مسجلة.' : 'No logs imported yet.'}
                </p>
              ) : (
                attendanceLogs.slice(0, 15).map(log => (
                  <div key={log.id} className="py-2 flex justify-between items-center">
                    <div>
                      <span className="font-bold text-[var(--text-bright)] block">{log.employee_code} - {log.employee_name}</span>
                      <span className="text-[9px] text-[var(--text-muted)] block">{log.log_date} | {log.check_in} &rarr; {log.check_out}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Payroll Worksheet */}
      {activeTab === 'worksheet' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-bright)] border-b border-[var(--border-base)] pb-2">
              {locale === 'ar' ? 'محددات مسيرة راتب الموظف' : 'Payroll Filter'}
            </h3>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'اختر الموظف' : 'Select Employee'}
              </label>
              <select
                value={selectedEmpId}
                onChange={(e) => { setSelectedEmpId(e.target.value); setWorksheetData(null); }}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
              >
                <option value="">{locale === 'ar' ? '-- اختر الموظف --' : '-- Choose Employee --'}</option>
                {employees.map(e => (
                  <option key={e.id} value={e.id}>{e.code} - {e.name}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'من تاريخ:' : 'Start Date:'}</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => { setStartDate(e.target.value); setWorksheetData(null); }}
                  className="w-full px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded text-[var(--text-bright)] focus:outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'إلى تاريخ:' : 'End Date:'}</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => { setEndDate(e.target.value); setWorksheetData(null); }}
                  className="w-full px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded text-[var(--text-bright)] focus:outline-none font-mono"
                />
              </div>
            </div>

            <button
              onClick={handleGenerateWorksheet}
              disabled={loading}
              className="w-full py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg font-bold text-xs cursor-pointer transition-all flex items-center justify-center gap-1.5"
            >
              <span>{loading ? t('loading') : (locale === 'ar' ? 'حساب المستحقات والإنتاج' : 'Calculate & Generate')}</span>
            </button>
          </div>

          <div className="lg:col-span-2 p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-bright)] border-b border-[var(--border-base)] pb-2 flex justify-between items-center">
              <span>{locale === 'ar' ? 'ورقة احتساب الراتب التفصيلية' : 'Salary Payout Calculation Sheet'}</span>
              {worksheetData && (
                <button
                  onClick={() => window.print()}
                  className="p-1 px-2.5 rounded bg-teal-400/10 hover:bg-teal-400/20 text-teal-400 font-bold text-[10px] flex items-center gap-1 cursor-pointer font-sans"
                >
                  <Printer size={12} />
                  <span>{locale === 'ar' ? 'طباعة الكشف' : 'Print Worksheet'}</span>
                </button>
              )}
            </h3>

            {!worksheetData ? (
              <div className="py-16 text-center text-[var(--text-muted)] italic border border-dashed border-[var(--border-base)] rounded-lg text-xs">
                {locale === 'ar' ? 'قم بتطبيق فلتر الموظف لحساب حضور البصمة واستخراج كشف الرواتب' : 'Filter by employee to generate attendance payroll details'}
              </div>
            ) : (
              <div className="space-y-4 text-xs font-sans">
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4 p-4 bg-[var(--bg-base)] rounded-lg border border-[var(--border-base)]">
                  <div>
                    <span className="block text-[var(--text-muted)] mb-0.5">{locale === 'ar' ? 'كود الموظف والاسم:' : 'Employee:'}</span>
                    <span className="font-bold text-[var(--text-bright)] text-sm">{worksheetData.employee.code} - {worksheetData.employee.name}</span>
                  </div>
                  <div>
                    <span className="block text-[var(--text-muted)] mb-0.5">{locale === 'ar' ? 'الراتب الأسبوعي التعاقدي:' : 'Weekly Contract Salary:'}</span>
                    <span className="font-bold font-mono text-emerald-400 text-sm">{worksheetData.weeklySalary.toFixed(2)} ₪</span>
                  </div>
                  <div>
                    <span className="block text-[var(--text-muted)] mb-0.5">{locale === 'ar' ? 'رصيد مستحقاته المتراكم:' : 'Accrued Unpaid Balance:'}</span>
                    <span className="font-bold font-mono text-teal-400 text-sm">{worksheetData.currentBalance.toFixed(2)} ₪</span>
                  </div>
                </div>

                <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)] text-xs">
                  <table className="w-full text-start">
                    <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                      <tr>
                        <th className="py-2 px-3 text-right">{locale === 'ar' ? 'البند المحاسبي' : 'Ledger Item'}</th>
                        <th className="py-2 px-3 text-center">{locale === 'ar' ? 'التفاصيل / المعيار' : 'Criteria'}</th>
                        <th className="py-2 px-3 text-left">{locale === 'ar' ? 'المبلغ المستحق (₪)' : 'Net Amount'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#21262d] font-mono">
                      <tr>
                        <td className="p-3 text-right font-sans">{locale === 'ar' ? 'أيام الحضور (سجل البصمة)' : 'Days Attended (Fingerprint)'}</td>
                        <td className="p-3 text-center font-bold text-teal-400">{worksheetData.daysAttended} / 6.0 {locale === 'ar' ? 'أيام' : 'days'}</td>
                        <td className="p-3 text-left font-bold text-[var(--text-bright)]">{worksheetData.earnings.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td className="p-3 text-right font-sans">{locale === 'ar' ? 'الرصيد الافتتاحي المستحق للموظف' : 'Accrued Ledger Balance'}</td>
                        <td className="p-3 text-center font-sans text-[var(--text-muted)]">{locale === 'ar' ? 'مستحقات متأخرة' : 'Accrued payables'}</td>
                        <td className="p-3 text-left text-[var(--text-bright)]">{worksheetData.currentBalance.toFixed(2)}</td>
                      </tr>
                      <tr className="bg-teal-400/5 text-[var(--text-bright)] font-bold">
                        <td className="p-3 text-right font-sans text-teal-400">{locale === 'ar' ? 'إجمالي صافي رصيد ذمة الموظف' : 'Net Salary Accrued Balance'}</td>
                        <td className="p-3 text-center font-sans text-[var(--text-muted)]">{locale === 'ar' ? 'جاهز للصرف' : 'Available to pay'}</td>
                        <td className="p-3 text-left text-teal-400">{worksheetData.netOwed.toFixed(2)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Hidden Print Wrapper */}
                <div className="hidden print:block bg-white text-black p-8 font-mono text-xs w-full text-right" style={{ direction: 'rtl' }}>
                  <h2 className="text-center font-bold border-b pb-2 text-md">كشف مسيرة رواتب موظف تفصيلي</h2>
                  <div className="grid grid-cols-2 gap-4 py-4 border-b">
                    <p>كود الموظف: {worksheetData.employee.code}</p>
                    <p>اسم الموظف: {worksheetData.employee.name}</p>
                    <p>الفترة الزمنية: من {startDate} إلى {endDate}</p>
                    <p>الراتب الأسبوعي: {worksheetData.weeklySalary.toFixed(2)} ₪</p>
                  </div>
                  <div className="space-y-2 py-4 border-b font-bold">
                    <p>عدد أيام الحضور المؤكدة: {worksheetData.daysAttended} أيام</p>
                    <p>المستحقات المكتسبة عن الفترة: {worksheetData.earnings.toFixed(2)} ₪</p>
                    <p>رصيد مستحقاته المتراكم السابق: {worksheetData.currentBalance.toFixed(2)} ₪</p>
                    <p className="text-md font-black">إجمالي ذمة الموظف الصافية: {worksheetData.netOwed.toFixed(2)} ₪</p>
                  </div>
                  <div className="pt-12 grid grid-cols-2 text-center text-[10px]">
                    <p>توقيع الموظف المستلم: _________________</p>
                    <p>توقيع محاسب المتجر: _________________</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Salary Payouts */}
      {!loading && activeTab === 'payouts' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handlePostPayment} className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-bright)] border-b border-[var(--border-base)] pb-2">
              {locale === 'ar' ? 'تسجيل سداد دفعة راتب للموظف' : 'Post Employee Payout'}
            </h3>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'الموظف المستفيد' : 'Employee Beneficiary'}
              </label>
              <select
                required
                value={payEmpId}
                onChange={(e) => setPayEmpId(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
              >
                <option value="">{locale === 'ar' ? '-- اختر الموظف --' : '-- Choose Employee --'}</option>
                {employees.map(e => (
                  <option key={e.id} value={e.id}>{e.code} - {e.name} (رصيد: {e.current_balance} ₪)</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'المبلغ المصروف سداده' : 'Payout Amount Paid'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'تاريخ الصرف' : 'Payment Date'}
              </label>
              <input
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'ملاحظات وبند الصرف' : 'Payment Notes'}
              </label>
              <textarea
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                rows={2}
                placeholder={locale === 'ar' ? 'مثال: صرف سلفة راتب نقداً أو تسديد كشف...' : 'e.g. Paid weekly payroll portion...'}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg font-bold text-sm transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <DollarSign size={16} />
                <span>{locale === 'ar' ? 'صرف وتسجيل الدفعة' : 'Record Salary Payment'}</span>
              </button>
            </div>
          </form>

          {/* Historical payouts logs */}
          <div className="lg:col-span-2 border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
            <table className="w-full text-sm">
              <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                <tr>
                  <th className="py-2.5 px-3 text-right">{locale === 'ar' ? 'سند الصرف' : 'Voucher ID'}</th>
                  <th className="py-2.5 px-3 text-right">{locale === 'ar' ? 'الموظف' : 'Employee'}</th>
                  <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'المبلغ المصروف' : 'Amount Paid'}</th>
                  <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'تاريخ الصرف' : 'Payment Date'}</th>
                  <th className="py-2.5 px-3 text-right">{locale === 'ar' ? 'البيان والملاحظات' : 'Notes'}</th>
                  <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'مسؤول الصرف' : 'Paid By'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d] font-mono text-xs">
                {paymentLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-[var(--text-muted)] italic font-sans">
                      {locale === 'ar' ? 'لا توجد دفعات رواتب مسجلة.' : 'No payouts logged.'}
                    </td>
                  </tr>
                ) : (
                  paymentLogs.map((pay) => (
                    <tr key={pay.id} className="hover:bg-[var(--bg-surface)]/30 transition-all">
                      <td className="p-3 text-right font-bold text-teal-400">PAY-{pay.id}</td>
                      <td className="p-3 text-right font-sans">
                        <span className="font-semibold block font-mono text-teal-400">{pay.employee_code}</span>
                        <span className="text-[10px] text-[var(--text-muted)] block">{pay.employee_name}</span>
                      </td>
                      <td className="p-3 text-center text-emerald-400 font-bold font-mono">
                        -{pay.amount_paid.toFixed(2)} ₪
                      </td>
                      <td className="p-3 text-center font-mono">{pay.payment_date}</td>
                      <td className="p-3 text-right text-xs font-sans text-[var(--text-muted)] max-w-xs truncate">
                        {pay.notes || '-'}
                      </td>
                      <td className="p-3 text-center font-sans text-teal-400 font-medium">{pay.created_by}</td>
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
