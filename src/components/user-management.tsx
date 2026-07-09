'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import { useToast } from './toast-provider';
import { 
  Users, Key, Shield, History, Plus, Edit, Search, AlertCircle, 
  CheckCircle, ShieldAlert, Check, X, Trash2, Eye, RefreshCw 
} from 'lucide-react';

interface User {
  id: number;
  username: string;
  fullname: string;
  role: string;
  status: string;
  phone: string;
  email: string;
  notes: string;
  last_login: string | null;
  force_password_change: number;
  created_at: string;
}

interface AuditLog {
  id: number;
  operator: string;
  action_type: string;
  details: string;
  created_at: string;
}

interface Permission {
  id?: number;
  role: string;
  module_name: string;
  can_view: string;
  can_add: string;
  can_edit: string;
  can_delete: string;
  can_print: string;
  can_export: string;
}

export default function UserManagement() {
  const { locale, t } = useTranslation();
  const { showToast } = useToast();
  
  // Tab states: 'users' | 'permissions' | 'audit'
  const [activeTab, setActiveTab] = useState<'users' | 'permissions' | 'audit'>('users');
  
  // Data states
  const [usersList, setUsersList] = useState<User[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [roles, setRoles] = useState<{ role: string; description: string }[]>([]);
  const [permissionsMatrix, setPermissionsMatrix] = useState<Permission[]>([]);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & Forms state
  const [showUserModal, setShowUserModal] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  // Form Fields
  const [fullname, setFullname] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState('Accountant');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState('Active');
  const [forcePasswordChange, setForcePasswordChange] = useState(false);

  // Password reset modal state
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetForceVal, setResetForceVal] = useState(false);

  // Permission Edit State
  const [selectedMatrixRole, setSelectedMatrixRole] = useState('Accountant');
  const [editedPermissions, setEditedPermissions] = useState<Permission[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const systemRoles = [
    'Administrator',
    'Accountant',
    'Data Entry',
    'Sales',
    'Warehouse',
    'Cashier',
    'Owner',
    'Viewer'
  ];

  const modulesList = [
    { value: 'Chart_of_Accounts', labelAr: 'شجرة الحسابات', labelEn: 'Chart of Accounts' },
    { value: 'Journal_Entries', labelAr: 'القيود اليومية', labelEn: 'Journal Entries' },
    { value: 'Reports', labelAr: 'التقارير المالية', labelEn: 'Financial Reports' },
    { value: 'Products', labelAr: 'إدارة المستودعات', labelEn: 'Inventory/Products' },
    { value: 'Sales_Invoices', labelAr: 'فواتير المبيعات', labelEn: 'Sales Invoices' },
    { value: 'Purchase_Invoices', labelAr: 'فواتير المشتريات', labelEn: 'Purchase Invoices' },
    { value: 'Cashbox', labelAr: 'الصندوق والنقدية', labelEn: 'Cashbox & Vouchers' },
    { value: 'Expenses', labelAr: 'سندات المصاريف', labelEn: 'Expense Vouchers' },
    { value: 'Customers', labelAr: 'العملاء', labelEn: 'Customers Directory' },
    { value: 'Suppliers', labelAr: 'الموردين', labelEn: 'Suppliers Directory' }
  ];

  useEffect(() => {
    fetchUsers();
    fetchRolesAndPermissions();
    fetchAuditLogs();
  }, []);

  useEffect(() => {
    // Re-filter permission list when matrix role changes
    const rolePerms = permissionsMatrix.filter(p => p.role === selectedMatrixRole);
    
    // Scaffold missing modules
    const scaffolded: Permission[] = modulesList.map(mod => {
      const existing = rolePerms.find(p => p.module_name === mod.value);
      return existing || {
        role: selectedMatrixRole,
        module_name: mod.value,
        can_view: 'No',
        can_add: 'No',
        can_edit: 'No',
        can_delete: 'No',
        can_print: 'No',
        can_export: 'No'
      };
    });
    setEditedPermissions(scaffolded);
  }, [selectedMatrixRole, permissionsMatrix]);

  const fetchUsers = async () => {
    try {
      const res = await fetch('/api/users');
      const data = await res.json();
      if (res.ok) setUsersList(data.users || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchRolesAndPermissions = async () => {
    try {
      const res = await fetch('/api/roles');
      const data = await res.json();
      if (res.ok) {
        setRoles(data.roles || []);
        setPermissionsMatrix(data.permissions || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAuditLogs = async () => {
    try {
      const res = await fetch('/api/users/audit-logs');
      const data = await res.json();
      if (res.ok) setAuditLogs(data.auditLogs || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleStartCreate = () => {
    setEditMode(false);
    setSelectedUser(null);
    setFullname('');
    setUsername('');
    setPassword('');
    setConfirmPassword('');
    setRole('Accountant');
    setPhone('');
    setEmail('');
    setNotes('');
    setStatus('Active');
    setForcePasswordChange(false);
    setError('');
    setSuccess('');
    setShowUserModal(true);
  };

  const handleStartEdit = (user: User) => {
    setEditMode(true);
    setSelectedUser(user);
    setFullname(user.fullname);
    setUsername(user.username);
    setPassword(''); // Hidden
    setConfirmPassword('');
    setRole(user.role);
    setPhone(user.phone || '');
    setEmail(user.email || '');
    setNotes(user.notes || '');
    setStatus(user.status);
    setForcePasswordChange(user.force_password_change === 1);
    setError('');
    setSuccess('');
    setShowUserModal(true);
  };

  const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!editMode && password !== confirmPassword) {
      setError(locale === 'ar' ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const url = '/api/users';
      const method = editMode ? 'PUT' : 'POST';
      const payload = editMode ? {
        id: selectedUser?.id,
        username,
        fullname,
        role,
        phone,
        email,
        notes,
        status,
        forcePasswordChange
      } : {
        username,
        fullname,
        password,
        role,
        phone,
        email,
        notes,
        status,
        forcePasswordChange
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Operation failed');
      }

      setSuccess(t('success'));
      fetchUsers();
      fetchAuditLogs();
      setTimeout(() => setShowUserModal(false), 1000);
    } catch (err: any) {
      setError(err.message || 'Error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleStartResetPassword = (user: User) => {
    setSelectedUser(user);
    setResetPasswordVal('');
    setResetForceVal(true);
    setShowResetModal(true);
    setError('');
    setSuccess('');
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!resetPasswordVal) {
      setError(locale === 'ar' ? 'يرجى إدخال كلمة المرور الجديدة.' : 'Please enter new password.');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/users', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedUser?.id,
          username: selectedUser?.username,
          fullname: selectedUser?.fullname,
          role: selectedUser?.role,
          phone: selectedUser?.phone,
          email: selectedUser?.email,
          notes: selectedUser?.notes,
          status: selectedUser?.status,
          password: resetPasswordVal,
          forcePasswordChange: resetForceVal
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Reset failed');

      setSuccess(locale === 'ar' ? 'تمت إعادة تعيين كلمة المرور بنجاح!' : 'Password reset successfully!');
      fetchUsers();
      fetchAuditLogs();
      setTimeout(() => setShowResetModal(false), 1000);
    } catch (err: any) {
      setError(err.message || 'Reset password error');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSuspendUser = async (user: User) => {
    const nextStatus = user.status === 'Active' ? 'Suspended' : 'Active';
    try {
      const res = await fetch('/api/users', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: user.id,
          username: user.username,
          fullname: user.fullname,
          role: user.role,
          phone: user.phone,
          email: user.email,
          notes: user.notes,
          status: nextStatus,
          forcePasswordChange: user.force_password_change === 1
        })
      });
      const data = await res.json();
      if (res.ok) {
        showToast(locale === 'ar' ? 'تم تغيير حالة المستخدم بنجاح' : 'User status updated successfully', 'success');
        fetchUsers();
        fetchAuditLogs();
      } else {
        showToast(data.message || (locale === 'ar' ? 'فشل تعديل حالة المستخدم' : 'Status toggle failed'), 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error occurred', 'error');
    }
  };

  const handleDeleteUser = async (user: User) => {
    const confirmMsg = locale === 'ar' 
      ? `هل أنت متأكد من حذف حساب المستخدم ${user.username} نهائياً؟` 
      : `Are you sure you want to delete user ${user.username}?`;
    
    if (!confirm(confirmMsg)) return;

    try {
      const res = await fetch(`/api/users?id=${user.id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (res.ok) {
        showToast(locale === 'ar' ? 'تم حذف المستخدم بنجاح' : 'User deleted successfully', 'success');
        fetchUsers();
        fetchAuditLogs();
      } else {
        showToast(data.message || (locale === 'ar' ? 'فشل حذف المستخدم' : 'Delete user failed'), 'error');
      }
    } catch (err: any) {
      showToast(err.message || (locale === 'ar' ? 'حدث خطأ أثناء حذف المستخدم' : 'Error deleting user'), 'error');
    }
  };

  const handlePermissionToggle = (moduleName: string, actionKey: keyof Permission) => {
    setEditedPermissions(prev => 
      prev.map(p => {
        if (p.module_name === moduleName) {
          const val = p[actionKey] === 'Yes' ? 'No' : 'Yes';
          return {
            ...p,
            [actionKey]: val
          };
        }
        return p;
      })
    );
  };

  const handleSavePermissions = async () => {
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const res = await fetch('/api/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: selectedMatrixRole,
          permissions: editedPermissions
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Saving failed');

      setSuccess(locale === 'ar' ? 'تم حفظ وتحديث مصفوفة الصلاحيات بنجاح!' : 'Role permissions updated successfully!');
      fetchRolesAndPermissions();
    } catch (err: any) {
      setError(err.message || 'Error saving matrix');
    } finally {
      setLoading(false);
    }
  };

  // Filter users list based on search
  const filteredUsers = usersList.filter(u => 
    u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.fullname.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.role.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Sub Tabs Navigation */}
      <div className="flex items-center justify-between border-b border-[var(--border-base)] pb-2 no-print">
        <div className="flex gap-4">
          <button
            onClick={() => setActiveTab('users')}
            className={`pb-2 px-1 text-sm font-semibold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'users' ? 'border-teal-400 text-teal-400' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)]'
            }`}
          >
            <Users size={16} />
            <span>{locale === 'ar' ? 'إدارة المستخدمين' : 'User Accounts'}</span>
          </button>
          
          <button
            onClick={() => setActiveTab('permissions')}
            className={`pb-2 px-1 text-sm font-semibold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'permissions' ? 'border-teal-400 text-teal-400' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)]'
            }`}
          >
            <Shield size={16} />
            <span>{locale === 'ar' ? 'مصفوفة الصلاحيات' : 'Permissions Matrix'}</span>
          </button>

          <button
            onClick={() => setActiveTab('audit')}
            className={`pb-2 px-1 text-sm font-semibold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'audit' ? 'border-teal-400 text-teal-400' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)]'
            }`}
          >
            <History size={16} />
            <span>{locale === 'ar' ? 'سجل العمليات والرقابة' : 'Audit Logs'}</span>
          </button>
        </div>
      </div>

      {/* 1. USERS LIST VIEW */}
      {activeTab === 'users' && (
        <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-[var(--border-base)] pb-4 gap-4">
            <div>
              <h2 className="text-xl font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? 'حسابات مستخدمي النظام' : 'System User Accounts'}
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {locale === 'ar' 
                  ? 'تهيئة وتفصيل بيانات موظفي النظام، تحديد المسميات الوظيفية، إعادة تعيين كلمات المرور وتعليق الحسابات' 
                  : 'Manage system operator credentials, assign roles, reset password hashes and locks'}
              </p>
            </div>
            
            <button
              onClick={handleStartCreate}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer"
            >
              <Plus size={16} />
              <span>{locale === 'ar' ? 'إضافة مستخدم جديد' : 'Create User'}</span>
            </button>
          </div>

          {/* Search bar */}
          <div className="relative">
            <Search size={16} className="absolute left-3 top-2.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={locale === 'ar' ? 'ابحث باسم المستخدم، الاسم الكامل، المسمى الوظيفي...' : 'Search by username, fullname, role...'}
              className="w-full pl-9 pr-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          {/* Users Table */}
          <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
            <table className="w-full text-sm">
              <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                <tr>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم المستخدم' : 'Username'}</th>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'الاسم الكامل' : 'Full Name'}</th>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'المسمى الوظيفي' : 'Role'}</th>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'رقم الهاتف' : 'Phone'}</th>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'البريد الإلكتروني' : 'Email'}</th>
                  <th className="py-2 px-3 text-start w-32">{locale === 'ar' ? 'آخر دخول' : 'Last Login'}</th>
                  <th className="py-2 px-3 text-start w-24">{locale === 'ar' ? 'حالة الحساب' : 'Status'}</th>
                  <th className="py-2 px-3 text-center w-48">{locale === 'ar' ? 'العمليات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d]">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center p-8 italic text-[var(--text-muted)]">
                      {locale === 'ar' ? 'لا يوجد حسابات مطابقة للبحث.' : 'No users match criteria.'}
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map(u => (
                    <tr key={u.id} className="hover:bg-[var(--bg-surface)]/30 transition-all font-mono text-xs">
                      <td className="p-3 text-start font-bold text-teal-400">{u.username}</td>
                      <td className="p-3 text-start text-[var(--text-bright)] font-sans font-medium text-sm">{u.fullname}</td>
                      <td className="p-3 text-start font-sans">
                        <span className="px-2 py-0.5 rounded text-[10px] bg-[var(--bg-hover)] text-[var(--text-muted)] border border-[var(--border-base)]">
                          {u.role}
                        </span>
                      </td>
                      <td className="p-3 text-start text-[var(--text-muted)]">{u.phone || '-'}</td>
                      <td className="p-3 text-start text-[var(--text-muted)] font-sans">{u.email || '-'}</td>
                      <td className="p-3 text-start text-[var(--text-muted)]">
                        {u.last_login ? u.last_login.split('T')[0] : '-'}
                      </td>
                      <td className="p-3 text-start font-sans">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                          u.status === 'Active' 
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                            : 'bg-red-500/10 text-red-400 border-red-500/20'
                        }`}>
                          {u.status === 'Active' ? (locale === 'ar' ? 'نشط' : 'Active') : (locale === 'ar' ? 'معلق' : 'Suspended')}
                        </span>
                      </td>
                      <td className="p-3 text-center flex items-center justify-center gap-1.5 font-sans">
                        <button
                          onClick={() => handleStartEdit(u)}
                          className="p-1 rounded bg-[var(--bg-surface)] border border-[var(--border-base)] text-[var(--text-muted)] hover:text-[var(--text-bright)] transition-all cursor-pointer"
                          title={locale === 'ar' ? 'تعديل الملف الشخصي' : 'Edit profile'}
                        >
                          <Edit size={14} />
                        </button>
                        <button
                          onClick={() => handleStartResetPassword(u)}
                          className="p-1 rounded bg-teal-400/10 border border-teal-500/20 hover:bg-teal-400/20 text-teal-400 transition-all cursor-pointer flex items-center gap-1"
                          title={locale === 'ar' ? 'إعادة تعيين الباسورد' : 'Reset password'}
                        >
                          <Key size={12} />
                          <span className="text-[9px]">{locale === 'ar' ? 'تصفير' : 'Reset'}</span>
                        </button>
                        <button
                          onClick={() => handleToggleSuspendUser(u)}
                          className={`p-1 rounded border text-xs transition-all cursor-pointer ${
                            u.status === 'Active' 
                              ? 'bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20' 
                              : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20'
                          }`}
                          title={u.status === 'Active' ? (locale === 'ar' ? 'تعليق' : 'Suspend') : (locale === 'ar' ? 'تفعيل' : 'Activate')}
                        >
                          {u.status === 'Active' ? (locale === 'ar' ? 'تعليق' : 'Suspend') : (locale === 'ar' ? 'تفعيل' : 'Unlock')}
                        </button>
                        <button
                          onClick={() => handleDeleteUser(u)}
                          className="p-1 rounded bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 text-red-400 transition-all cursor-pointer"
                          title={locale === 'ar' ? 'حذف الحساب نهائياً' : 'Delete user'}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. PERMISSIONS MATRIX TAB */}
      {activeTab === 'permissions' && (
        <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-[var(--border-base)] pb-4 gap-4">
            <div>
              <h2 className="text-xl font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? 'مصفوفة وتعديل الصلاحيات والأذونات' : 'Role-based Permissions Matrix'}
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {locale === 'ar' 
                  ? 'اختر مسمى وظيفي لتعديل صلاحيات العرض، الإضافة، التعديل، الحذف، الطباعة والتصدير' 
                  : 'Configure feature permissions per user role across accounting modules'}
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
              <AlertCircle size={14} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
              <CheckCircle size={14} />
              <span>{success}</span>
            </div>
          )}

          <div className="flex flex-col md:flex-row gap-6">
            {/* Left selector */}
            <div className="w-full md:w-64 space-y-2 shrink-0">
              <span className="block text-xs font-semibold text-[var(--text-muted)] uppercase mb-1">
                {locale === 'ar' ? 'المسمى الوظيفي المستهدف' : 'Select Role'}
              </span>
              <div className="flex flex-col rounded-lg border border-[var(--border-base)] bg-[var(--bg-base)] overflow-hidden">
                {systemRoles.map(r => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setSelectedMatrixRole(r);
                      setError('');
                      setSuccess('');
                    }}
                    className={`px-4 py-2 text-start text-xs font-semibold transition-all border-b border-[#21262d] last:border-b-0 cursor-pointer ${
                      selectedMatrixRole === r 
                        ? 'bg-teal-500/10 text-teal-400 border-r-2 border-teal-400' 
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface)]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {/* Right matrix grid */}
            <div className="flex-1 space-y-4">
              <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                    <tr>
                      <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'الموديل المالي' : 'Feature Module'}</th>
                      <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'عرض' : 'View'}</th>
                      <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'إضافة' : 'Add'}</th>
                      <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'تعديل' : 'Edit'}</th>
                      <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'حذف' : 'Delete'}</th>
                      <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'طباعة' : 'Print'}</th>
                      <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'تصدير' : 'Export'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#21262d]">
                    {editedPermissions.map(perm => {
                      const modLabel = modulesList.find(m => m.value === perm.module_name);
                      return (
                        <tr key={perm.module_name} className="hover:bg-[var(--bg-surface)]/30 transition-all font-mono">
                          <td className="p-3 text-start font-sans font-medium text-sm text-[var(--text-bright)]">
                            {locale === 'ar' ? modLabel?.labelAr : modLabel?.labelEn}
                          </td>
                          {['can_view', 'can_add', 'can_edit', 'can_delete', 'can_print', 'can_export'].map((actKey) => {
                            const isAllowed = perm[actKey as keyof Permission] === 'Yes';
                            return (
                              <td key={actKey} className="p-3 text-center">
                                <button
                                  type="button"
                                  disabled={selectedMatrixRole === 'Administrator'}
                                  onClick={() => handlePermissionToggle(perm.module_name, actKey as keyof Permission)}
                                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all focus:outline-none border ${
                                    isAllowed 
                                      ? 'bg-teal-500/10 text-teal-400 border-teal-500/20' 
                                      : 'bg-[var(--bg-hover)]/40 text-[#484f58] border-transparent hover:border-[var(--border-base)]'
                                  } ${selectedMatrixRole === 'Administrator' ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'}`}
                                >
                                  {isAllowed ? <Check size={14} /> : <X size={14} />}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {selectedMatrixRole !== 'Administrator' && (
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={handleSavePermissions}
                    disabled={loading}
                    className="flex items-center gap-1.5 px-6 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer"
                  >
                    <span>{loading ? t('loading') : (locale === 'ar' ? 'حفظ وتحديث الصلاحيات' : 'Post Permissions Matrix')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. AUDIT CONTROL LOGS TAB */}
      {activeTab === 'audit' && (
        <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start">
          <div className="border-b border-[var(--border-base)] pb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? 'سجل الرقابة وتدقيق عمليات المستخدمين' : 'Security & System Audit Logs'}
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {locale === 'ar' 
                  ? 'تعقب ومراقبة حركات الإداريين والمحاسبين المسجلة في قاعدة البيانات' 
                  : 'Track and audit user configuration logs, password resets, database migrations'}
              </p>
            </div>
            
            <button
              onClick={fetchAuditLogs}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-muted)] transition-all cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>{locale === 'ar' ? 'تحديث السجل' : 'Refresh Logs'}</span>
            </button>
          </div>

          <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)] max-h-[500px] overflow-y-auto scrollbar">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)] sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3 text-start w-40">{locale === 'ar' ? 'التاريخ والوقت' : 'Timestamp'}</th>
                  <th className="py-2.5 px-3 text-start w-32">{locale === 'ar' ? 'المشغّل / المحاسب' : 'Operator'}</th>
                  <th className="py-2.5 px-3 text-start w-36">{locale === 'ar' ? 'نوع الحركة' : 'Action Type'}</th>
                  <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'التفاصيل والبيان' : 'Details'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d] font-mono">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center p-8 italic text-[var(--text-muted)] font-sans">
                      {locale === 'ar' ? 'لا توجد حركات مسجلة حالياً.' : 'No audit records logged yet.'}
                    </td>
                  </tr>
                ) : (
                  auditLogs.map(log => (
                    <tr key={log.id} className="hover:bg-[var(--bg-surface)]/30 transition-all">
                      <td className="p-3 text-start text-[var(--text-muted)]">{log.created_at.replace('T', ' ').substring(0, 19)}</td>
                      <td className="p-3 text-start font-bold text-teal-400 font-sans">{log.operator}</td>
                      <td className="p-3 text-start">
                        <span className="px-2 py-0.5 rounded text-[10px] bg-teal-500/10 text-teal-400 border border-teal-500/20 font-sans font-semibold">
                          {log.action_type}
                        </span>
                      </td>
                      <td className="p-3 text-start text-[var(--text-bright)] font-sans">{log.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT USER */}
      {showUserModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-scaleIn">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="text-md font-bold text-[var(--text-bright)]">
                {editMode 
                  ? (locale === 'ar' ? `تعديل ملف المستخدم: ${username}` : `Edit User Details: ${username}`)
                  : (locale === 'ar' ? 'إنشاء حساب مستخدم جديد' : 'Create New User Account')}
              </h3>
              <button onClick={() => setShowUserModal(false)} className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl cursor-pointer">&times;</button>
            </div>

            {error && (
              <div className="p-3 mx-4 mt-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
                <AlertCircle size={14} />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="p-3 mx-4 mt-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
                <CheckCircle size={14} />
                <span>{success}</span>
              </div>
            )}

            <form onSubmit={handleUserSubmit} className="p-6 space-y-4 text-start">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الاسم الكامل للموظف' : 'Full Name'}</label>
                  <input type="text" required value={fullname} onChange={(e) => setFullname(e.target.value)} placeholder="مثال: أحمد محمد" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-teal-500" />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'اسم المستخدم للدخول' : 'Username'}</label>
                  <input type="text" required disabled={editMode} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. ahmed_m" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-teal-500 font-mono disabled:opacity-55" />
                </div>
              </div>

              {!editMode && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'كلمة المرور' : 'Password'}</label>
                    <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-teal-500" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'تأكيد كلمة المرور' : 'Confirm Password'}</label>
                    <input type="password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-teal-500" />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'المسمى الوظيفي / الصلاحية' : 'User Role'}</label>
                  <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-teal-500">
                    {systemRoles.map(r => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'حالة الحساب' : 'Account Status'}</label>
                  <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-teal-500">
                    <option value="Active">{locale === 'ar' ? 'نشط / فعال' : 'Active'}</option>
                    <option value="Suspended">{locale === 'ar' ? 'معلق / Suspended' : 'Suspended'}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الهاتف' : 'Phone'}</label>
                  <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-teal-500" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-teal-500 font-mono" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'ملاحظات' : 'Notes'}</label>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-teal-500" />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="force-pwd-chg"
                  checked={forcePasswordChange}
                  onChange={(e) => setForcePasswordChange(e.target.checked)}
                  className="w-4 h-4 rounded border-[var(--border-base)] text-teal-400 focus:ring-teal-500 bg-[var(--bg-base)]"
                />
                <label htmlFor="force-pwd-chg" className="text-xs text-[var(--text-muted)] cursor-pointer">
                  {locale === 'ar' ? 'إلزام المستخدم بتغيير كلمة المرور في أول تسجيل دخول' : 'Force password change on next login'}
                </label>
              </div>

              <div className="pt-4 border-t border-[var(--border-base)] flex justify-end gap-3 bg-[var(--bg-surface)]">
                <button type="button" onClick={() => setShowUserModal(false)} className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)]">{t('cancel')}</button>
                <button type="submit" disabled={loading} className="px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer disabled:opacity-50">{loading ? t('loading') : t('save')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RESET PASSWORD */}
      {showResetModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-sm w-full overflow-hidden shadow-2xl animate-scaleIn">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="text-md font-bold text-[var(--text-bright)] flex items-center gap-1.5">
                <Key size={16} className="text-teal-400" />
                <span>{locale === 'ar' ? `تصفير كلمة مرور: ${selectedUser?.username}` : `Reset Password: ${selectedUser?.username}`}</span>
              </h3>
              <button onClick={() => setShowResetModal(false)} className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl cursor-pointer">&times;</button>
            </div>

            {error && (
              <div className="p-3 mx-4 mt-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
                <AlertCircle size={14} />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="p-3 mx-4 mt-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
                <CheckCircle size={14} />
                <span>{success}</span>
              </div>
            )}

            <form onSubmit={handleResetPasswordSubmit} className="p-6 space-y-4 text-start">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'كلمة المرور الجديدة' : 'New Password'}
                </label>
                <input
                  type="password"
                  required
                  value={resetPasswordVal}
                  onChange={(e) => setResetPasswordVal(e.target.value)}
                  placeholder={locale === 'ar' ? 'أدخل كلمة مرور جديدة وقوية' : 'Enter a secure password'}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="reset-force-pwd"
                  checked={resetForceVal}
                  onChange={(e) => setResetForceVal(e.target.checked)}
                  className="w-4 h-4 rounded border-[var(--border-base)] text-teal-400 focus:ring-teal-500 bg-[var(--bg-base)]"
                />
                <label htmlFor="reset-force-pwd" className="text-xs text-[var(--text-muted)] cursor-pointer">
                  {locale === 'ar' ? 'إلزام بتغيير الباسورد عند الدخول القادم' : 'Force change on next login'}
                </label>
              </div>

              <div className="pt-4 border-t border-[var(--border-base)] flex justify-end gap-3 bg-[var(--bg-surface)]">
                <button type="button" onClick={() => setShowResetModal(false)} className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)]">{t('cancel')}</button>
                <button type="submit" disabled={loading} className="px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer disabled:opacity-50">
                  {loading ? t('loading') : (locale === 'ar' ? 'تصفير الحساب' : 'Reset password')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
