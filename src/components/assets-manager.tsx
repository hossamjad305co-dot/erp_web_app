'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import { ERPFormatter } from '@/services/formatter';
import { useToast } from './toast-provider';
import { 
  Building2, Trash2, Calendar, Percent, Shield, DollarSign, ArrowRightLeft,
  FileText, Search, PlusCircle, CheckCircle, AlertCircle, RefreshCw, Eye, X
} from 'lucide-react';

interface FixedAsset {
  id: number;
  code: string;
  name_ar: string;
  name_en: string;
  category: string;
  purchase_date: string;
  purchase_cost: number;
  currency: string;
  useful_life_months: number;
  depreciation_method: string;
  depreciation_rate: number;
  accumulated_depreciation: number;
  net_book_value: number;
  asset_account: string;
  accum_deprec_account: string;
  deprec_expense_account: string;
  status: string;
  notes: string;
}

interface DeprecScheduleItem {
  id: number;
  asset_id: number;
  asset_code: string;
  asset_name_ar: string;
  asset_name_en: string;
  period_name: string;
  depreciation_amount: number;
  status: string;
  posted_date: string | null;
}

interface AssetMovement {
  id: number;
  asset_code: string;
  asset_name_ar: string;
  asset_name_en: string;
  transaction_type: string;
  transaction_date: string;
  amount: number;
  journal_id: string;
  notes: string;
}

export default function AssetsManager() {
  const { locale, t } = useTranslation();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'register' | 'deprec_run' | 'schedule_report' | 'movement_report'>('register');

  // Lists
  const [assets, setAssets] = useState<FixedAsset[]>([]);
  const [schedule, setSchedule] = useState<DeprecScheduleItem[]>([]);
  const [movements, setMovements] = useState<AssetMovement[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Selected Asset for Detail Modal
  const [selectedAsset, setSelectedAsset] = useState<FixedAsset | null>(null);
  const [assetSchedule, setAssetSchedule] = useState<DeprecScheduleItem[]>([]);
  const [assetTxHistory, setAssetTxHistory] = useState<AssetMovement[]>([]);
  const [showDetailModal, setShowDetailModal] = useState(false);

  // Form Modals Toggles
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [showDisposalModal, setShowDisposalModal] = useState(false);

  // Purchase Form Fields
  const [code, setCode] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [category, setCategory] = useState('Equipment');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().split('T')[0]);
  const [purchaseCost, setPurchaseCost] = useState('');
  const [usefulLifeMonths, setUsefulLifeMonths] = useState('60');
  const [depreciationMethod, setDepreciationMethod] = useState('Straight Line');
  const [assetAccount, setAssetAccount] = useState('');
  const [accumDeprecAccount, setAccumDeprecAccount] = useState('');
  const [deprecExpenseAccount, setDeprecExpenseAccount] = useState('');
  const [paidFromAccount, setPaidFromAccount] = useState('');
  const [purchaseNotes, setPurchaseNotes] = useState('');
  const [editingAssetId, setEditingAssetId] = useState<number | null>(null);

  // Disposal Form Fields
  const [disposalAsset, setDisposalAsset] = useState<FixedAsset | null>(null);
  const [disposalDate, setDisposalDate] = useState(new Date().toISOString().split('T')[0]);
  const [disposalType, setDisposalType] = useState('Sale'); // Sale, Write-off
  const [disposalPrice, setDisposalPrice] = useState('0');
  const [proceedsAccount, setProceedsAccount] = useState('');
  const [disposalNotes, setDisposalNotes] = useState('');

  // Monthly Depreciation Run Fields
  const [deprecPeriod, setDeprecPeriod] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  // State messages
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    fetchAssets();
    fetchAccounts();
    fetchDefaultSettings();
  }, []);

  useEffect(() => {
    if (activeTab === 'schedule_report') fetchScheduleReport();
    if (activeTab === 'movement_report') fetchMovementsReport();
  }, [activeTab]);

  const fetchAssets = async () => {
    setLoading(true);
    try {
      const url = `/api/assets?type=register&search=${encodeURIComponent(searchQuery)}&category=${categoryFilter}&status=${statusFilter}`;
      const res = await fetch(url);
      const data = await res.json();
      if (res.ok) setAssets(data.assets || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAccounts = async () => {
    try {
      const res = await fetch('/api/accounts');
      const data = await res.json();
      if (res.ok) setAccounts(data.accounts || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchDefaultSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      if (res.ok && data.settings) {
        setAssetAccount(data.settings['Fixed Asset Account'] || '');
        setAccumDeprecAccount(data.settings['Accumulated Depreciation Account'] || '');
        setDeprecExpenseAccount(data.settings['Depreciation Expense Account'] || '');
        // default paid from Cashbox
        setPaidFromAccount(data.settings['Cashbox Account'] || '1001');
        setProceedsAccount(data.settings['Cashbox Account'] || '1001');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchScheduleReport = async () => {
    try {
      const res = await fetch('/api/assets?type=schedule');
      const data = await res.json();
      if (res.ok) setSchedule(data.schedule || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchMovementsReport = async () => {
    try {
      const res = await fetch('/api/assets?type=movements');
      const data = await res.json();
      if (res.ok) setMovements(data.movements || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAssetDetails = async (id: number) => {
    try {
      const res = await fetch(`/api/assets?id=${id}`);
      const data = await res.json();
      if (res.ok) {
        setSelectedAsset(data.asset);
        setAssetSchedule(data.schedule || []);
        setAssetTxHistory(data.transactions || []);
        setShowDetailModal(true);
      } else {
        showToast(data.message || (locale === 'ar' ? 'فشل تحميل تفاصيل الأصل' : 'Failed to fetch asset details'), 'error');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenNewPurchase = () => {
    setEditingAssetId(null);
    setCode('');
    setNameAr('');
    setNameEn('');
    setPurchaseCost('');
    setPurchaseNotes('');
    setPurchaseDate(new Date().toISOString().split('T')[0]);
    setUsefulLifeMonths('60');
    setDepreciationMethod('Straight Line');
    fetchDefaultSettings();
    setShowPurchaseModal(true);
  };

  const handleEditAsset = (asset: FixedAsset) => {
    setEditingAssetId(asset.id);
    setCode(asset.code);
    setNameAr(asset.name_ar);
    setNameEn(asset.name_en);
    setCategory(asset.category);
    setPurchaseDate(asset.purchase_date);
    setPurchaseCost(String(asset.purchase_cost));
    setUsefulLifeMonths(String(asset.useful_life_months));
    setDepreciationMethod(asset.depreciation_method);
    setAssetAccount(asset.asset_account);
    setAccumDeprecAccount(asset.accum_deprec_account);
    setDeprecExpenseAccount(asset.deprec_expense_account);
    setPaidFromAccount(asset.currency || '1001'); // Fallback paidFromAccount
    setPurchaseNotes(asset.notes || '');
    setShowPurchaseModal(true);
  };

  const handlePurchaseSubmit = async (e: React.FormEvent, forceCritical = false) => {
    if (e) e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const url = '/api/assets';
      const method = editingAssetId ? 'PUT' : 'POST';
      const payload: any = {
        code,
        nameAr,
        nameEn,
        category,
        purchaseDate,
        purchaseCost: Number(purchaseCost),
        usefulLifeMonths: Number(usefulLifeMonths),
        depreciationMethod,
        assetAccount,
        accumDeprecAccount,
        deprecExpenseAccount,
        paidFromAccount,
        notes: purchaseNotes
      };

      if (editingAssetId) {
        payload.id = editingAssetId;
        payload.action = 'edit';
        if (forceCritical) {
          payload.forceEditCritical = true;
        }
      } else {
        payload.action = 'purchase';
      }

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (res.status === 409 && data.requiresForce) {
        setLoading(false);
        const confirmMsg = locale === 'ar'
          ? 'لقد تم ترحيل إهلاكات بالفعل لهذا الأصل. هل أنت متأكد من تعديل الحقول الحساسة وإعادة توزيع القيمة المتبقية؟'
          : 'Depreciation has already been posted. Are you sure you want to force editing critical fields and redistribute remaining net book value?';
        if (confirm(confirmMsg)) {
          handlePurchaseSubmit(null as any, true);
        }
        return;
      }

      if (!res.ok) throw new Error(data.message || 'Error saving asset');

      if (editingAssetId) {
        setSuccess(locale === 'ar' ? 'تم تعديل الأصل الثابت وإعادة احتساب الإهلاكات بنجاح' : 'Fixed asset updated and schedule recalculated successfully');
      } else {
        setSuccess(locale === 'ar' ? `تم تسجيل أصل ثابت جديد وترحيل قيد الشراء بنجاح: ${data.journalId}` : `Asset registered and purchase JV posted: ${data.journalId}`);
      }

      setShowPurchaseModal(false);
      setEditingAssetId(null);
      setCode('');
      setNameAr('');
      setNameEn('');
      setPurchaseCost('');
      setPurchaseNotes('');
      fetchAssets();
    } catch (err: any) {
      setError(err.message || 'Error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleDepreciateRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const res = await fetch('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'depreciate',
          period: deprecPeriod
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error running depreciation');

      setSuccess(data.message);
      fetchAssets();
    } catch (err: any) {
      setError(err.message || 'Error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleReverseDepreciate = async () => {
    const confirmMsg = locale === 'ar' ? `هل أنت متأكد من إلغاء وإلغاء ترحيل استهلاك الفترة ${deprecPeriod}؟` : `Are you sure you want to reverse depreciation for period ${deprecPeriod}?`;
    if (!confirm(confirmMsg)) return;

    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const res = await fetch('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reverse_deprec',
          period: deprecPeriod
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error reversing depreciation');

      setSuccess(data.message);
      fetchAssets();
    } catch (err: any) {
      setError(err.message || 'Error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleDisposalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disposalAsset) return;
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const res = await fetch('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dispose',
          assetId: disposalAsset.id,
          disposalDate,
          disposalType,
          disposalPrice: Number(disposalPrice),
          paidToAccount: proceedsAccount,
          notes: disposalNotes
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error recording disposal');

      setSuccess(locale === 'ar' ? `تم استبعاد الأصل وترحيل القيد بنجاح: ${data.journalId}` : `Asset disposed. Journal JV posted: ${data.journalId}`);
      setShowDisposalModal(false);
      setDisposalAsset(null);
      setDisposalPrice('0');
      setDisposalNotes('');
      fetchAssets();
    } catch (err: any) {
      setError(err.message || 'Error occurred');
    } finally {
      setLoading(false);
    }
  };

  const startDisposal = (asset: FixedAsset) => {
    setDisposalAsset(asset);
    setShowDisposalModal(true);
  };

  const totalCostValue = assets.reduce((sum, item) => sum + (item.purchase_cost || 0), 0);
  const totalAccumDeprec = assets.reduce((sum, item) => sum + (item.accumulated_depreciation || 0), 0);
  const totalNbv = assets.reduce((sum, item) => sum + (item.net_book_value || 0), 0);

  return (
    <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start">
      {/* Title Header */}
      <div className="border-b border-[var(--border-base)] pb-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-2">
          <Building2 className="text-teal-400" size={24} />
          <div>
            <h2 className="text-xl font-bold text-[var(--text-bright)]">
              {locale === 'ar' ? 'إدارة الأصول الثابتة والاستهلاكات' : 'Fixed Assets & Depreciation Registry'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {locale === 'ar' 
                ? 'إدارة سجلات الأصول الثابتة، شراء واستبعاد الأصول، وحساب وإثبات إهلاكاتها المحاسبية الشهرية آلياً' 
                : 'Scaffold capital fixed assets, configure Straight-line methods, track Net Book Value, and run monthly depreciation JVs'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleOpenNewPurchase}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-xs font-semibold cursor-pointer transition-all"
          >
            <PlusCircle size={14} />
            {locale === 'ar' ? 'شراء أصل جديد' : 'Purchase Fixed Asset'}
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

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs font-mono">
        <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-1">
          <span className="text-[var(--text-muted)] font-sans font-semibold">{locale === 'ar' ? 'عدد الأصول النشطة' : 'Active Assets'}</span>
          <div className="text-xl font-black text-teal-400">
            {assets.filter(a => a.status === 'Active').length} / {assets.length}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-1">
          <span className="text-[var(--text-muted)] font-sans font-semibold">{locale === 'ar' ? 'التكلفة الإجمالية التاريخية' : 'Total Asset Cost'}</span>
          <div className="text-xl font-black text-[var(--text-bright)]">
            {ERPFormatter.formatNumber(totalCostValue, locale, 2)} ₪
          </div>
        </div>

        <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-1">
          <span className="text-[var(--text-muted)] font-sans font-semibold">{locale === 'ar' ? 'مجمع الاستهلاك المتراكم' : 'Accumulated Depreciation'}</span>
          <div className="text-xl font-black text-amber-500">
            {ERPFormatter.formatNumber(totalAccumDeprec, locale, 2)} ₪
          </div>
        </div>

        <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-1">
          <span className="text-[var(--text-muted)] font-sans font-semibold">{locale === 'ar' ? 'صافي القيمة الدفترية' : 'Net Book Value (NBV)'}</span>
          <div className="text-xl font-black text-emerald-400">
            {ERPFormatter.formatNumber(totalNbv, locale, 2)} ₪
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[var(--border-base)] gap-2">
        <button
          onClick={() => setActiveTab('register')}
          className={`px-4 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
            activeTab === 'register' ? 'border-teal-400 text-teal-400' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)]'
          }`}
        >
          {locale === 'ar' ? 'سجل الأصول الثابتة' : 'Fixed Asset Register'}
        </button>
        <button
          onClick={() => setActiveTab('deprec_run')}
          className={`px-4 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
            activeTab === 'deprec_run' ? 'border-teal-400 text-teal-400' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)]'
          }`}
        >
          {locale === 'ar' ? 'تشغيل الإهلاك الشهري' : 'Monthly Depreciation Runs'}
        </button>
        <button
          onClick={() => setActiveTab('schedule_report')}
          className={`px-4 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
            activeTab === 'schedule_report' ? 'border-teal-400 text-teal-400' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)]'
          }`}
        >
          {locale === 'ar' ? 'جدول اهتلاكات الأصول مخطط/مرحل' : 'Depreciation Schedule'}
        </button>
        <button
          onClick={() => setActiveTab('movement_report')}
          className={`px-4 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
            activeTab === 'movement_report' ? 'border-teal-400 text-teal-400' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)]'
          }`}
        >
          {locale === 'ar' ? 'حركة الأصول وتقرير الاستبعاد' : 'Asset Movement History'}
        </button>
      </div>

      {/* 1. REGISTER PANEL */}
      {activeTab === 'register' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="grid grid-cols-4 gap-2 items-end">
            <div className="col-span-2">
              <label className="block text-[10px] text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'بحث باسم الأصل أو الرمز' : 'Search Asset Name/Code'}</label>
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-2.5 text-[var(--text-muted)]" />
                <input
                  type="text"
                  placeholder={locale === 'ar' ? 'بحث...' : 'Search...'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الفئة' : 'Category'}</label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
              >
                <option value="">{locale === 'ar' ? 'الكل' : 'All Categories'}</option>
                <option value="Properties">{locale === 'ar' ? 'عقارات وأراضي / Real Estate' : 'Real Estate'}</option>
                <option value="Vehicles">{locale === 'ar' ? 'سيارات ومركبات / Vehicles' : 'Vehicles'}</option>
                <option value="Equipment">{locale === 'ar' ? 'آلات ومعدات / Machinery' : 'Machinery'}</option>
                <option value="Computers">{locale === 'ar' ? 'أجهزة حاسوب وتكنولوجيا / IT & Computers' : 'IT & Computers'}</option>
                <option value="Furniture">{locale === 'ar' ? 'أثاث ومكاتب / Furniture' : 'Furniture'}</option>
              </select>
            </div>

            <div className="flex gap-2">
              <button
                onClick={fetchAssets}
                className="flex-1 py-1.5 bg-[var(--bg-hover)] hover:bg-[var(--bg-hover)] text-[var(--text-bright)] text-xs font-semibold rounded-lg cursor-pointer transition-all flex items-center justify-center gap-1"
              >
                <RefreshCw size={12} />
                {locale === 'ar' ? 'تحديث' : 'Refresh'}
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
            <table className="w-full text-xs text-start">
              <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'رمز الأصل' : 'Code'}</th>
                  <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'الاسم' : 'Asset Name'}</th>
                  <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'التاريخ' : 'Purchase Date'}</th>
                  <th className="py-2.5 px-3 text-end">{locale === 'ar' ? 'التكلفة التاريخية' : 'Cost'}</th>
                  <th className="py-2.5 px-3 text-end">{locale === 'ar' ? 'مجمع الاستهلاك' : 'Accumulated'}</th>
                  <th className="py-2.5 px-3 text-end">{locale === 'ar' ? 'القيمة الدفترية' : 'Net Book Value'}</th>
                  <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'العمليات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d] font-mono">
                {assets.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-[var(--text-muted)] font-sans">
                      {locale === 'ar' ? 'لا يوجد أصول ثابتة مسجلة في النظام' : 'No assets registered yet'}
                    </td>
                  </tr>
                ) : (
                  assets.map(asset => (
                    <tr key={asset.id} className="hover:bg-[var(--bg-surface)]/40 transition-all">
                      <td className="p-3 font-bold text-teal-400 text-start">{asset.code}</td>
                      <td className="p-3 text-start font-sans">
                        <span className="font-semibold text-[var(--text-bright)]">
                          {locale === 'ar' ? asset.name_ar : asset.name_en}
                        </span>
                        <span className="block text-[10px] text-[var(--text-muted)]">{asset.category} ({asset.depreciation_method})</span>
                      </td>
                      <td className="p-3 text-center text-[var(--text-muted)]">{asset.purchase_date}</td>
                      <td className="p-3 text-end text-[var(--text-bright)]">{Number(asset.purchase_cost || 0).toFixed(2)} ₪</td>
                      <td className="p-3 text-end text-amber-500">{Number(asset.accumulated_depreciation || 0).toFixed(2)} ₪</td>
                      <td className="p-3 text-end text-emerald-400 font-bold">{Number(asset.net_book_value || 0).toFixed(2)} ₪</td>
                      <td className="p-3 text-center">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-sans font-bold ${
                          asset.status === 'Active' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                          asset.status === 'Fully Depreciated' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' :
                          'bg-red-500/10 text-red-400 border border-red-500/20'
                        }`}>
                          {asset.status}
                        </span>
                      </td>
                      <td className="p-3 text-center font-sans flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => fetchAssetDetails(asset.id)}
                          className="p-1 rounded bg-[var(--bg-hover)] text-teal-400 hover:bg-[var(--bg-hover)] cursor-pointer"
                          title={locale === 'ar' ? 'عرض السجل والجدولة' : 'View Schedule & History'}
                        >
                          <Eye size={12} />
                        </button>
                        <button
                          onClick={() => handleEditAsset(asset)}
                          className="px-2 py-0.5 rounded border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-teal-400 font-bold text-[10px] cursor-pointer"
                        >
                          {locale === 'ar' ? 'تعديل' : 'Edit'}
                        </button>
                        {asset.status === 'Active' && (
                          <button
                            onClick={() => startDisposal(asset)}
                            className="px-2 py-0.5 rounded bg-red-500/10 hover:bg-red-500/25 text-red-400 font-bold text-[10px] cursor-pointer"
                          >
                            {locale === 'ar' ? 'استبعاد / بيع' : 'Dispose / Sell'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. DEPRECIATION RUN WORKSPACE */}
      {activeTab === 'deprec_run' && (
        <div className="max-w-md mx-auto p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-6">
          <div className="border-b border-[var(--border-base)] pb-3 text-start">
            <h3 className="font-bold text-teal-400 text-sm">{locale === 'ar' ? 'إجراء إهتلاكات الدورة المحاسبية' : 'Run Monthly Depreciation Period'}</h3>
            <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
              {locale === 'ar' 
                ? 'سيقوم النظام بترحيل قيود الاستهلاك لجميع الأصول النشطة المؤهلة لهذه الفترة تلقائياً' 
                : 'Will run planned entries, credit contra Accumulated Depreciation and debit Depreciation Expense JVs'}
            </p>
          </div>

          <form onSubmit={handleDepreciateRun} className="space-y-4 text-xs">
            <div>
              <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'الفترة المحاسبية (السنة-الشهر)' : 'Accounting Period (YYYY-MM)'}</label>
              <input
                type="text"
                required
                value={deprecPeriod}
                onChange={(e) => setDeprecPeriod(e.target.value)}
                placeholder="e.g. 2026-06"
                className="w-full px-3 py-2 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] font-mono focus:outline-none"
              />
            </div>

            <div className="p-3 bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-lg text-start leading-relaxed text-[var(--text-muted)]">
              <p>
                {locale === 'ar' 
                  ? '* سيقوم النظام بالبحث عن البنود المجدولة المخططة (Planned) لهذه الفترة والنشطة، ثم يقوم بترحيل قيد محاسبي:'
                  : '* System will scan scheduled rows for period, and post double-entry voucher:'}
              </p>
              <p className="font-bold text-[var(--text-bright)] mt-1 font-mono">
                Debit: Depreciation Expense Account
              </p>
              <p className="font-bold text-[var(--text-bright)] font-mono">
                Credit: Accumulated Depreciation Account
              </p>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={handleReverseDepreciate}
                disabled={loading}
                className="flex-1 py-2 border border-[var(--border-base)] hover:border-red-500/50 hover:bg-red-500/10 text-red-400 rounded-lg cursor-pointer font-bold disabled:opacity-50"
              >
                {locale === 'ar' ? 'إلغاء ترحيل الفترة' : 'Reverse Period Run'}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg cursor-pointer font-bold disabled:opacity-50"
              >
                {loading ? (locale === 'ar' ? 'جاري التشغيل...' : 'Processing...') : (locale === 'ar' ? 'تشغيل وتثبيت الإهلاك' : 'Run Depreciation')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 3. SCHEDULE REPORT */}
      {activeTab === 'schedule_report' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-teal-400">{locale === 'ar' ? 'تفاصيل جدول الاهتلاك المخطط والمرحل' : 'Asset Depreciation Schedule Report'}</h3>
            <button onClick={fetchScheduleReport} className="p-1 px-2.5 rounded bg-[var(--bg-hover)] text-xs hover:bg-[var(--bg-hover)] cursor-pointer flex items-center gap-1 text-[var(--text-bright)] font-semibold"><RefreshCw size={10}/> {locale === 'ar' ? 'تحديث' : 'Refresh'}</button>
          </div>

          <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
            <table className="w-full text-xs text-start">
              <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'رمز الأصل' : 'Asset Code'}</th>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم الأصل' : 'Name'}</th>
                  <th className="py-2 px-3 text-center">{locale === 'ar' ? 'الفترة' : 'Period'}</th>
                  <th className="py-2 px-3 text-end">{locale === 'ar' ? 'قيمة قسط الإهلاك' : 'Deprec Amount'}</th>
                  <th className="py-2 px-3 text-center">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th className="py-2 px-3 text-center">{locale === 'ar' ? 'تاريخ الترحيل' : 'Posted Date'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d] font-mono">
                {schedule.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-[var(--text-muted)] font-sans">
                      {locale === 'ar' ? 'لا يوجد تفاصيل جدولة مسجلة' : 'No depreciation schedule entries found'}
                    </td>
                  </tr>
                ) : (
                  schedule.map(item => (
                    <tr key={item.id} className="hover:bg-[var(--bg-surface)]/30">
                      <td className="p-2 font-bold text-teal-400 text-start">{item.asset_code}</td>
                      <td className="p-2 text-start font-sans text-[var(--text-bright)]">{locale === 'ar' ? item.asset_name_ar : item.asset_name_en}</td>
                      <td className="p-2 text-center text-amber-500 font-bold">{item.period_name}</td>
                      <td className="p-2 text-end text-[var(--text-bright)]">{item.depreciation_amount.toFixed(2)} ₪</td>
                      <td className="p-2 text-center">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-sans font-bold ${
                          item.status === 'Posted' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20'
                        }`}>
                          {item.status}
                        </span>
                      </td>
                      <td className="p-2 text-center text-[var(--text-muted)]">{item.posted_date || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. MOVEMENT REPORT */}
      {activeTab === 'movement_report' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-teal-400">{locale === 'ar' ? 'تقرير العمليات التاريخية للأصول' : 'Asset Transactions & Movement History'}</h3>
            <button onClick={fetchMovementsReport} className="p-1 px-2.5 rounded bg-[var(--bg-hover)] text-xs hover:bg-[var(--bg-hover)] cursor-pointer flex items-center gap-1 text-[var(--text-bright)] font-semibold"><RefreshCw size={10}/> {locale === 'ar' ? 'تحديث' : 'Refresh'}</button>
          </div>

          <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
            <table className="w-full text-xs text-start">
              <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'تاريخ العملية' : 'Date'}</th>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'رمز الأصل' : 'Asset Code'}</th>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم الأصل' : 'Asset Name'}</th>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'نوع الحركة' : 'Type'}</th>
                  <th className="py-2 px-3 text-end">{locale === 'ar' ? 'المبلغ' : 'Amount'}</th>
                  <th className="py-2 px-3 text-center">{locale === 'ar' ? 'رقم القيد المحاسبي' : 'JV Link'}</th>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'البيان / ملاحظات' : 'Notes'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d] font-mono">
                {movements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-[var(--text-muted)] font-sans">
                      {locale === 'ar' ? 'لا يوجد حركات مسجلة' : 'No asset transactions found'}
                    </td>
                  </tr>
                ) : (
                  movements.map(item => (
                    <tr key={item.id} className="hover:bg-[var(--bg-surface)]/30">
                      <td className="p-2 text-start text-[var(--text-muted)]">{item.transaction_date}</td>
                      <td className="p-2 font-bold text-teal-400 text-start">{item.asset_code}</td>
                      <td className="p-2 text-start font-sans text-[var(--text-bright)]">{locale === 'ar' ? item.asset_name_ar : item.asset_name_en}</td>
                      <td className="p-2 text-start font-sans font-semibold text-amber-400">{item.transaction_type}</td>
                      <td className="p-2 text-end text-[var(--text-bright)]">{item.amount.toFixed(2)} ₪</td>
                      <td className="p-2 text-center text-teal-400 font-bold">{item.journal_id || '-'}</td>
                      <td className="p-2 text-start text-[var(--text-muted)] font-sans max-w-xs truncate" title={item.notes}>{item.notes || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DETAIL MODAL */}
      {showDetailModal && selectedAsset && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-3xl w-full overflow-hidden shadow-2xl animate-scaleIn text-xs">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? `بطاقة الأصل الثابت: ${selectedAsset.name_ar} (${selectedAsset.code})` : `Asset Details: ${selectedAsset.name_en} (${selectedAsset.code})`}
              </h3>
              <button onClick={() => { setShowDetailModal(false); setSelectedAsset(null); }} className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl cursor-pointer">✕</button>
            </div>

            <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
              {/* Asset Metadata Grid */}
              <div className="grid grid-cols-3 gap-4 border border-[var(--border-base)] p-4 rounded-lg bg-[var(--bg-base)]">
                <div>
                  <span className="text-[var(--text-muted)] block mb-0.5">{locale === 'ar' ? 'التكلفة التاريخية' : 'Original Cost'}</span>
                  <span className="font-bold text-sm text-[var(--text-bright)] font-mono">{Number(selectedAsset.purchase_cost || 0).toFixed(2)} ₪</span>
                </div>
                <div>
                  <span className="text-[var(--text-muted)] block mb-0.5">{locale === 'ar' ? 'مجمع الاستهلاك' : 'Accumulated Depreciation'}</span>
                  <span className="font-bold text-sm text-amber-500 font-mono">{Number(selectedAsset.accumulated_depreciation || 0).toFixed(2)} ₪</span>
                </div>
                <div>
                  <span className="text-[var(--text-muted)] block mb-0.5">{locale === 'ar' ? 'القيمة الدفترية الحالية' : 'Net Book Value (NBV)'}</span>
                  <span className="font-bold text-sm text-emerald-400 font-mono">{Number(selectedAsset.net_book_value || 0).toFixed(2)} ₪</span>
                </div>
                <div>
                  <span className="text-[var(--text-muted)] block mb-0.5">{locale === 'ar' ? 'تاريخ الشراء' : 'Purchase Date'}</span>
                  <span className="text-[var(--text-bright)]">{selectedAsset.purchase_date}</span>
                </div>
                <div>
                  <span className="text-[var(--text-muted)] block mb-0.5">{locale === 'ar' ? 'طريقة الاستهلاك / العمر الإنتاجي' : 'Method / Useful Life'}</span>
                  <span className="text-[var(--text-bright)]">{selectedAsset.depreciation_method} ({selectedAsset.useful_life_months} {locale === 'ar' ? 'شهر' : 'months'})</span>
                </div>
                <div>
                  <span className="text-[var(--text-muted)] block mb-0.5">{locale === 'ar' ? 'الحالة الحالية أصل' : 'Asset Status'}</span>
                  <span className="px-1.5 py-0.2 rounded font-bold bg-teal-400/10 text-teal-400 border border-teal-400/20">{selectedAsset.status}</span>
                </div>
              </div>

              {/* Grid of accounts mapping */}
              <div className="grid grid-cols-3 gap-4 text-[10px] text-[var(--text-muted)] border-b border-[var(--border-base)] pb-4 font-mono">
                <div>{locale === 'ar' ? 'حساب الأصل: ' : 'Asset Account: '} <span className="text-[var(--text-bright)]">{selectedAsset.asset_account}</span></div>
                <div>{locale === 'ar' ? 'حساب مجمع الاستهلاك: ' : 'Accum Account: '} <span className="text-[var(--text-bright)]">{selectedAsset.accum_deprec_account}</span></div>
                <div>{locale === 'ar' ? 'حساب مصروف الإهلاك: ' : 'Expense Account: '} <span className="text-[var(--text-bright)]">{selectedAsset.deprec_expense_account}</span></div>
              </div>

              {/* Depreciation Schedule list in modal */}
              <div className="space-y-2 text-start">
                <h4 className="font-bold text-teal-400 border-b border-[var(--border-base)] pb-1.5">{locale === 'ar' ? 'جدولة اهتلاكات قادمة وسابقة' : 'Planned / Posted Depreciation Schedule'}</h4>
                <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)] max-h-48 overflow-y-auto">
                  <table className="w-full text-xs font-mono">
                    <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2 px-3 text-start">{locale === 'ar' ? 'الفترة' : 'Period'}</th>
                        <th className="py-2 px-3 text-end">{locale === 'ar' ? 'القيمة' : 'Amount'}</th>
                        <th className="py-2 px-3 text-center">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                        <th className="py-2 px-3 text-center">{locale === 'ar' ? 'تاريخ الترحيل' : 'Posted Date'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#21262d]">
                      {assetSchedule.map(item => (
                        <tr key={item.id} className="hover:bg-[var(--bg-surface)]/30">
                          <td className="p-2 text-start font-bold text-amber-500">{item.period_name}</td>
                          <td className="p-2 text-end text-[var(--text-bright)]">{item.depreciation_amount.toFixed(2)} ₪</td>
                          <td className="p-2 text-center">
                            <span className={`px-1.5 py-0.2 rounded text-[9px] font-sans font-bold ${
                              item.status === 'Posted' ? 'bg-emerald-500/10 text-emerald-400' :
                              item.status === 'Cancelled' ? 'bg-red-500/10 text-red-400' :
                              'bg-yellow-500/10 text-yellow-400'
                            }`}>{item.status}</span>
                          </td>
                          <td className="p-2 text-center text-[var(--text-muted)]">{item.posted_date || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Transactions list in modal */}
              <div className="space-y-2 text-start">
                <h4 className="font-bold text-teal-400 border-b border-[var(--border-base)] pb-1.5">{locale === 'ar' ? 'سجل العمليات والقيود التاريخية' : 'Transactions & Journal Entries'}</h4>
                <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)] max-h-48 overflow-y-auto">
                  <table className="w-full text-xs font-mono">
                    <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2 px-3 text-start">{locale === 'ar' ? 'التاريخ' : 'Date'}</th>
                        <th className="py-2 px-3 text-start">{locale === 'ar' ? 'العملية' : 'Type'}</th>
                        <th className="py-2 px-3 text-end">{locale === 'ar' ? 'القيمة' : 'Amount'}</th>
                        <th className="py-2 px-3 text-center">{locale === 'ar' ? 'رقم القيد' : 'JV'}</th>
                        <th className="py-2 px-3 text-start">{locale === 'ar' ? 'البيان' : 'Notes'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#21262d]">
                      {assetTxHistory.map(item => (
                        <tr key={item.id} className="hover:bg-[var(--bg-surface)]/30">
                          <td className="p-2 text-start text-[var(--text-muted)]">{item.transaction_date}</td>
                          <td className="p-2 text-start font-bold text-amber-500">{item.transaction_type}</td>
                          <td className="p-2 text-end text-[var(--text-bright)]">{item.amount.toFixed(2)} ₪</td>
                          <td className="p-2 text-center text-teal-400 font-bold">{item.journal_id}</td>
                          <td className="p-2 text-start text-[var(--text-muted)] max-w-xs truncate" title={item.notes}>{item.notes || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PURCHASE MODAL */}
      {showPurchaseModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-scaleIn text-xs">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="font-bold text-[var(--text-bright)]">
                {editingAssetId 
                  ? (locale === 'ar' ? 'تعديل وتحديث الأصل الثابت' : 'Edit Fixed Asset')
                  : (locale === 'ar' ? 'إدخال وتسجيل شراء أصل ثابت جديد' : 'Purchase Fixed Asset')}
              </h3>
              <button onClick={() => setShowPurchaseModal(false)} className="text-[var(--text-muted)] text-xl cursor-pointer">✕</button>
            </div>
            <form onSubmit={(e) => handlePurchaseSubmit(e, false)} className="p-6 space-y-4 text-start">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'رمز الأصل' : 'Asset Code'}</label>
                  <input type="text" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. FA-101" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none" />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'فئة الأصل' : 'Asset Category'}</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none">
                    <option value="Properties">{locale === 'ar' ? 'عقارات وأراضي / Real Estate' : 'Real Estate'}</option>
                    <option value="Vehicles">{locale === 'ar' ? 'سيارات ومركبات / Vehicles' : 'Vehicles'}</option>
                    <option value="Equipment">{locale === 'ar' ? 'آلات ومعدات / Machinery' : 'Machinery'}</option>
                    <option value="Computers">{locale === 'ar' ? 'أجهزة حاسوب وتكنولوجيا / IT & Computers' : 'IT & Computers'}</option>
                    <option value="Furniture">{locale === 'ar' ? 'أثاث ومكاتب / Furniture' : 'Furniture'}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'الاسم الكامل (عربي)' : 'Name (Arabic)'}</label>
                  <input type="text" required value={nameAr} onChange={(e) => setNameAr(e.target.value)} placeholder="رافعة بضائع يدوية" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'الاسم الكامل (إنجليزي)' : 'Name (English)'}</label>
                  <input type="text" required value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Manual forklift" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'التكلفة التاريخية' : 'Purchase Cost (₪)'}</label>
                  <input type="number" required value={purchaseCost} onChange={(e) => setPurchaseCost(e.target.value)} placeholder="5000" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none" />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'تاريخ الشراء' : 'Purchase Date'}</label>
                  <input type="date" required value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'العمر الإنتاجي (شهور)' : 'Useful Life (months)'}</label>
                  <input type="number" required value={usefulLifeMonths} onChange={(e) => setUsefulLifeMonths(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'حساب الأصل الثابت' : 'Asset Ledger Account'}</label>
                  <select value={assetAccount} onChange={(e) => setAssetAccount(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none">
                    {accounts.map(acc => (
                      <option key={acc.account_code} value={acc.account_code}>{acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'حساب مجمع الاستهلاك' : 'Accumulated Account'}</label>
                  <select value={accumDeprecAccount} onChange={(e) => setAccumDeprecAccount(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none">
                    {accounts.map(acc => (
                      <option key={acc.account_code} value={acc.account_code}>{acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'حساب مصروف الإهلاك' : 'Deprec Expense Account'}</label>
                  <select value={deprecExpenseAccount} onChange={(e) => setDeprecExpenseAccount(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none">
                    {accounts.map(acc => (
                      <option key={acc.account_code} value={acc.account_code}>{acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'تم الشراء والدفع من' : 'Paid From Account'}</label>
                  <select value={paidFromAccount} onChange={(e) => setPaidFromAccount(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none">
                    {accounts.map(acc => (
                      <option key={acc.account_code} value={acc.account_code}>{acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'طريقة حساب الاستهلاك' : 'Depreciation Method'}</label>
                <select value={depreciationMethod} onChange={(e) => setDepreciationMethod(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none">
                  <option value="Straight Line">{locale === 'ar' ? 'القسط الثابت / Straight Line Method' : 'Straight Line Method'}</option>
                  <option value="Manual">{locale === 'ar' ? 'استهلاك يدوي / Manual Depreciation' : 'Manual Depreciation'}</option>
                </select>
              </div>

              <div>
                <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'البيان / ملاحظات الشراء' : 'Description / Notes'}</label>
                <textarea rows={2} value={purchaseNotes} onChange={(e) => setPurchaseNotes(e.target.value)} placeholder={locale === 'ar' ? 'تفاصيل عن الشركة المصنعة أو الفاتورة...' : 'Supplier invoice details...'} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"></textarea>
              </div>

              <div className="pt-4 border-t border-[var(--border-base)] flex justify-end gap-2 bg-[var(--bg-base)]/30 p-4 rounded-xl">
                <button type="button" onClick={() => setShowPurchaseModal(false)} className="px-4 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--text-bright)] rounded-lg cursor-pointer font-semibold">{locale === 'ar' ? 'إلغاء' : 'Cancel'}</button>
                <button type="submit" disabled={loading} className="px-5 py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg cursor-pointer font-semibold disabled:opacity-50">
                  {loading 
                    ? (locale === 'ar' ? 'جاري الحفظ...' : 'Saving...') 
                    : (editingAssetId 
                      ? (locale === 'ar' ? 'حفظ التعديلات' : 'Save Changes') 
                      : (locale === 'ar' ? 'ترحيل وإثبات' : 'Post Purchase'))}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DISPOSAL MODAL */}
      {showDisposalModal && disposalAsset && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-md w-full overflow-hidden shadow-2xl animate-scaleIn text-xs">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? `استبعاد أصل ثابت: ${disposalAsset.name_ar}` : `Dispose Fixed Asset: ${disposalAsset.name_en}`}
              </h3>
              <button onClick={() => { setShowDisposalModal(false); setDisposalAsset(null); }} className="text-[var(--text-muted)] text-xl cursor-pointer">✕</button>
            </div>
            <form onSubmit={handleDisposalSubmit} className="p-6 space-y-4 text-start">
              {/* Asset short details */}
              <div className="p-3 bg-[var(--bg-base)] border border-[var(--border-base)] rounded-lg leading-relaxed text-[var(--text-muted)]">
                <div>{locale === 'ar' ? 'القيمة التاريخية للأصل:' : 'Original Asset Cost:'} <span className="font-bold text-[var(--text-bright)]">{disposalAsset.purchase_cost} ₪</span></div>
                <div>{locale === 'ar' ? 'مجمع الاستهلاك المتراكم:' : 'Accumulated Depreciation:'} <span className="font-bold text-[var(--text-bright)]">{disposalAsset.accumulated_depreciation || 0} ₪</span></div>
                <div>{locale === 'ar' ? 'صافي القيمة الدفترية الحالية (NBV):' : 'Net Book Value (NBV):'} <span className="font-bold text-[var(--text-bright)]">{disposalAsset.net_book_value} ₪</span></div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'نوع الاستبعاد' : 'Disposal Type'}</label>
                  <select value={disposalType} onChange={(e) => setDisposalType(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none">
                    <option value="Sale">{locale === 'ar' ? 'بيع الأصل / Sale' : 'Sale'}</option>
                    <option value="Write-off">{locale === 'ar' ? 'شطب وتخريد الأصل / Scrap' : 'Scrap'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'تاريخ الاستبعاد' : 'Disposal Date'}</label>
                  <input type="date" required value={disposalDate} onChange={(e) => setDisposalDate(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none" />
                </div>
              </div>

              {disposalType === 'Sale' && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'سعر بيع الأصل (₪)' : 'Sale Price (₪)'}</label>
                    <input type="number" required value={disposalPrice} onChange={(e) => setDisposalPrice(e.target.value)} placeholder="3000" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'إيداع ثمن البيع في' : 'Receiving Ledger'}</label>
                    <select value={proceedsAccount} onChange={(e) => setProceedsAccount(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none">
                      {accounts.map(acc => (
                        <option key={acc.account_code} value={acc.account_code}>{acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Estimate gain or loss */}
              {disposalType === 'Sale' && disposalPrice && (
                <div className="p-3 bg-[var(--bg-base)] border border-[var(--border-base)] rounded-lg leading-relaxed text-xs">
                  <span className="block text-[var(--text-muted)] font-semibold">{locale === 'ar' ? 'معاينة النتيجة التقديرية للعملية:' : 'Estimated Gain/Loss:'}</span>
                  {Number(disposalPrice) - disposalAsset.net_book_value >= 0 ? (
                    <span className="font-bold text-emerald-400 font-mono">+{((Number(disposalPrice) || 0) - disposalAsset.net_book_value).toFixed(2)} ₪ ({locale === 'ar' ? 'أرباح استبعاد' : 'Gain'})</span>
                  ) : (
                    <span className="font-bold text-red-400 font-mono">{((Number(disposalPrice) || 0) - disposalAsset.net_book_value).toFixed(2)} ₪ ({locale === 'ar' ? 'خسائر استبعاد' : 'Loss'})</span>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'البيان / ملاحظات الاستبعاد' : 'Description / Notes'}</label>
                <textarea rows={2} value={disposalNotes} onChange={(e) => setDisposalNotes(e.target.value)} placeholder={locale === 'ar' ? 'تفاصيل المشتري أو سبب الشطب...' : 'Disposal notes...'} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"></textarea>
              </div>

              <div className="pt-4 border-t border-[var(--border-base)] flex justify-end gap-2 bg-[var(--bg-base)]/30 p-4 rounded-xl">
                <button type="button" onClick={() => { setShowDisposalModal(false); setDisposalAsset(null); }} className="px-4 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--text-bright)] rounded-lg cursor-pointer font-semibold">{locale === 'ar' ? 'إلغاء' : 'Cancel'}</button>
                <button type="submit" disabled={loading} className="px-5 py-2 bg-red-500 hover:bg-red-400 text-white rounded-lg cursor-pointer font-semibold disabled:opacity-50">{loading ? (locale === 'ar' ? 'جاري الاستبعاد...' : 'Disposing...') : (locale === 'ar' ? 'تأكيد وإثبات الاستبعاد' : 'Post Disposal')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
