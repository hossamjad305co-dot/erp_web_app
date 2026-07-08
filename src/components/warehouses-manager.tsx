'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import { 
  Building2, 
  Plus, 
  Edit2, 
  Trash2, 
  MapPin, 
  User, 
  Phone, 
  Check, 
  X, 
  AlertCircle, 
  CheckCircle,
  Settings
} from 'lucide-react';

interface Warehouse {
  id: number;
  warehouse_code: string;
  warehouse_name_ar: string;
  warehouse_name_en: string;
  location: string | null;
  manager_name: string | null;
  phone: string | null;
  is_default: number;
  is_active: number;
}

export default function WarehousesManager() {
  const { locale, t } = useTranslation();

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Form states
  const [isEditing, setIsEditing] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [code, setCode] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [locationStr, setLocationStr] = useState('');
  const [managerName, setManagerName] = useState('');
  const [phone, setPhone] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [isActive, setIsActive] = useState(true);

  // Modal open/close state
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    fetchWarehouses();
  }, []);

  const fetchWarehouses = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/warehouses');
      const data = await res.json();
      if (res.ok) {
        setWarehouses(data.warehouses || []);
      } else {
        setError(data.message || 'Failed to fetch warehouses');
      }
    } catch (err) {
      console.error(err);
      setError('Connection error');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCreate = () => {
    setIsEditing(false);
    setEditId(null);
    setCode('');
    setNameAr('');
    setNameEn('');
    setLocationStr('');
    setManagerName('');
    setPhone('');
    setIsDefault(false);
    setIsActive(true);
    setError('');
    setSuccess('');
    setShowModal(true);
  };

  const handleOpenEdit = (wh: Warehouse) => {
    setIsEditing(true);
    setEditId(wh.id);
    setCode(wh.warehouse_code);
    setNameAr(wh.warehouse_name_ar);
    setNameEn(wh.warehouse_name_en);
    setLocationStr(wh.location || '');
    setManagerName(wh.manager_name || '');
    setPhone(wh.phone || '');
    setIsDefault(wh.is_default === 1);
    setIsActive(wh.is_active === 1);
    setError('');
    setSuccess('');
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!code.trim() || !nameAr.trim() || !nameEn.trim()) {
      setError(locale === 'ar' ? 'يرجى ملء جميع الحقول المطلوبة' : 'Please fill all required fields');
      return;
    }

    setLoading(true);
    try {
      const url = '/api/warehouses';
      const method = isEditing ? 'PUT' : 'POST';
      const payload = {
        id: editId,
        code: code.trim(),
        name_ar: nameAr.trim(),
        name_en: nameEn.trim(),
        location: locationStr.trim(),
        managerName: managerName.trim(),
        phone: phone.trim(),
        isDefault,
        isActive
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Operation failed');
      }

      setSuccess(locale === 'ar' ? 'تم حفظ المستودع بنجاح!' : 'Warehouse saved successfully!');
      setShowModal(false);
      await fetchWarehouses();
    } catch (err: any) {
      setError(err.message || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    const confirmMsg = locale === 'ar'
      ? 'هل أنت متأكد من تعطيل/حذف هذا المستودع؟ لن يتم حذفه نهائياً من قاعدة البيانات حفاظاً على سلامة القيود والتقارير المالية.'
      : 'Are you sure you want to deactivate/delete this warehouse? It will only be deactivated to preserve historical accounting and inventory reports.';
    
    if (!window.confirm(confirmMsg)) return;

    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const res = await fetch(`/api/warehouses?id=${id}`, {
        method: 'DELETE'
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to deactivate warehouse');
      }

      setSuccess(locale === 'ar' ? 'تم تعطيل المستودع بنجاح!' : 'Warehouse deactivated successfully!');
      await fetchWarehouses();
    } catch (err: any) {
      setError(err.message || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex justify-between items-center bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 rounded-xl">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800 dark:text-white">
              {locale === 'ar' ? 'إدارة المستودعات والفروع' : 'Warehouse & Branches Management'}
            </h1>
            <p className="text-sm text-slate-500">
              {locale === 'ar' ? 'التحكم بالمستودعات ومواقع التخزين الافتراضية' : 'Manage storage locations and defaults'}
            </p>
          </div>
        </div>
        <button
          onClick={handleOpenCreate}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-medium shadow-sm transition-all"
        >
          <Plus className="w-4 h-4" />
          {locale === 'ar' ? 'إضافة مستودع جديد' : 'New Warehouse'}
        </button>
      </div>

      {/* Error & Success Messages */}
      {error && (
        <div className="flex items-center gap-2 p-4 text-red-700 bg-red-50 dark:bg-red-950/20 dark:text-red-400 rounded-xl border border-red-100 dark:border-red-900/50">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm">{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 p-4 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/20 dark:text-emerald-400 rounded-xl border border-emerald-100 dark:border-emerald-900/50">
          <CheckCircle className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm">{success}</span>
        </div>
      )}

      {/* Grid of Warehouses */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {warehouses.map((wh) => (
          <div 
            key={wh.id}
            className={`bg-white dark:bg-slate-900 rounded-2xl shadow-sm border p-6 transition-all hover:shadow-md ${
              wh.is_default 
                ? 'border-indigo-500 ring-2 ring-indigo-500/10' 
                : 'border-slate-100 dark:border-slate-800'
            }`}
          >
            <div className="flex justify-between items-start mb-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg">
                  {wh.warehouse_code}
                </span>
                {wh.is_default === 1 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded dark:bg-indigo-950/50 dark:text-indigo-400">
                    {locale === 'ar' ? 'افتراضي' : 'Default'}
                  </span>
                )}
                {wh.is_active === 0 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-red-50 text-red-600 rounded dark:bg-red-950/50 dark:text-red-400">
                    {locale === 'ar' ? 'معطل' : 'Inactive'}
                  </span>
                )}
              </div>
              <div className="flex gap-1">
                <button
                  onClick={() => handleOpenEdit(wh)}
                  className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/20 rounded-lg transition-colors"
                  title={locale === 'ar' ? 'تعديل' : 'Edit'}
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                {wh.is_default !== 1 && wh.is_active === 1 && (
                  <button
                    onClick={() => handleDelete(wh.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-colors"
                    title={locale === 'ar' ? 'تعطيل' : 'Deactivate'}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <h3 className="font-bold text-slate-800 dark:text-white text-lg mb-4">
              {locale === 'ar' ? wh.warehouse_name_ar : wh.warehouse_name_en}
            </h3>

            <div className="space-y-2 text-sm text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-slate-400" />
                <span>{wh.location || (locale === 'ar' ? 'غير محدد' : 'Not specified')}</span>
              </div>
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-slate-400" />
                <span>{wh.manager_name || (locale === 'ar' ? 'لا يوجد مسؤول' : 'No manager')}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-slate-400" />
                <span>{wh.phone || '-'}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-xl w-full max-w-lg border border-slate-100 dark:border-slate-800 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center p-6 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-800 dark:text-white">
                {isEditing 
                  ? (locale === 'ar' ? 'تعديل بيانات المستودع' : 'Edit Warehouse') 
                  : (locale === 'ar' ? 'إضافة مستودع جديد' : 'New Warehouse')
                }
              </h2>
              <button 
                onClick={() => setShowModal(false)}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    {locale === 'ar' ? 'رمز المستودع (مطلوب)' : 'Warehouse Code (Req)'}
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    required
                    placeholder="e.g. WH-02"
                    disabled={isEditing} // Code is permanent identifier usually
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-white"
                  />
                </div>
                
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isDefault}
                      onChange={(e) => setIsDefault(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                    />
                    <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
                      {locale === 'ar' ? 'مستودع افتراضي' : 'Default Warehouse'}
                    </span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  {locale === 'ar' ? 'الاسم بالعربية (مطلوب)' : 'Arabic Name (Req)'}
                </label>
                <input
                  type="text"
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  required
                  placeholder="المستودع الشرقي"
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  {locale === 'ar' ? 'الاسم بالإنجليزية (مطلوب)' : 'English Name (Req)'}
                </label>
                <input
                  type="text"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  required
                  placeholder="Eastern Warehouse"
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  {locale === 'ar' ? 'العنوان / الموقع' : 'Location'}
                </label>
                <input
                  type="text"
                  value={locationStr}
                  onChange={(e) => setLocationStr(e.target.value)}
                  placeholder="رام الله، المنطقة الصناعية"
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    {locale === 'ar' ? 'اسم المسؤول' : 'Manager Name'}
                  </label>
                  <input
                    type="text"
                    value={managerName}
                    onChange={(e) => setManagerName(e.target.value)}
                    placeholder="أحمد علي"
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    {locale === 'ar' ? 'رقم الهاتف' : 'Phone'}
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="059-XXXXXXX"
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {isEditing && (
                <div className="flex items-center gap-2 pt-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                    />
                    <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
                      {locale === 'ar' ? 'مستودع نشط ومفعل' : 'Active / Enabled'}
                    </span>
                  </label>
                </div>
              )}

              <div className="flex gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white rounded-xl text-sm font-medium shadow-sm transition-all"
                >
                  {loading ? (locale === 'ar' ? 'جاري الحفظ...' : 'Saving...') : (locale === 'ar' ? 'حفظ البيانات' : 'Save')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-2 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-sm font-medium transition-all"
                >
                  {locale === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
