'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import { 
  Trash2, AlertTriangle, ShieldAlert, Calendar, DollarSign, 
  Search, PlusCircle, CheckCircle, AlertCircle, RefreshCw, FileText 
} from 'lucide-react';

interface WasteTransaction {
  id: number;
  product_id: number;
  product_code: string;
  product_name_ar: string;
  product_name_en: string;
  warehouse_id: number | null;
  warehouse_code: string | null;
  warehouse_name_ar: string | null;
  warehouse_name_en: string | null;
  batch_no: string | null;
  quantity: number;
  unit: string;
  reason: string;
  transaction_date: string;
  notes: string;
  approved_by: string;
  purchase_price: number;
}

interface Product {
  id: number;
  code: string;
  name_ar: string;
  name_en: string;
  barcode: string;
  base_unit: string;
  purchase_unit: string;
  conversion_factor: number;
  purchase_price: number;
  current_stock: number;
  min_stock_level: number;
}

interface ExpiryAlert {
  id: number;
  code: string;
  name_ar: string;
  name_en: string;
  batch_no: string;
  expiry_date: string;
  current_stock: number;
  status: 'Expired' | '7 Days' | '15 Days' | '30 Days';
}

export default function WasteManager() {
  const { locale, t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'logs' | 'monitoring'>('logs');

  // Lists
  const [transactions, setTransactions] = useState<WasteTransaction[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [expiryAlerts, setExpiryAlerts] = useState<ExpiryAlert[]>([]);
  const [lowStockList, setLowStockList] = useState<any[]>([]);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [reasonFilter, setReasonFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Form Fields
  const [showFormModal, setShowFormModal] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [batchNo, setBatchNo] = useState('');
  const [expiryDate, setExpiryDate] = useState(''); // Expiry date of the batch being wasted
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('');
  const [reason, setReason] = useState('Damaged');
  const [transactionDate, setTransactionDate] = useState(new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');

  // Loading & Alerts
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [user, setUser] = useState<any>(null);

  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [warehouseId, setWarehouseId] = useState('');

  const categories = [
    { value: 'Expired', labelAr: 'منتهي الصلاحية / Expired', labelEn: 'Expired' },
    { value: 'Damaged', labelAr: 'تالف / Damaged', labelEn: 'Damaged' },
    { value: 'Broken', labelAr: 'مكسور / Broken', labelEn: 'Broken' },
    { value: 'Lost', labelAr: 'مفقود / Lost', labelEn: 'Lost' },
    { value: 'Internal Use', labelAr: 'استهلاك داخلي / Internal Use', labelEn: 'Internal Use' },
    { value: 'Samples', labelAr: 'عينات للزبائن / Samples', labelEn: 'Samples' },
    { value: 'Inventory Adjustment', labelAr: 'تسوية جردية عجز / Adjustment Out', labelEn: 'Inventory Adjustment' },
    { value: 'Other', labelAr: 'أسباب أخرى / Other', labelEn: 'Other' }
  ];

  useEffect(() => {
    fetchProducts();
    fetchAlerts();
    fetchUser();
    fetchWarehouses();
  }, []);

  const fetchWarehouses = async () => {
    try {
      const res = await fetch('/api/warehouses?activeOnly=true');
      if (res.ok) {
        const data = await res.json();
        setWarehouses(data.warehouses || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchUser = async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (selectedProductId && products.length > 0) {
      const prod = products.find(p => p.id === Number(selectedProductId));
      setSelectedProduct(prod || null);
      if (prod) setUnit(prod.base_unit);
    } else {
      setSelectedProduct(null);
    }
  }, [selectedProductId, products]);

  const fetchTransactions = async () => {
    try {
      let url = `/api/waste?search=${encodeURIComponent(searchQuery)}&reason=${reasonFilter}`;
      if (startDate) url += `&startDate=${startDate}`;
      if (endDate) url += `&endDate=${endDate}`;
      if (warehouseFilter) url += `&warehouseId=${warehouseFilter}`;

      const res = await fetch(url);
      const data = await res.json();
      if (res.ok) setTransactions(data.wasteTransactions || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchTransactions();
  }, [warehouseFilter]);

  const fetchProducts = async () => {
    try {
      const res = await fetch('/api/products');
      const data = await res.json();
      if (res.ok) {
        setProducts(data.products || []);
        if (data.products && data.products.length > 0) {
          setSelectedProductId(String(data.products[0].id));
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAlerts = async () => {
    try {
      const res = await fetch('/api/waste?type=alerts');
      const data = await res.json();
      if (res.ok) {
        setExpiryAlerts(data.alerts || []);
        setLowStockList(data.lowStock || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSearchFilter = (e: React.FormEvent) => {
    e.preventDefault();
    fetchTransactions();
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setReasonFilter('');
    setStartDate('');
    setEndDate('');
    setWarehouseFilter('');
    setTimeout(() => {
      fetchTransactions();
    }, 50);
  };

  const handleOpenNewForm = () => {
    setEditingId(null);
    if (products.length > 0) {
      setSelectedProductId(String(products[0].id));
    }
    const defaultWh = warehouses.find(w => w.is_default) || warehouses[0];
    if (defaultWh) {
      setWarehouseId(String(defaultWh.id));
    } else {
      setWarehouseId('');
    }
    setBatchNo('');
    setExpiryDate('');
    setQuantity('');
    setReason('Damaged');
    setTransactionDate(new Date().toISOString().split('T')[0]);
    setNotes('');
    setShowFormModal(true);
  };

  const handleEditWaste = (t: WasteTransaction) => {
    setEditingId(t.id);
    setSelectedProductId(String(t.product_id));
    setWarehouseId(String(t.warehouse_id || ''));
    setBatchNo(t.batch_no || '');
    setExpiryDate('');
    setQuantity(String(t.quantity));
    setUnit(t.unit);
    setReason(t.reason);
    setTransactionDate(t.transaction_date.split(' ')[0]);
    setNotes(t.notes || '');
    setShowFormModal(true);
  };

  const handlePostWaste = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const method = editingId ? 'PUT' : 'POST';
      const payload: any = {
        productId: Number(selectedProductId),
        warehouseId: Number(warehouseId),
        batchNo,
        expiryDate,
        quantity: Number(quantity),
        unit,
        reason,
        transactionDate,
        notes
      };
      if (editingId) {
        payload.id = editingId;
      }

      const res = await fetch('/api/waste', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.message || 'Error posting/updating waste');

      if (editingId) {
        setSuccess(locale === 'ar' ? `تم تعديل تلف المخزون بنجاح وترحيل القيد الجديد: ${data.journalId}` : `Waste log updated. Accounting JV posted: ${data.journalId}`);
      } else {
        setSuccess(locale === 'ar' ? `تم تسجيل تلف المخزون بنجاح وترحيل القيد: ${data.journalId}` : `Waste log recorded. Accounting JV posted: ${data.journalId}`);
      }
      setShowFormModal(false);
      
      // Reset Form fields
      setEditingId(null);
      setBatchNo('');
      setExpiryDate('');
      setQuantity('');
      setNotes('');
      
      fetchTransactions();
      fetchAlerts();
      fetchProducts(); // Refresh stocks
    } catch (err: any) {
      setError(err.message || 'Error posting/updating waste');
    } finally {
      setLoading(false);
    }
  };

  // Compute Loss stats
  const totalLossValue = transactions.reduce((acc, t) => {
    let baseQty = t.quantity;
    if (selectedProduct && t.unit !== selectedProduct.base_unit) {
      baseQty = t.quantity * (selectedProduct.conversion_factor || 1);
    }
    return acc + (baseQty * t.purchase_price);
  }, 0);

  const expiredCount = expiryAlerts.filter(a => a.status === 'Expired').length;
  const expiringCount = expiryAlerts.filter(a => a.status !== 'Expired').length;

  return (
    <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start">
      {/* Title Header */}
      <div className="border-b border-[var(--border-base)] pb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trash2 className="text-teal-400" size={24} />
          <div>
            <h2 className="text-xl font-bold text-[var(--text-bright)]">
              {locale === 'ar' ? 'إدارة التوالف، التسويات وفواقد المخزون' : 'Inventory Losses & Waste Management'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {locale === 'ar' 
                ? 'رصد وإتلاف البضائع التالفة والمنتهية الصلاحية، تعديل كميات الجرد وتحديث قيود الخسائر تلقائياً' 
                : 'Log expired/damaged goods, reconcile quantities, and auto-post inventory loss double-entry journals'}
            </p>
          </div>
        </div>

        <button
          onClick={handleOpenNewForm}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-xs font-semibold cursor-pointer transition-all"
        >
          <PlusCircle size={14} />
          {locale === 'ar' ? 'تسجيل تالف جديد' : 'Log Waste / Damage'}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2 animate-pulse">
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

      {/* KPI Dashboard Cards */}
      <div className="grid grid-cols-4 gap-4 text-xs">
        <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-2">
          <span className="text-[var(--text-muted)] font-semibold">{locale === 'ar' ? 'قيمة الخسائر الإجمالية' : 'Total Loss Value'}</span>
          <div className="text-xl font-black text-teal-400 font-mono">
            {Number(totalLossValue).toFixed(2)} ₪
          </div>
          <span className="text-[10px] text-[var(--text-muted)]">{locale === 'ar' ? '* بناءً على أسعار الشراء' : '* Based on cost prices'}</span>
        </div>

        <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-2">
          <span className="text-red-400 font-bold flex items-center gap-1">
            <ShieldAlert size={12} />
            {locale === 'ar' ? 'المنتجات التالفة/المنتهية' : 'Expired Batches'}
          </span>
          <div className="text-xl font-black text-red-400 font-mono">
            {expiredCount}
          </div>
          <span className="text-[10px] text-[var(--text-muted)]">{locale === 'ar' ? 'تعدت تاريخ انتهاء الصلاحية' : 'Passed expiry date limit'}</span>
        </div>

        <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-2">
          <span className="text-amber-400 font-bold flex items-center gap-1">
            <AlertTriangle size={12} />
            {locale === 'ar' ? 'منتجات شارفت على الانتهاء' : 'Expiring Soon'}
          </span>
          <div className="text-xl font-black text-amber-400 font-mono">
            {expiringCount}
          </div>
          <span className="text-[10px] text-[var(--text-muted)]">{locale === 'ar' ? 'خلال أقل من 30 يوماً' : 'Expires within 30 days'}</span>
        </div>

        <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-2">
          <span className="text-[var(--text-muted)] font-semibold">{locale === 'ar' ? 'أصناف تحت حد الطلب' : 'Low Stock Alerts'}</span>
          <div className="text-xl font-black text-red-400 font-mono">
            {lowStockList.length}
          </div>
          <span className="text-[10px] text-[var(--text-muted)]">{locale === 'ar' ? 'أقل من مستوى الأمان المخزني' : 'Below min safety level'}</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[var(--border-base)] gap-2">
        <button
          onClick={() => setActiveTab('logs')}
          className={`px-4 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
            activeTab === 'logs' ? 'border-teal-400 text-teal-400' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)]'
          }`}
        >
          {locale === 'ar' ? 'سجل العمليات والتقارير' : 'Loss Audit Logs & Reports'}
        </button>
        <button
          onClick={() => setActiveTab('monitoring')}
          className={`px-4 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
            activeTab === 'monitoring' ? 'border-teal-400 text-teal-400' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)]'
          }`}
        >
          {locale === 'ar' ? 'مراقبة الصلاحية والنواقص' : 'Expiry & Stock Warnings'}
        </button>
      </div>

      {/* Dynamic Tab Panel */}
      {activeTab === 'logs' ? (
        <div className="space-y-4">
          {/* Filters Form */}
          <form onSubmit={handleSearchFilter} className="grid grid-cols-6 gap-2 items-end">
            <div className="col-span-2">
              <label className="block text-[10px] text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'بحث بالمنتج أو البيان' : 'Search Product / Note'}</label>
              <input
                type="text"
                placeholder={locale === 'ar' ? 'الكود، اسم الصنف...' : 'Product code, name...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'المستودع' : 'Warehouse'}</label>
              <select
                value={warehouseFilter}
                onChange={(e) => setWarehouseFilter(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
              >
                <option value="">{locale === 'ar' ? 'جميع المستودعات' : 'All Warehouses'}</option>
                {warehouses.map(w => (
                  <option key={w.id} value={w.id}>{locale === 'ar' ? w.warehouse_name_ar : w.warehouse_name_en}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سبب الإتلاف' : 'Reason'}</label>
              <select
                value={reasonFilter}
                onChange={(e) => setReasonFilter(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
              >
                <option value="">{locale === 'ar' ? 'الكل' : 'All Reasons'}</option>
                {categories.map(c => (
                  <option key={c.value} value={c.value}>{locale === 'ar' ? c.labelAr : c.labelEn}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'من تاريخ' : 'From Date'}</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'إلى تاريخ' : 'To Date'}</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
              />
            </div>
            <div className="col-span-6 flex justify-end gap-2 mt-2">
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-3 py-1 bg-[var(--bg-surface)] border border-[var(--border-base)] hover:bg-[var(--bg-hover)] rounded text-xs cursor-pointer text-[var(--text-bright)]"
              >
                {locale === 'ar' ? 'تهيئة الفلاتر' : 'Reset'}
              </button>
              <button
                type="submit"
                className="px-4 py-1 bg-teal-400 text-[#0d1117] font-semibold rounded text-xs cursor-pointer hover:bg-teal-300"
              >
                {locale === 'ar' ? 'تطبيق الفلترة' : 'Apply Filters'}
              </button>
            </div>
          </form>

          {/* Logs Table */}
          <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
            <table className="w-full text-xs text-start">
              <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'التاريخ' : 'Date'}</th>
                  <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'الصنف' : 'Product'}</th>
                  <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'المستودع' : 'Warehouse'}</th>
                  <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'الدفعة / الوجبة' : 'Batch No'}</th>
                  <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'الكمية' : 'Qty'}</th>
                  <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'نوع الإتلاف' : 'Reason'}</th>
                  <th className="py-2.5 px-3 text-end">{locale === 'ar' ? 'خسارة التكلفة' : 'Loss Cost'}</th>
                  <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'المعتمد' : 'Approved By'}</th>
                  <th className="py-2.5 px-3 text-start">{locale === 'ar' ? 'ملاحظات' : 'Notes'}</th>
                  {user && user.role === 'Administrator' && <th className="py-2.5 px-3 text-center w-16">{locale === 'ar' ? 'العمليات' : 'Actions'}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d]">
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-[var(--text-muted)]">
                      {locale === 'ar' ? 'لا يوجد قيود تالف أو فواقد مطابقة للفلاتر حالياً' : 'No waste transactions found'}
                    </td>
                  </tr>
                ) : (
                  transactions.map(t => {
                    const totalCost = t.quantity * t.purchase_price;
                    return (
                      <tr key={t.id} className="hover:bg-[var(--bg-surface)]/40 transition-all">
                        <td className="p-3 font-mono text-[var(--text-muted)]">{t.transaction_date.split(' ')[0]}</td>
                        <td className="p-3">
                          <span className="font-bold text-[var(--text-bright)]">
                            {locale === 'ar' ? t.product_name_ar : t.product_name_en}
                          </span>
                          <span className="block text-[10px] text-[var(--text-muted)] font-mono">{t.product_code}</span>
                        </td>
                        <td className="p-3">
                          <span className="text-[var(--text-base)] font-medium">
                            {locale === 'ar' ? t.warehouse_name_ar : t.warehouse_name_en}
                          </span>
                          <span className="block text-[9px] text-[var(--text-muted)] font-mono">{t.warehouse_code}</span>
                        </td>
                        <td className="p-3 text-center font-mono text-[var(--text-muted)]">{t.batch_no || '-'}</td>
                        <td className="p-3 text-center font-bold text-[var(--text-bright)]">
                          {t.quantity} {t.unit}
                        </td>
                        <td className="p-3 text-start text-amber-400 font-semibold">{t.reason}</td>
                        <td className="p-3 text-end font-mono font-bold text-red-400">
                          {Number(totalCost).toFixed(2)} ₪
                        </td>
                        <td className="p-3 text-[var(--text-muted)]">{t.approved_by}</td>
                        <td className="p-3 text-[var(--text-muted)] max-w-[150px] truncate" title={t.notes}>
                          {t.notes || '-'}
                        </td>
                        {user && user.role === 'Administrator' && (
                          <td className="p-3 text-center">
                            <button
                              onClick={() => handleEditWaste(t)}
                              className="px-2 py-0.5 rounded border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-teal-400 text-[10px] font-semibold cursor-pointer"
                            >
                              {locale === 'ar' ? 'تعديل' : 'Edit'}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Monitoring tab workspace */
        <div className="grid grid-cols-2 gap-6">
          {/* Expiry alerts listing */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-teal-400 flex items-center gap-1.5 border-b border-[var(--border-base)] pb-2">
              <Calendar size={14} />
              {locale === 'ar' ? 'رصد صلاحيات الدفعات المستودعية' : 'Warehouse Expiry Alerts'}
            </h3>
            
            {/* Expired Batches */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-red-400 flex items-center gap-1">
                <AlertCircle size={12} />
                {locale === 'ar' ? 'دفعات منتهية الصلاحية (بحاجة لإتلاف)' : 'Expired Batches (Needs Disposal)'}
              </h4>
              <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
                <table className="w-full text-xs text-start">
                  <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 px-3 text-start">{locale === 'ar' ? 'الصنف' : 'Product'}</th>
                      <th className="py-2 px-3 text-center">{locale === 'ar' ? 'تاريخ الانتهاء' : 'Expiry'}</th>
                      <th className="py-2 px-3 text-center">{locale === 'ar' ? 'الرصيد' : 'Stock'}</th>
                      <th className="py-2 px-3 text-center">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#21262d]">
                    {expiryAlerts.filter(a => a.status === 'Expired').length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-[var(--text-muted)] italic">
                          {locale === 'ar' ? 'لا يوجد دفعات منتهية الصلاحية حالياً' : 'No expired items found'}
                        </td>
                      </tr>
                    ) : (
                      expiryAlerts.filter(a => a.status === 'Expired').map(alert => (
                        <tr key={`${alert.id}-${alert.batch_no}`} className="hover:bg-[var(--bg-surface)]/30">
                          <td className="p-2 text-start">
                            <span className="font-bold text-[var(--text-bright)]">{locale === 'ar' ? alert.name_ar : alert.name_en}</span>
                            <span className="block text-[9px] text-[var(--text-muted)] font-mono">{locale === 'ar' ? 'دفعة: ' : 'Batch: '} {alert.batch_no}</span>
                          </td>
                          <td className="p-2 text-center font-mono text-red-400 font-bold">{alert.expiry_date}</td>
                          <td className="p-2 text-center font-mono font-semibold text-[var(--text-bright)]">{alert.current_stock}</td>
                          <td className="p-2 text-center">
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-500/10 text-red-400 border border-red-500/20">
                              {alert.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Approaching Expiry Batches */}
            <div className="space-y-2 pt-2">
              <h4 className="text-xs font-bold text-amber-400 flex items-center gap-1">
                <AlertTriangle size={12} />
                {locale === 'ar' ? 'دفعات تقترب من الانتهاء' : 'Approaching Expiry'}
              </h4>
              <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
                <table className="w-full text-xs text-start">
                  <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 px-3 text-start">{locale === 'ar' ? 'الصنف' : 'Product'}</th>
                      <th className="py-2 px-3 text-center">{locale === 'ar' ? 'تاريخ الانتهاء' : 'Expiry'}</th>
                      <th className="py-2 px-3 text-center">{locale === 'ar' ? 'الرصيد' : 'Stock'}</th>
                      <th className="py-2 px-3 text-center">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#21262d]">
                    {expiryAlerts.filter(a => a.status !== 'Expired').length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-[var(--text-muted)] italic">
                          {locale === 'ar' ? 'لا يوجد دفعات قريبة من الانتهاء' : 'No near-expiry items found'}
                        </td>
                      </tr>
                    ) : (
                      expiryAlerts.filter(a => a.status !== 'Expired').map(alert => (
                        <tr key={`${alert.id}-${alert.batch_no}`} className="hover:bg-[var(--bg-surface)]/30">
                          <td className="p-2 text-start">
                            <span className="font-bold text-[var(--text-bright)]">{locale === 'ar' ? alert.name_ar : alert.name_en}</span>
                            <span className="block text-[9px] text-[var(--text-muted)] font-mono">{locale === 'ar' ? 'دفعة: ' : 'Batch: '} {alert.batch_no}</span>
                          </td>
                          <td className="p-2 text-center font-mono text-[var(--text-muted)]">{alert.expiry_date}</td>
                          <td className="p-2 text-center font-mono font-semibold text-[var(--text-bright)]">{alert.current_stock}</td>
                          <td className="p-2 text-center">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              alert.status === '7 Days' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                              'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20'
                            }`}>
                              {alert.status}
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

          {/* Low Stock Alerts listing */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-teal-400 flex items-center gap-1.5 border-b border-[var(--border-base)] pb-2">
              <AlertTriangle size={14} />
              {locale === 'ar' ? 'نواقص البضائع والمستودع' : 'Inventory Shortages / Low Stock'}
            </h3>

            <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
              <table className="w-full text-xs text-start">
                <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                  <tr>
                    <th className="py-2 px-3 text-start">{locale === 'ar' ? 'الصنف' : 'Product'}</th>
                    <th className="py-2 px-3 text-center">{locale === 'ar' ? 'الرصيد الحالي' : 'Stock'}</th>
                    <th className="py-2 px-3 text-center">{locale === 'ar' ? 'الحد الأدنى' : 'Min Level'}</th>
                    <th className="py-2 px-3 text-center">{locale === 'ar' ? 'حالة الطلب' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#21262d]">
                  {lowStockList.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-[var(--text-muted)]">
                        {locale === 'ar' ? 'جميع مستويات الأصناف ضمن نطاق الأمان' : 'All items are above safety levels'}
                      </td>
                    </tr>
                  ) : (
                    lowStockList.map(item => (
                      <tr key={item.id} className="hover:bg-[var(--bg-surface)]/30">
                        <td className="p-2">
                          <span className="font-bold text-[var(--text-bright)]">{locale === 'ar' ? item.name_ar : item.name_en}</span>
                          <span className="block text-[9px] text-[var(--text-muted)] font-mono">{item.code}</span>
                        </td>
                        <td className="p-2 text-center font-mono font-bold text-red-400">{item.current_stock}</td>
                        <td className="p-2 text-center font-mono text-[var(--text-muted)]">{item.min_stock_level}</td>
                        <td className="p-2 text-center">
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-500/10 text-red-400 border border-red-500/20">
                            {locale === 'ar' ? 'بحاجة لطلب' : 'Low Stock'}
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
      )}

      {/* Form Modal for posting waste */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="border-b border-[var(--border-base)] p-4 flex justify-between items-center bg-[var(--bg-base)]">
              <h3 className="font-bold text-[var(--text-bright)]">
                {editingId 
                  ? (locale === 'ar' ? 'تعديل كمية مخزون تالف' : 'Edit Wasted Inventory Log')
                  : (locale === 'ar' ? 'تسجيل وإتلاف كمية مخزون تالف' : 'Record Inventory Loss / Waste')}
              </h3>
              <button onClick={() => setShowFormModal(false)} className="text-[var(--text-muted)] hover:text-[var(--text-bright)] cursor-pointer">✕</button>
            </div>

            <form onSubmit={handlePostWaste} className="p-6 space-y-4 text-xs text-start">
              <div>
                <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'اختر المنتج المتضرر' : 'Select Product'}</label>
                <select
                  required
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                >
                  {products.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.code} - {locale === 'ar' ? p.name_ar : p.name_en} (₪ {p.purchase_price} | {locale === 'ar' ? 'مخزون: ' : 'Stock: '} {p.current_stock})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'المستودع' : 'Warehouse'}</label>
                <select
                  required
                  value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                >
                  <option value="" disabled>{locale === 'ar' ? '-- اختر المستودع --' : '-- Select Warehouse --'}</option>
                  {warehouses.map(w => (
                    <option key={w.id} value={w.id}>
                      {locale === 'ar' ? w.warehouse_name_ar : w.warehouse_name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'رقم الدفعة / الوجبة' : 'Batch/Lot Number'}</label>
                  <input
                    type="text"
                    value={batchNo}
                    onChange={(e) => setBatchNo(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none"
                    placeholder="e.g. B1001"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'تاريخ انتهاء الصلاحية' : 'Expiry Date'}</label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'الكمية التالفة' : 'Wasted Quantity'}</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'الوحدة المستخدمة' : 'Unit'}</label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                  >
                    {selectedProduct && (
                      <>
                        <option value={selectedProduct.base_unit}>{selectedProduct.base_unit} ({locale === 'ar' ? 'الأساسية' : 'Base'})</option>
                        {selectedProduct.purchase_unit !== selectedProduct.base_unit && (
                          <option value={selectedProduct.purchase_unit}>{selectedProduct.purchase_unit} ({locale === 'ar' ? 'شراء' : 'Purchase'})</option>
                        )}
                      </>
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'سبب الإتلاف / الخسارة' : 'Reason/Category'}</label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                  >
                    {categories.map(c => (
                      <option key={c.value} value={c.value}>{locale === 'ar' ? c.labelAr : c.labelEn}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'التاريخ' : 'Date'}</label>
                  <input
                    type="date"
                    required
                    value={transactionDate}
                    onChange={(e) => setTransactionDate(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                  />
                </div>
              </div>

              {selectedProduct && quantity && (
                <div className="p-3 bg-[var(--bg-base)] border border-[var(--border-base)] rounded-lg space-y-1">
                  <span className="block text-[var(--text-muted)] font-semibold">{locale === 'ar' ? 'معاينة القيمة التقديرية للخسارة:' : 'Estimated Loss Cost:'}</span>
                  <span className="text-sm font-bold text-red-400 font-mono">
                    {(Number(quantity) * Number(selectedProduct.purchase_price)).toFixed(2)} ₪
                  </span>
                  <p className="text-[10px] text-[var(--text-muted)] leading-tight">
                    {locale === 'ar' 
                      ? '* سيقوم النظام بتعديل مخزون الصنف بالناقص، وإثبات قيد محاسبي: مدين (حساب خسائر المخزون) ودائن (حساب المخزون)'
                      : '* System will adjust stock down and post double-entry JV: Debit (Loss Expense) and Credit (Inventory Asset)'}
                  </p>
                </div>
              )}

              <div>
                <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'البيان / تفاصيل إضافية' : 'Description / Notes'}</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-[var(--text-bright)] focus:outline-none"
                  placeholder={locale === 'ar' ? 'سلسلة انتهاء صلاحية دفعة معينة أو تلف الصناديق...' : 'Damaged boxes or batch expired details...'}
                ></textarea>
              </div>

              <div className="pt-4 border-t border-[var(--border-base)] flex justify-end gap-2 bg-[var(--bg-base)]/40 p-4 rounded-xl">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-4 py-2 border border-[var(--border-base)] hover:border-[var(--text-muted)] bg-[var(--bg-base)] text-[var(--text-bright)] rounded-lg cursor-pointer font-semibold"
                >
                  {locale === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg cursor-pointer font-semibold disabled:opacity-50"
                >
                  {loading ? (locale === 'ar' ? 'جاري الحفظ...' : 'Saving...') : (editingId ? (locale === 'ar' ? 'تعديل وحفظ' : 'Save Changes') : (locale === 'ar' ? 'تأكيد وإتلاف' : 'Post Loss'))}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
