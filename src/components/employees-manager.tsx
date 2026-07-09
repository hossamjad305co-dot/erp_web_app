'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import { 
  UserPlus, UserCheck, Search, Users, PlusCircle, Calendar, 
  DollarSign, FileText, Phone, MapPin, Eye, Edit, Trash2, 
  CheckCircle, AlertCircle, RefreshCw, Briefcase, Award 
} from 'lucide-react';

interface Employee {
  id: number;
  code: string;
  name_ar: string;
  name_en: string;
  national_id: string | null;
  phone: string | null;
  address: string | null;
  position: string | null;
  department: string | null;
  hire_date: string | null;
  salary_type: 'Monthly' | 'Daily' | 'Hourly';
  basic_salary: number;
  allowances: number;
  deductions: number;
  status: 'Active' | 'Suspended' | 'Resigned';
  photo_path: string | null;
  notes: string;
  created_at: string;
  weekly_salary?: number;
  current_balance?: number;
}

interface Advance {
  id: number;
  employee_id: number;
  name_ar?: string;
  name_en?: string;
  employee_code?: string;
  advance_date: string;
  amount: number;
  settled_amount: number;
  status: 'Pending' | 'Partially Settled' | 'Settled';
  notes: string;
}

export default function EmployeesManager() {
  const { locale, t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'employees' | 'advances'>('employees');

  // Lists
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [advances, setAdvances] = useState<Advance[]>([]);
  const [cashAccounts, setCashAccounts] = useState<any[]>([]);

  // Search
  const [searchQuery, setSearchQuery] = useState('');

  // Loading & Alerts
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Employee Form State
  const [showEmpModal, setShowEmpModal] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [selectedEmp, setSelectedEmp] = useState<Employee | null>(null);

  const [code, setCode] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [position, setPosition] = useState('');
  const [department, setDepartment] = useState('');
  const [hireDate, setHireDate] = useState('');
  const [salaryType, setSalaryType] = useState<'Monthly' | 'Daily' | 'Hourly'>('Monthly');
  const [basicSalary, setBasicSalary] = useState('');
  const [allowances, setAllowances] = useState('');
  const [deductions, setDeductions] = useState('');
  const [status, setStatus] = useState<'Active' | 'Suspended' | 'Resigned'>('Active');
  const [notes, setNotes] = useState('');
  const [weeklySalary, setWeeklySalary] = useState('0');

  // Advance Form State
  const [showAdvModal, setShowAdvModal] = useState(false);
  const [advEmployeeId, setAdvEmployeeId] = useState('');
  const [advDate, setAdvDate] = useState(new Date().toISOString().split('T')[0]);
  const [advAmount, setAdvAmount] = useState('');
  const [advNotes, setAdvNotes] = useState('');
  const [paidFromAccount, setPaidFromAccount] = useState('');

  // View Profile State
  const [profileEmp, setProfileEmp] = useState<Employee | null>(null);
  const [profileAdvances, setProfileAdvances] = useState<Advance[]>([]);
  const [profileAdvanceBalance, setProfileAdvanceBalance] = useState(0);

  useEffect(() => {
    fetchEmployees();
    fetchAdvances();
    fetchCashAccounts();
  }, []);

  const fetchEmployees = async () => {
    try {
      const res = await fetch(`/api/employees?search=${encodeURIComponent(searchQuery)}`);
      const data = await res.json();
      if (res.ok) setEmployees(data.employees || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAdvances = async () => {
    try {
      const res = await fetch('/api/employees?type=advances');
      const data = await res.json();
      if (res.ok) setAdvances(data.advances || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchCashAccounts = async () => {
    try {
      const res = await fetch('/api/accounts');
      const data = await res.json();
      if (res.ok) {
        // Filter Cash/Bank accounts (typically code starts with 100)
        const filtered = (data.accounts || []).filter((a: any) => 
          a.account_code.startsWith('100') && a.account_code !== '1000'
        );
        setCashAccounts(filtered);
        if (filtered.length > 0) setPaidFromAccount(filtered[0].account_code);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchEmployees();
  };

  const handleOpenEmpModal = (emp?: Employee) => {
    setError('');
    setSuccess('');
    if (emp) {
      setEditMode(true);
      setSelectedEmp(emp);
      setCode(emp.code);
      setNameAr(emp.name_ar);
      setNameEn(emp.name_en);
      setNationalId(emp.national_id || '');
      setPhone(emp.phone || '');
      setAddress(emp.address || '');
      setPosition(emp.position || '');
      setDepartment(emp.department || '');
      setHireDate(emp.hire_date || '');
      setSalaryType(emp.salary_type);
      setBasicSalary(String(emp.basic_salary));
      setAllowances(String(emp.allowances));
      setDeductions(String(emp.deductions));
      setWeeklySalary(String(emp.weekly_salary || 0));
      setStatus(emp.status);
      setNotes(emp.notes);
    } else {
      setEditMode(false);
      setSelectedEmp(null);
      setCode(`EMP-${1000 + employees.length + 1}`);
      setNameAr('');
      setNameEn('');
      setNationalId('');
      setPhone('');
      setAddress('');
      setPosition('');
      setDepartment('');
      setHireDate(new Date().toISOString().split('T')[0]);
      setSalaryType('Monthly');
      setBasicSalary('0');
      setAllowances('0');
      setDeductions('0');
      setWeeklySalary('0');
      setStatus('Active');
      setNotes('');
    }
    setShowEmpModal(true);
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const payload = {
        id: selectedEmp?.id,
        code,
        nameAr,
        nameEn,
        nationalId,
        phone,
        address,
        position,
        department,
        hireDate,
        salaryType,
        basicSalary: Number(basicSalary),
        allowances: Number(allowances),
        deductions: Number(deductions),
        weeklySalary: Number(weeklySalary),
        status,
        notes
      };

      const method = editMode ? 'PUT' : 'POST';
      const res = await fetch('/api/employees', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.message || 'Error saving employee');

      setSuccess(locale === 'ar' ? 'تم حفظ بيانات الموظف بنجاح' : 'Employee saved successfully');
      setShowEmpModal(false);
      fetchEmployees();
    } catch (err: any) {
      setError(err.message || 'Error saving employee');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteEmployee = async (id: number) => {
    if (!confirm(locale === 'ar' ? 'هل أنت متأكد من حذف هذا الموظف؟' : 'Are you sure you want to delete this employee?')) return;
    setError('');
    setSuccess('');

    try {
      const res = await fetch(`/api/employees?id=${id}`, { method: 'DELETE' });
      const data = await res.json();

      if (!res.ok) throw new Error(data.message || 'Error deleting employee');

      setSuccess(locale === 'ar' ? 'تم حذف الموظف بنجاح' : 'Employee deleted successfully');
      fetchEmployees();
    } catch (err: any) {
      setError(err.message || 'Error deleting employee');
    }
  };

  const handleOpenAdvModal = () => {
    setError('');
    setSuccess('');
    setAdvAmount('');
    setAdvNotes('');
    if (employees.length > 0) setAdvEmployeeId(String(employees[0].id));
    setShowAdvModal(true);
  };

  const handleSaveAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const res = await fetch('/api/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'advance',
          employeeId: Number(advEmployeeId),
          advanceDate: advDate,
          amount: Number(advAmount),
          notes: advNotes,
          paidFromAccount
        })
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.message || 'Error saving advance');

      setSuccess(locale === 'ar' ? 'تم تسجيل سلفة الموظف بنجاح وترحيل القيد' : 'Employee advance logged and posted successfully');
      setShowAdvModal(false);
      fetchAdvances();
      if (profileEmp && profileEmp.id === Number(advEmployeeId)) {
        handleViewProfile(profileEmp.id);
      }
    } catch (err: any) {
      setError(err.message || 'Error saving advance');
    } finally {
      setLoading(false);
    }
  };

  const handleViewProfile = async (empId: number) => {
    try {
      const res = await fetch(`/api/employees?id=${empId}`);
      const data = await res.json();
      if (res.ok) {
        setProfileEmp(data.employee);
        setProfileAdvances(data.advances || []);
        setProfileAdvanceBalance(data.advanceBalance || 0);
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start">
      {/* Title Header */}
      <div className="border-b border-[var(--border-base)] pb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Users className="text-teal-400" size={24} />
          <div>
            <h2 className="text-xl font-bold text-[var(--text-bright)]">
              {locale === 'ar' ? 'إدارة الموظفين والسلف' : 'Employees & Advances Management'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {locale === 'ar' 
                ? 'إضافة وتعديل ملفات الموظفين، متابعة الدوام والأجور، وتسجيل سلف الموظفين والترحيل التلقائي' 
                : 'Manage employee profiles, salaries, and record advances with double-entry integration'}
            </p>
          </div>
        </div>

        {/* Buttons */}
        <div className="flex gap-2">
          <button
            onClick={() => handleOpenEmpModal()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-xs font-semibold cursor-pointer transition-all"
          >
            <UserPlus size={14} />
            {locale === 'ar' ? 'موظف جديد' : 'New Employee'}
          </button>
          <button
            onClick={handleOpenAdvModal}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-base)] hover:border-[var(--text-muted)] bg-[var(--bg-base)] text-[var(--text-bright)] text-xs font-semibold cursor-pointer transition-all"
          >
            <PlusCircle size={14} className="text-teal-400" />
            {locale === 'ar' ? 'صرف سلفة' : 'New Advance'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
          <AlertCircle size={14} className="flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle size={14} className="flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-[var(--border-base)] gap-2">
        <button
          onClick={() => { setActiveTab('employees'); setProfileEmp(null); }}
          className={`px-4 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
            activeTab === 'employees' && !profileEmp ? 'border-teal-400 text-teal-400' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)]'
          }`}
        >
          {locale === 'ar' ? 'كادر الموظفين' : 'Employees List'}
        </button>
        <button
          onClick={() => { setActiveTab('advances'); setProfileEmp(null); }}
          className={`px-4 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
            activeTab === 'advances' && !profileEmp ? 'border-teal-400 text-teal-400' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)]'
          }`}
        >
          {locale === 'ar' ? 'سجل السلف' : 'Advances Log'}
        </button>
        {profileEmp && (
          <span className="px-4 py-2 text-xs font-bold border-b-2 border-teal-400 text-teal-400 bg-teal-400/5 rounded-t-lg">
            {locale === 'ar' ? `الملف الشخصي: ${profileEmp.name_ar}` : `Profile: ${profileEmp.name_en}`}
          </span>
        )}
      </div>

      {/* Dynamic Tab Workspace */}
      {!profileEmp ? (
        activeTab === 'employees' ? (
          <div className="space-y-4">
            {/* Search Bar */}
            <form onSubmit={handleSearch} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 text-[var(--text-muted)]" size={14} />
                <input
                  type="text"
                  placeholder={locale === 'ar' ? 'البحث بالاسم، الكود، القسم أو المسمى الوظيفي...' : 'Search by name, code, dept or position...'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-bright)] rounded-lg text-xs font-semibold cursor-pointer"
              >
                {locale === 'ar' ? 'بحث' : 'Search'}
              </button>
            </form>

            {/* Employees Table */}
            <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
              <table className="w-full text-xs text-start">
                <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                  <tr>
                    <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'الرمز' : 'Code'}</th>
                    <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'الاسم' : 'Name'}</th>
                    <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'القسم / الوظيفة' : 'Dept / Position'}</th>
                    <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'نوع الراتب' : 'Salary Type'}</th>
                    <th className="py-2.5 px-3 text-end">{locale === 'ar' ? 'الراتب الأساسي' : 'Basic'}</th>
                    <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                    <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'إجراءات' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#21262d]">
                  {employees.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[var(--text-muted)]">
                        {locale === 'ar' ? 'لا يوجد موظفون مسجلون حالياً' : 'No employees registered yet'}
                      </td>
                    </tr>
                  ) : (
                    employees.map(emp => (
                      <tr key={emp.id} className="hover:bg-[var(--bg-surface)]/40 transition-all">
                        <td className="p-3 font-semibold text-teal-400 font-mono">{emp.code}</td>
                        <td className="p-3 font-bold text-[var(--text-bright)]">
                          {locale === 'ar' ? emp.name_ar : emp.name_en}
                        </td>
                        <td className="p-3 text-[var(--text-muted)]">
                          {emp.department || '-'} / {emp.position || '-'}
                        </td>
                        <td className="p-3 text-[var(--text-bright)]">
                          {locale === 'ar' 
                            ? (emp.salary_type === 'Monthly' ? 'شهري' : emp.salary_type === 'Daily' ? 'يومي' : 'ساعي')
                            : emp.salary_type}
                        </td>
                        <td className="p-3 text-end font-mono text-[var(--text-bright)] font-semibold">
                          {Number(emp.basic_salary || 0).toFixed(2)} ₪
                        </td>
                        <td className="p-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            emp.status === 'Active' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                            emp.status === 'Suspended' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                            'bg-red-500/10 text-red-400 border border-red-500/20'
                          }`}>
                            {locale === 'ar' 
                              ? (emp.status === 'Active' ? 'نشط' : emp.status === 'Suspended' ? 'موقوف' : 'مستقيل') 
                              : emp.status}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => handleViewProfile(emp.id)}
                              title={locale === 'ar' ? 'عرض الملف' : 'View Profile'}
                              className="p-1 rounded text-blue-400 hover:bg-blue-500/10 cursor-pointer"
                            >
                              <Eye size={13} />
                            </button>
                            <button
                              onClick={() => handleOpenEmpModal(emp)}
                              title={locale === 'ar' ? 'تعديل' : 'Edit'}
                              className="p-1 rounded text-teal-400 hover:bg-teal-500/10 cursor-pointer"
                            >
                              <Edit size={13} />
                            </button>
                            <button
                              onClick={() => handleDeleteEmployee(emp.id)}
                              title={locale === 'ar' ? 'حذف' : 'Delete'}
                              className="p-1 rounded text-red-400 hover:bg-red-500/10 cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Advances List Tab */
          <div className="space-y-4">
            <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
              <table className="w-full text-xs text-start">
                <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                  <tr>
                    <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'الموظف' : 'Employee'}</th>
                    <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'تاريخ السلفة' : 'Advance Date'}</th>
                    <th className="py-2.5 px-3 text-end">{locale === 'ar' ? 'المبلغ' : 'Amount'}</th>
                    <th className="py-2.5 px-3 text-end">{locale === 'ar' ? 'المسدد' : 'Settled'}</th>
                    <th className="py-2.5 px-3 text-end">{locale === 'ar' ? 'المتبقي' : 'Balance'}</th>
                    <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                    <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'ملاحظات' : 'Notes'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#21262d]">
                  {advances.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[var(--text-muted)]">
                        {locale === 'ar' ? 'لا يوجد سلف مسجلة حالياً' : 'No advances logged yet'}
                      </td>
                    </tr>
                  ) : (
                    advances.map(adv => {
                      const balance = adv.amount - adv.settled_amount;
                      return (
                        <tr key={adv.id} className="hover:bg-[var(--bg-surface)]/40 transition-all">
                          <td className="p-3">
                            <span className="font-bold text-[var(--text-bright)]">
                              {locale === 'ar' ? adv.name_ar : adv.name_en}
                            </span>
                            <span className="block text-[10px] text-[var(--text-muted)] font-mono">{adv.employee_code}</span>
                          </td>
                          <td className="p-3 font-mono text-[var(--text-muted)]">{adv.advance_date}</td>
                          <td className="p-3 text-end font-mono text-[var(--text-bright)] font-semibold">
                            {Number(adv.amount || 0).toFixed(2)} ₪
                          </td>
                          <td className="p-3 text-end font-mono text-emerald-400">
                            {Number(adv.settled_amount || 0).toFixed(2)} ₪
                          </td>
                          <td className="p-3 text-end font-mono text-amber-400 font-semibold">
                            {Number(balance || 0).toFixed(2)} ₪
                          </td>
                          <td className="p-3 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              adv.status === 'Settled' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                              adv.status === 'Partially Settled' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                              'bg-red-500/10 text-red-400 border border-red-500/20'
                            }`}>
                              {locale === 'ar' 
                                ? (adv.status === 'Settled' ? 'مسددة' : adv.status === 'Partially Settled' ? 'مسددة جزئياً' : 'معلقة')
                                : adv.status}
                            </span>
                          </td>
                          <td className="p-3 text-[var(--text-muted)] max-w-[200px] truncate" title={adv.notes}>
                            {adv.notes || '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        /* Employee Profile view */
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-6">
            {/* Left: General Card Info */}
            <div className="col-span-1 border border-[var(--border-base)] bg-[var(--bg-base)] p-5 rounded-xl flex flex-col items-center text-center space-y-4">
              <div className="w-24 h-24 rounded-full border border-teal-500 flex items-center justify-center bg-teal-500/5 text-teal-400 font-bold text-3xl">
                {profileEmp.name_ar.slice(0, 1)}
              </div>
              <div>
                <h3 className="text-md font-bold text-[var(--text-bright)]">{locale === 'ar' ? profileEmp.name_ar : profileEmp.name_en}</h3>
                <p className="text-xs text-teal-400 font-semibold font-mono mt-1">{profileEmp.code}</p>
                <p className="text-xs text-[var(--text-muted)] mt-1">{profileEmp.position || '-'} ({profileEmp.department || '-'})</p>
              </div>

              <div className="w-full pt-4 border-t border-[var(--border-base)] space-y-2.5 text-xs text-start">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'نوع الراتب:' : 'Salary Type:'}</span>
                  <span className="font-semibold text-[var(--text-bright)]">{profileEmp.salary_type}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'الراتب الأساسي:' : 'Basic Salary:'}</span>
                  <span className="font-bold text-teal-400">{Number(profileEmp.basic_salary || 0).toFixed(2)} ₪</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'البدلات / الحوافز:' : 'Allowances:'}</span>
                  <span className="font-semibold text-emerald-400">+{Number(profileEmp.allowances || 0).toFixed(2)} ₪</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'الاستقطاعات:' : 'Deductions:'}</span>
                  <span className="font-semibold text-red-400">-{Number(profileEmp.deductions || 0).toFixed(2)} ₪</span>
                </div>
                <div className="flex justify-between border-t border-[var(--border-base)] pt-2 font-bold text-sm">
                  <span className="text-[var(--text-bright)]">{locale === 'ar' ? 'صافي الراتب المتوقع:' : 'Net Expected:'}</span>
                  <span className="text-teal-400">{(Number(profileEmp.basic_salary || 0) + Number(profileEmp.allowances || 0) - Number(profileEmp.deductions || 0)).toFixed(2)} ₪</span>
                </div>
              </div>
            </div>

            {/* Right: Advances and details */}
            <div className="col-span-2 space-y-4">
              <div className="border border-[var(--border-base)] bg-[var(--bg-base)] p-5 rounded-xl space-y-3">
                <h4 className="text-sm font-bold text-teal-400 border-b border-[var(--border-base)] pb-2 flex justify-between">
                  <span>{locale === 'ar' ? 'تفاصيل الموظف الأساسية' : 'Employee Basic Details'}</span>
                  <span className="font-mono text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'تعيين في: ' : 'Hired: '} {profileEmp.hire_date || '-'}</span>
                </h4>
                
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1">
                    <span className="block text-[var(--text-muted)]">{locale === 'ar' ? 'الهوية الوطنية / الإقامة:' : 'National ID:'}</span>
                    <span className="font-semibold text-[var(--text-bright)]">{profileEmp.national_id || '-'}</span>
                  </div>
                  <div className="space-y-1">
                    <span className="block text-[var(--text-muted)]">{locale === 'ar' ? 'رقم الهاتف:' : 'Phone Number:'}</span>
                    <span className="font-semibold text-[var(--text-bright)]">{profileEmp.phone || '-'}</span>
                  </div>
                  <div className="col-span-2 space-y-1">
                    <span className="block text-[var(--text-muted)]">{locale === 'ar' ? 'العنوان:' : 'Address:'}</span>
                    <span className="font-semibold text-[var(--text-bright)]">{profileEmp.address || '-'}</span>
                  </div>
                  <div className="col-span-2 space-y-1">
                    <span className="block text-[var(--text-muted)]">{locale === 'ar' ? 'ملاحظات:' : 'Notes:'}</span>
                    <span className="font-semibold text-[var(--text-muted)] italic">{profileEmp.notes || '-'}</span>
                  </div>
                </div>
              </div>

              {/* Advances list for this employee */}
              <div className="border border-[var(--border-base)] bg-[var(--bg-base)] p-5 rounded-xl space-y-3">
                <div className="flex justify-between items-center border-b border-[var(--border-base)] pb-2">
                  <h4 className="text-sm font-bold text-teal-400">
                    {locale === 'ar' ? 'كشف سلف الموظف' : 'Advances Statement'}
                  </h4>
                  <div className="text-xs text-amber-400 font-bold">
                    {locale === 'ar' ? 'رصيد السلف المستحق: ' : 'Due Advances: '}
                    {Number(profileAdvanceBalance || 0).toFixed(2)} ₪
                  </div>
                </div>

                <div className="max-h-[200px] overflow-y-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2 px-3 text-start">{locale === 'ar' ? 'تاريخ السلفة' : 'Date'}</th>
                        <th className="py-2 px-3 text-end">{locale === 'ar' ? 'قيمة السلفة' : 'Amount'}</th>
                        <th className="py-2 px-3 text-end">{locale === 'ar' ? 'المسدد' : 'Settled'}</th>
                        <th className="py-2 px-3 text-center">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#21262d]">
                      {profileAdvances.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-4 text-center text-[var(--text-muted)]">
                            {locale === 'ar' ? 'لا يوجد سلف مسجلة لهذا الموظف' : 'No advances logged for this employee'}
                          </td>
                        </tr>
                      ) : (
                        profileAdvances.map(adv => (
                          <tr key={adv.id} className="hover:bg-[var(--bg-surface)]/30">
                            <td className="p-2 font-mono text-[var(--text-muted)]">{adv.advance_date}</td>
                            <td className="p-2 text-end font-mono text-[var(--text-bright)]">{Number(adv.amount || 0).toFixed(2)} ₪</td>
                            <td className="p-2 text-end font-mono text-emerald-400">{Number(adv.settled_amount || 0).toFixed(2)} ₪</td>
                            <td className="p-2 text-center">
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                adv.status === 'Settled' ? 'bg-emerald-500/10 text-emerald-400' :
                                adv.status === 'Partially Settled' ? 'bg-amber-500/10 text-amber-400' :
                                'bg-red-500/10 text-red-400'
                              }`}>
                                {adv.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              onClick={() => setProfileEmp(null)}
              className="px-4 py-1.5 border border-[var(--border-base)] hover:border-[var(--text-muted)] bg-[var(--bg-base)] text-[var(--text-bright)] rounded-lg text-xs font-semibold cursor-pointer"
            >
              {locale === 'ar' ? 'عودة للقائمة' : 'Back to List'}
            </button>
          </div>
        </div>
      )}

      {/* Employee Modal */}
      {showEmpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="border-b border-[var(--border-base)] p-4 flex justify-between items-center bg-[var(--bg-base)]">
              <h3 className="font-bold text-[var(--text-bright)]">
                {editMode 
                  ? (locale === 'ar' ? `تعديل بيانات الموظف: ${selectedEmp?.name_ar}` : `Edit Employee: ${selectedEmp?.name_en}`)
                  : (locale === 'ar' ? 'إضافة موظف جديد' : 'Add New Employee')}
              </h3>
              <button onClick={() => setShowEmpModal(false)} className="text-[var(--text-muted)] hover:text-[var(--text-bright)] cursor-pointer">✕</button>
            </div>

            <form onSubmit={handleSaveEmployee} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'كود الموظف' : 'Employee Code'}</label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'رقم الهوية الوطنية' : 'National ID'}</label>
                  <input
                    type="text"
                    value={nationalId}
                    onChange={(e) => setNationalId(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'الاسم باللغة العربية' : 'Name in Arabic'}</label>
                  <input
                    type="text"
                    required
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'الاسم باللغة الإنجليزية' : 'Name in English'}</label>
                  <input
                    type="text"
                    required
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'رقم الهاتف' : 'Phone Number'}</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'العنوان' : 'Address'}</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'القسم' : 'Department'}</label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'المسمى الوظيفي' : 'Position'}</label>
                  <input
                    type="text"
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'تاريخ التعيين' : 'Hire Date'}</label>
                  <input
                    type="date"
                    value={hireDate}
                    onChange={(e) => setHireDate(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'نوع الراتب' : 'Salary Type'}</label>
                  <select
                    value={salaryType}
                    onChange={(e) => setSalaryType(e.target.value as any)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                  >
                    <option value="Monthly">{locale === 'ar' ? 'شهري / Monthly' : 'Monthly'}</option>
                    <option value="Daily">{locale === 'ar' ? 'يومي / Daily' : 'Daily'}</option>
                    <option value="Hourly">{locale === 'ar' ? 'ساعي / Hourly' : 'Hourly'}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'الراتب الأساسي' : 'Basic Salary'}</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={basicSalary}
                    onChange={(e) => setBasicSalary(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'الراتب الأسبوعي (للبصمة)' : 'Weekly Salary (Fingerprint)'}</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={weeklySalary}
                    onChange={(e) => setWeeklySalary(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'البدلات / الحوافز المستمرة' : 'Constant Allowances'}</label>
                  <input
                    type="number"
                    step="0.01"
                    value={allowances}
                    onChange={(e) => setAllowances(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'الاستقطاعات المستمرة' : 'Constant Deductions'}</label>
                  <input
                    type="number"
                    step="0.01"
                    value={deductions}
                    onChange={(e) => setDeductions(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'الحالة الوظيفية' : 'Job Status'}</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                  >
                    <option value="Active">{locale === 'ar' ? 'على رأس العمل / Active' : 'Active'}</option>
                    <option value="Suspended">{locale === 'ar' ? 'موقوف مؤقتاً / Suspended' : 'Suspended'}</option>
                    <option value="Resigned">{locale === 'ar' ? 'مستقيل / Resigned' : 'Resigned'}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'ملاحظات وتفاصيل إضافية' : 'Notes & Details'}</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                ></textarea>
              </div>

              <div className="pt-4 border-t border-[var(--border-base)] flex justify-end gap-2 bg-[var(--bg-base)]/40 p-4 rounded-xl">
                <button
                  type="button"
                  onClick={() => setShowEmpModal(false)}
                  className="px-4 py-2 border border-[var(--border-base)] hover:border-[var(--text-muted)] bg-[var(--bg-base)] text-[var(--text-bright)] rounded-lg cursor-pointer font-semibold"
                >
                  {locale === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg cursor-pointer font-semibold disabled:opacity-50"
                >
                  {loading ? (locale === 'ar' ? 'جاري الحفظ...' : 'Saving...') : (locale === 'ar' ? 'حفظ الموظف' : 'Save Employee')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Advance Modal */}
      {showAdvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="border-b border-[var(--border-base)] p-4 flex justify-between items-center bg-[var(--bg-base)]">
              <h3 className="font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? 'تسجيل وصرف سلفة جديدة' : 'Record New Employee Advance'}
              </h3>
              <button onClick={() => setShowAdvModal(false)} className="text-[var(--text-muted)] hover:text-[var(--text-bright)] cursor-pointer">✕</button>
            </div>

            <form onSubmit={handleSaveAdvance} className="p-6 space-y-4 text-xs text-start">
              <div>
                <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'حدد الموظف المستفيد' : 'Select Employee'}</label>
                <select
                  required
                  value={advEmployeeId}
                  onChange={(e) => setAdvEmployeeId(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                >
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.id}>
                      {emp.code} - {locale === 'ar' ? emp.name_ar : emp.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'تاريخ الصرف' : 'Payment Date'}</label>
                  <input
                    type="date"
                    required
                    value={advDate}
                    onChange={(e) => setAdvDate(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'قيمة السلفة' : 'Advance Amount'}</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={advAmount}
                    onChange={(e) => setAdvAmount(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[var(--text-muted)] mb-1 font-semibold">
                  {locale === 'ar' ? 'طريقة الصرف (من الصندوق/البنك)' : 'Disbursement Method (Cash/Bank)'}
                </label>
                <select
                  required
                  value={paidFromAccount}
                  onChange={(e) => setPaidFromAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                >
                  {cashAccounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en} (₪ {Number(acc.current_balance || 0).toFixed(2)})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-[var(--text-muted)] mt-1 italic">
                  {locale === 'ar' 
                    ? '* سيقوم النظام بترحيل قيد يومية تلقائي: مدين (حساب السلف) ودائن (حساب الصندوق المختار)'
                    : '* The system will auto-post JV: Debit (Advances Account) and Credit (Selected Cashbox)'}
                </p>
              </div>

              <div>
                <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'البيان / ملاحظات' : 'Description / Notes'}</label>
                <textarea
                  value={advNotes}
                  onChange={(e) => setAdvNotes(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                  placeholder={locale === 'ar' ? 'سلفة على راتب شهر...' : 'Advance on salary for month...'}
                ></textarea>
              </div>

              <div className="pt-4 border-t border-[var(--border-base)] flex justify-end gap-2 bg-[var(--bg-base)]/40 p-4 rounded-xl">
                <button
                  type="button"
                  onClick={() => setShowAdvModal(false)}
                  className="px-4 py-2 border border-[var(--border-base)] hover:border-[var(--text-muted)] bg-[var(--bg-base)] text-[var(--text-bright)] rounded-lg cursor-pointer font-semibold"
                >
                  {locale === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg cursor-pointer font-semibold disabled:opacity-50"
                >
                  {loading ? (locale === 'ar' ? 'جاري الترحيل...' : 'Posting...') : (locale === 'ar' ? 'صرف السلفة' : 'Post Advance')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
