'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from './rtl-provider';
import { 
  Plus, Trash, Check, X, Printer, Eye, Loader2, 
  Upload, HelpCircle, UtensilsCrossed, AlertCircle, CheckCircle2
} from 'lucide-react';

interface Table {
  tableNumber: number;
  status: 'Empty' | 'Occupied' | 'Ordered' | 'Not paid' | 'Paid';
  activeOrder: {
    id: number;
    waiter_name: string;
    status: string;
    subtotal: number;
    discount: number;
    tax: number;
    grand_total: number;
    receipt_image_path?: string;
    items: {
      id: number;
      product_id: number;
      quantity: number;
      unit_price: number;
      unit_used: string;
      subtotal: number;
      name_ar: string;
      name_en: string;
      code: string;
    }[];
  } | null;
}

interface Product {
  id: number;
  code: string;
  name_ar: string;
  name_en: string;
  retail_price: number;
  base_unit: string;
  sales_unit: string;
  conversion_factor?: number;
}

export default function TablesManager() {
  const { locale, t } = useTranslation();
  
  // Lists
  const [tables, setTables] = useState<Table[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);
  
  // Order Form State (for selected table)
  const [orderItems, setOrderItems] = useState<any[]>([]);
  const [waiterName, setWaiterName] = useState('');
  const [orderStatus, setOrderStatus] = useState<'Occupied' | 'Ordered' | 'Not paid'>('Occupied');
  const [orderDiscount, setOrderDiscount] = useState('0');
  
  // Payment Modal State
  const [showPayModal, setShowPayModal] = useState(false);
  const [payMethod, setPayMethod] = useState<'Cash' | 'Bank'>('Cash');
  const [uploadedReceiptPath, setUploadedReceiptPath] = useState('');
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // States
  const [loading, setLoading] = useState(false);
  const [loadingPay, setLoadingPay] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [user, setUser] = useState<any>(null);
  const [permissions, setPermissions] = useState<any[]>([]);

  // Print Preview Receipt State
  const [showReceiptPrint, setShowReceiptPrint] = useState(false);
  const [printBillData, setPrintBillData] = useState<any>(null);

  useEffect(() => {
    fetchSettingsAndUser();
    fetchProducts();
    fetchTables();
  }, []);

  const fetchSettingsAndUser = async () => {
    try {
      const [settingsRes, userRes, rolesRes] = await Promise.all([
        fetch('/api/settings'),
        fetch('/api/auth/me'),
        fetch('/api/roles')
      ]);
      if (settingsRes.ok) {
        const d = await settingsRes.json();
        setSettings(d.settings || {});
      }
      if (userRes.ok) {
        const d = await userRes.json();
        setUser(d.user);
        if (d.user) {
          setWaiterName(d.user.fullname || d.user.username);
        }
      }
      if (rolesRes.ok) {
        const d = await rolesRes.json();
        setPermissions(d.permissions || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const checkPermission = (moduleName: string, action: 'view' | 'add' | 'edit' | 'delete' | 'print' | 'export') => {
    if (user?.role === 'Administrator') return true;
    const userPerm = permissions.find(p => p.role === user?.role && p.module_name === moduleName);
    if (!userPerm) return false;
    const col = `can_${action}`;
    return userPerm[col] === 'Yes';
  };

  const fetchProducts = async () => {
    try {
      const res = await fetch('/api/products');
      const data = await res.json();
      if (res.ok) setProducts(data.products || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchTables = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/tables');
      const data = await res.json();
      if (res.ok) {
        setTables(data.tables || []);
        // Update selected table reference if open
        if (selectedTable) {
          const updated = (data.tables || []).find((tb: Table) => tb.tableNumber === selectedTable.tableNumber);
          if (updated) {
            setSelectedTable(updated);
            if (updated.activeOrder) {
              setOrderItems(updated.activeOrder.items.map((it: any) => ({
                productId: it.product_id,
                quantity: it.quantity,
                unitPrice: it.unit_price,
                unitUsed: it.unit_used,
                code: it.code,
                name: locale === 'ar' ? it.name_ar : it.name_en,
                subtotal: it.subtotal
              })));
              setWaiterName(updated.activeOrder.waiter_name);
              setOrderStatus(updated.activeOrder.status as any);
              setOrderDiscount(String(updated.activeOrder.discount || 0));
            }
          }
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTable = (tb: Table) => {
    setError('');
    setSuccess('');
    setSelectedTable(tb);
    setUploadedReceiptPath('');
    
    if (tb.activeOrder) {
      setOrderItems(tb.activeOrder.items.map(it => ({
        productId: it.product_id,
        quantity: it.quantity,
        unitPrice: it.unit_price,
        unitUsed: it.unit_used,
        code: it.code,
        name: locale === 'ar' ? it.name_ar : it.name_en,
        subtotal: it.subtotal
      })));
      setWaiterName(tb.activeOrder.waiter_name);
      setOrderStatus(tb.activeOrder.status as any);
      setOrderDiscount(String(tb.activeOrder.discount || 0));
    } else {
      // Empty Table Init
      setOrderItems([]);
      setOrderStatus('Occupied');
      setOrderDiscount('0');
      if (user) {
        setWaiterName(user.fullname || user.username);
      }
    }
  };

  const handleAddProductToOrder = (productId: number) => {
    const prod = products.find(p => p.id === productId);
    if (!prod) return;

    const existingIndex = orderItems.findIndex(it => it.productId === productId);
    if (existingIndex !== -1) {
      const updated = [...orderItems];
      updated[existingIndex].quantity += 1;
      updated[existingIndex].subtotal = updated[existingIndex].quantity * updated[existingIndex].unitPrice;
      setOrderItems(updated);
    } else {
      setOrderItems([...orderItems, {
        productId: prod.id,
        quantity: 1,
        unitPrice: prod.retail_price,
        unitUsed: prod.base_unit,
        code: prod.code,
        name: locale === 'ar' ? prod.name_ar : prod.name_en,
        subtotal: prod.retail_price
      }]);
    }
  };

  const handleUpdateItemQty = (index: number, newQty: number) => {
    if (newQty <= 0) return;
    setOrderItems(orderItems.map((item, i) => {
      if (i !== index) return item;
      return {
        ...item,
        quantity: newQty,
        subtotal: newQty * item.unitPrice
      };
    }));
  };

  const handleRemoveOrderItem = (index: number) => {
    setOrderItems(orderItems.filter((_, i) => i !== index));
  };

  // Computations
  const subtotal = orderItems.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);
  const discountVal = Number(orderDiscount) || 0;
  const taxRate = 0.16; // default Palestinian tax
  const taxAmount = settings['Tax Default Behavior'] !== 'Disable' ? (subtotal - discountVal) * taxRate : 0;
  const grandTotal = Math.max(0, subtotal - discountVal + taxAmount);

  const handleSaveOrderDraft = async () => {
    setError('');
    setSuccess('');
    if (!selectedTable) return;
    if (orderItems.length === 0) {
      setError(locale === 'ar' ? 'سلة الطلب فارغة. يرجى إضافة أصناف.' : 'Cart is empty. Add products first.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save-order',
          tableNumber: selectedTable.tableNumber,
          waiterName,
          status: orderStatus,
          subtotal,
          discount: discountVal,
          tax: taxAmount,
          grandTotal,
          items: orderItems
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error saving order');

      setSuccess(locale === 'ar' ? 'تم حفظ طلب الطاولة بنجاح!' : 'Table order saved successfully!');
      fetchTables();
    } catch (err: any) {
      setError(err.message || 'Error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0]) return;
    setUploadingReceipt(true);
    setError('');

    try {
      const file = e.target.files[0];
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/uploads', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Upload failed');
      
      setUploadedReceiptPath(data.filePath || data.filename || `/uploads/${file.name}`);
      setSuccess(locale === 'ar' ? 'تم رفع إيصال التحويل بنجاح!' : 'Bank transfer receipt uploaded!');
    } catch (err: any) {
      setError(err.message || 'Upload error');
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleMarkPaid = async () => {
    setError('');
    setSuccess('');
    if (!selectedTable?.activeOrder) return;

    if (payMethod === 'Bank' && settings['Receipt Upload Required'] === 'Yes' && !uploadedReceiptPath) {
      setError(locale === 'ar' ? 'يجب رفع صورة إيصال التحويل البنكي للموافقة على السداد.' : 'Please upload transfer receipt image.');
      return;
    }

    setLoadingPay(true);
    try {
      const res = await fetch('/api/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mark-paid',
          orderId: selectedTable.activeOrder.id,
          paymentMethod: payMethod,
          receiptImagePath: uploadedReceiptPath
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Billing failed');

      setSuccess(locale === 'ar' ? 'تم سداد وإغلاق الطاولة وتوليد الفاتورة بنجاح!' : 'Table paid and closed successfully!');
      setShowPayModal(false);
      setPrintBillData({
        tableNumber: selectedTable.tableNumber,
        invoiceNo: data.invoiceNo,
        voucherNo: data.voucherNo,
        waiterName,
        paymentMethod: payMethod,
        subtotal,
        discount: discountVal,
        tax: taxAmount,
        grandTotal,
        items: [...orderItems]
      });
      setShowReceiptPrint(true);
      
      setSelectedTable(null);
      fetchTables();
    } catch (err: any) {
      setError(err.message || 'Error posting payment');
    } finally {
      setLoadingPay(false);
    }
  };

  return (
    <div className="space-y-6 text-start no-print" style={{ direction: locale === 'ar' ? 'rtl' : 'ltr' }}>
      {/* Breadcrumbs */}
      <div className="text-[10px] md:text-xs text-[var(--text-muted)] flex items-center gap-1.5 font-semibold">
        <span>{locale === 'ar' ? 'لوحة التحكم' : 'Dashboard'}</span>
        <span>&larr;</span>
        <span className="text-teal-400 font-bold">{locale === 'ar' ? 'قسم الصالة والطاولات' : 'Restaurant Tables'}</span>
      </div>

      {/* Header */}
      <div className="border-b border-[var(--border-base)] pb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-bright)]">
            {locale === 'ar' ? 'صالة تقديم الخدمة وطاولات المطعم' : 'Restaurant Saloon & Table Orders'}
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {locale === 'ar' ? 'حجز الطاولات، أخذ الطلبات، إدارة النوادل، والربط الفوري مع الفواتير وسداد التحويلات البنكية بالصور' : 'Manage table states, waiter ordering, and bank transfer attachment checks'}
          </p>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
          <AlertCircle size={16} className="flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 size={16} className="flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {loading && !selectedTable && (
        <div className="py-12 text-center text-[var(--text-muted)] italic flex items-center justify-center gap-2">
          <Loader2 className="animate-spin text-teal-400" size={20} />
          <span>{t('loading')}</span>
        </div>
      )}

      {!loading && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Grid of Tables */}
          <div className="lg:col-span-2 space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-bright)] border-b border-[var(--border-base)] pb-2">
              {locale === 'ar' ? 'خارطة صالة الطعام' : 'Restaurant Table Map'}
            </h3>
            
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {tables.map((tb) => {
                const isOccupied = tb.status !== 'Empty';
                return (
                  <button
                    key={tb.tableNumber}
                    onClick={() => handleSelectTable(tb)}
                    className={`p-6 rounded-xl border flex flex-col items-center justify-center space-y-2 cursor-pointer transition-all ${
                      selectedTable?.tableNumber === tb.tableNumber
                        ? 'border-teal-400 bg-teal-400/5 shadow-md shadow-teal-500/10 scale-102'
                        : isOccupied
                        ? 'border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/10'
                        : 'border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <UtensilsCrossed size={24} className={isOccupied ? 'text-amber-500' : 'text-[var(--text-muted)]'} />
                    <span className="font-bold text-sm text-[var(--text-bright)]">
                      {locale === 'ar' ? `طاولة ${tb.tableNumber}` : `Table ${tb.tableNumber}`}
                    </span>
                    <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                      tb.status === 'Empty' ? 'bg-[var(--bg-hover)] text-[var(--text-muted)]' :
                      tb.status === 'Occupied' ? 'bg-blue-500/20 text-blue-400' :
                      tb.status === 'Ordered' ? 'bg-amber-500/20 text-amber-400' :
                      tb.status === 'Not paid' ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-400'
                    }`}>
                      {tb.status === 'Empty' ? (locale === 'ar' ? 'فارغة' : 'Empty') :
                       tb.status === 'Occupied' ? (locale === 'ar' ? 'محجوزة' : 'Occupied') :
                       tb.status === 'Ordered' ? (locale === 'ar' ? 'مطلوبة' : 'Ordered') :
                       tb.status === 'Not paid' ? (locale === 'ar' ? 'غير مدفوعة' : 'Not paid') : (locale === 'ar' ? 'مدفوعة' : 'Paid')}
                    </span>
                    {tb.activeOrder && (
                      <span className="text-[10px] text-teal-400 font-mono font-bold">
                        {tb.activeOrder.grand_total.toFixed(2)} ₪
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Table order pane */}
          <div className="space-y-6">
            {selectedTable ? (
              <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-4">
                <div className="flex justify-between items-center border-b border-[var(--border-base)] pb-2">
                  <h3 className="text-sm font-bold text-[var(--text-bright)]">
                    {locale === 'ar' ? `تفاصيل طلب طاولة ${selectedTable.tableNumber}` : `Order for Table ${selectedTable.tableNumber}`}
                  </h3>
                  <button onClick={() => setSelectedTable(null)} className="text-[var(--text-muted)] hover:text-[var(--text-bright)] cursor-pointer">&times;</button>
                </div>

                {/* State modifier */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'النوادل / المضيف:' : 'Waiter:'}</label>
                    <input
                      type="text"
                      value={waiterName}
                      onChange={(e) => setWaiterName(e.target.value)}
                      className="w-full px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-base)] rounded text-[var(--text-bright)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'حالة الطاولة:' : 'Status:'}</label>
                    <select
                      value={orderStatus}
                      onChange={(e) => setOrderStatus(e.target.value as any)}
                      className="w-full px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-base)] rounded text-[var(--text-bright)] focus:outline-none cursor-pointer"
                    >
                      <option value="Occupied">{locale === 'ar' ? 'محجوزة / Occupied' : 'Occupied'}</option>
                      <option value="Ordered">{locale === 'ar' ? 'طلب مسجل / Ordered' : 'Ordered'}</option>
                      <option value="Not paid">{locale === 'ar' ? 'غير مسددة / Unpaid' : 'Unpaid'}</option>
                    </select>
                  </div>
                </div>

                {/* Add products dropdown */}
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'إضافة صنف أو وجبة للطلب:' : 'Add Item:'}</label>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        handleAddProductToOrder(Number(e.target.value));
                      }
                    }}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none cursor-pointer"
                  >
                    <option value="">{locale === 'ar' ? '-- اختر صنف لإضافته --' : '-- Choose product --'}</option>
                    {products.map(p => (
                      <option key={p.id} value={p.id}>{p.code} - {locale === 'ar' ? p.name_ar : p.name_en} ({p.retail_price} ₪)</option>
                    ))}
                  </select>
                </div>

                {/* Cart list */}
                <div className="border border-[var(--border-base)] rounded-lg bg-[var(--bg-base)] max-h-56 overflow-y-auto text-xs divide-y divide-[#21262d]">
                  {orderItems.length === 0 ? (
                    <div className="p-6 text-center text-[var(--text-muted)] italic font-sans">
                      {locale === 'ar' ? 'لا توجد طلبات مسجلة لهذه الطاولة حالياً.' : 'No items added.'}
                    </div>
                  ) : (
                    orderItems.map((item, idx) => (
                      <div key={idx} className="p-2.5 flex justify-between items-center gap-2 hover:bg-[var(--bg-surface)]/30 transition-all font-mono">
                        <div className="flex-1 text-right">
                          <span className="font-semibold block font-sans text-start">{item.name}</span>
                          <span className="text-[10px] text-[var(--text-muted)] block font-mono text-start">
                            {item.quantity} x {item.unitPrice} ₪ ({item.unitUsed})
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleUpdateItemQty(idx, item.quantity - 1)}
                            className="p-0.5 rounded bg-[var(--bg-hover)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                          >
                            -
                          </button>
                          <span className="font-bold w-6 text-center text-[var(--text-bright)]">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => handleUpdateItemQty(idx, item.quantity + 1)}
                            className="p-0.5 rounded bg-[var(--bg-hover)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveOrderItem(idx)}
                          className="text-red-400 hover:text-red-300 ml-1"
                        >
                          &times;
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Totals panel */}
                <div className="p-3 bg-[var(--bg-base)] rounded-lg border border-[var(--border-base)] text-xs font-mono space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)] font-sans">{locale === 'ar' ? 'المجموع الفرعي:' : 'Subtotal:'}</span>
                    <span>{subtotal.toFixed(2)} ₪</span>
                  </div>
                  <div className="flex justify-between items-center gap-4">
                    <span className="text-[var(--text-muted)] font-sans">{locale === 'ar' ? 'خصم مسموح:' : 'Discount:'}</span>
                    <input
                      type="number"
                      value={orderDiscount}
                      onChange={(e) => setOrderDiscount(e.target.value)}
                      className="w-16 text-left bg-[var(--bg-surface)] border border-[var(--border-base)] rounded text-[var(--text-bright)] font-bold px-1.5 py-0.5 text-xs focus:outline-none"
                    />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)] font-sans">{locale === 'ar' ? 'الضريبة (16%):' : 'Tax (16%):'}</span>
                    <span>{taxAmount.toFixed(2)} ₪</span>
                  </div>
                  <div className="border-t border-[var(--border-base)] my-1"></div>
                  <div className="flex justify-between text-sm font-bold text-teal-400">
                    <span className="font-sans">{locale === 'ar' ? 'الإجمالي النهائي:' : 'Net Total:'}</span>
                    <span>{grandTotal.toFixed(2)} ₪</span>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleSaveOrderDraft}
                    className="py-2 border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-bright)] rounded-lg text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-1.5"
                  >
                    <span>{locale === 'ar' ? 'حفظ مسودة' : 'Save Draft'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={orderItems.length === 0 || !checkPermission('Table_Pay', 'edit')}
                    onClick={() => {
                      setPayMethod('Cash');
                      setUploadedReceiptPath('');
                      setShowPayModal(true);
                    }}
                    className="py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg text-xs font-bold cursor-pointer transition-all disabled:opacity-50 flex items-center justify-center gap-1.5"
                  >
                    <span>{locale === 'ar' ? 'إتمام وسداد' : 'Bill & Pay'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-8 rounded-xl border border-dashed border-[var(--border-base)] bg-[var(--bg-surface)] text-center text-[var(--text-muted)] text-xs italic font-sans flex flex-col items-center justify-center space-y-2">
                <HelpCircle size={24} className="text-[#30363d]" />
                <span>{locale === 'ar' ? 'اختر طاولة من المخطط للبدء بتقديم طلب' : 'Choose a table from saloon grid to start ordering'}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* BILLING / PAYMENT MODAL */}
      {showPayModal && selectedTable && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-sm w-full overflow-hidden shadow-2xl animate-scaleIn flex flex-col">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="text-sm font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? `سداد وإغلاق فاتورة طاولة ${selectedTable.tableNumber}` : `Checkout Table ${selectedTable.tableNumber}`}
              </h3>
              <button 
                type="button"
                onClick={() => setShowPayModal(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl"
              >
                &times;
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-[var(--bg-base)] rounded-lg border border-[var(--border-base)] font-mono flex justify-between items-center text-sm font-bold text-teal-400">
                <span className="font-sans">{locale === 'ar' ? 'المبلغ المطلوب سداده:' : 'Amount Owed:'}</span>
                <span>{grandTotal.toFixed(2)} ₪</span>
              </div>

              <div>
                <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'طريقة الدفع:' : 'Payment Method:'}</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPayMethod('Cash')}
                    className={`py-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                      payMethod === 'Cash'
                        ? 'border-teal-400 bg-teal-400/10 text-teal-400'
                        : 'border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--text-muted)] hover:text-[var(--text-bright)]'
                    }`}
                  >
                    {locale === 'ar' ? 'نقدي / Cash' : 'Cash'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayMethod('Bank')}
                    className={`py-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                      payMethod === 'Bank'
                        ? 'border-teal-400 bg-teal-400/10 text-teal-400'
                        : 'border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--text-muted)] hover:text-[var(--text-bright)]'
                    }`}
                  >
                    {locale === 'ar' ? 'تحويل بنكي / Transfer' : 'Bank Transfer'}
                  </button>
                </div>
              </div>

              {payMethod === 'Bank' && (
                <div className="space-y-2 p-3 bg-[var(--bg-base)] border border-[var(--border-base)] rounded-lg">
                  <div className="flex justify-between items-center">
                    <span className="block text-[var(--text-muted)] font-semibold">
                      {locale === 'ar' ? 'تحميل إيصال التحويل البنكي:' : 'Upload Receipt image:'}
                    </span>
                    {settings['Receipt Upload Required'] === 'Yes' && (
                      <span className="text-[9px] bg-red-500/20 text-red-400 px-1 py-0.5 rounded font-sans font-bold">مطلوب إلزامياً</span>
                    )}
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <input
                      type="file"
                      ref={fileInputRef}
                      disabled={!checkPermission('Table_Receipt', 'edit')}
                      onChange={handleUploadReceipt}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingReceipt || !checkPermission('Table_Receipt', 'edit')}
                      onClick={() => fileInputRef.current?.click()}
                      className="flex-1 flex items-center justify-center gap-1 py-2 border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] rounded-lg text-[var(--text-muted)] hover:text-[var(--text-bright)] font-semibold transition-all disabled:opacity-50"
                    >
                      {uploadingReceipt ? (
                        <>
                          <Loader2 size={12} className="animate-spin text-teal-400" />
                          <span>رفع...</span>
                        </>
                      ) : (
                        <>
                          <Upload size={12} />
                          <span>{uploadedReceiptPath ? (locale === 'ar' ? 'تغيير المرفق' : 'Change Receipt') : (locale === 'ar' ? 'رفع الصورة' : 'Upload Receipt')}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {uploadedReceiptPath && (
                    <div className="text-[10px] text-emerald-400 flex items-center gap-1 mt-1 font-mono max-w-full truncate">
                      <Check size={12} />
                      <span>{uploadedReceiptPath.split('/').pop()}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                {locale === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={loadingPay || uploadingReceipt}
                onClick={handleMarkPaid}
                className="px-6 py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {loadingPay ? t('loading') : (locale === 'ar' ? 'تأكيد ودفع' : 'Complete checkout')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RECEIPT B&W INVOICE PRINT MODAL */}
      {showReceiptPrint && printBillData && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-sm w-full overflow-hidden shadow-2xl animate-scaleIn flex flex-col">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="text-sm font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? 'إيصال سداد الفاتورة للعميل' : 'Print Table Bill Receipt'}
              </h3>
              <button 
                type="button"
                onClick={() => { setShowReceiptPrint(false); setPrintBillData(null); }}
                className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl"
              >
                &times;
              </button>
            </div>

            <div className="p-4 overflow-y-auto max-h-[60vh] flex flex-col items-center">
              <div className="w-full bg-white text-black p-4 font-mono text-[9px] space-y-2 border border-gray-300 rounded shadow-inner" style={{ direction: 'rtl' }}>
                <div className="text-center font-bold border-b border-dashed border-gray-400 pb-2">
                  <h4 className="text-xs uppercase">{settings['Store Name'] || 'نظام البركة ERP'}</h4>
                  <p className="text-[7px] font-sans">طاولة رقم: {printBillData.tableNumber}</p>
                </div>

                <div className="border-b border-dashed border-gray-400 pb-2 space-y-1 text-right">
                  <p>رقم الفاتورة: {printBillData.invoiceNo}</p>
                  <p>رقم السند: {printBillData.voucherNo}</p>
                  <p>التاريخ: {new Date().toLocaleDateString(undefined, { numberingSystem: 'latn' })}</p>
                  <p>المضيف/النادل: {printBillData.waiterName}</p>
                </div>

                <table className="w-full text-[8px] border-b border-dashed border-gray-400 pb-2">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-right py-1">الصنف</th>
                      <th className="text-center py-1">الكمية</th>
                      <th className="text-left py-1">المجموع</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printBillData.items?.map((item: any, idx: number) => (
                      <tr key={idx}>
                        <td className="text-right py-0.5">{item.name}</td>
                        <td className="text-center py-0.5">{item.quantity}</td>
                        <td className="text-left py-0.5">{(item.quantity * item.unitPrice).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="space-y-1 text-right font-bold">
                  <div className="flex justify-between">
                    <span className="font-sans">المجموع الفرعي:</span>
                    <span>{printBillData.subtotal.toFixed(2)} ₪</span>
                  </div>
                  {printBillData.discount > 0 && (
                    <div className="flex justify-between">
                      <span className="font-sans">الخصم:</span>
                      <span>-{printBillData.discount.toFixed(2)} ₪</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="font-sans">الضريبة:</span>
                    <span>{printBillData.tax > 0 ? `${printBillData.tax.toFixed(2)} ₪` : 'معفى (0.00 ₪)'}</span>
                  </div>
                  <div className="flex justify-between text-xs font-black border-t border-dashed border-gray-400 pt-1">
                    <span className="font-sans">الإجمالي المسدد:</span>
                    <span>{printBillData.grandTotal.toFixed(2)} ₪</span>
                  </div>
                  <div className="flex justify-between font-normal text-[8px] text-gray-700">
                    <span className="font-sans">طريقة الدفع:</span>
                    <span>{printBillData.paymentMethod === 'Bank' ? 'تحويل بنكي' : 'نقداً'}</span>
                  </div>
                </div>

                <div className="text-center pt-3 border-t border-dashed border-gray-400 text-[8px] font-sans text-gray-500">
                  <p className="text-center">شكراً لزيارتكم</p>
                  <p className="text-center">نظام البركة المحاسبي</p>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-[var(--border-base)] flex gap-3 w-full bg-[var(--bg-base)]">
              <button
                onClick={() => window.print()}
                className="flex-1 py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer size={14} />
                <span>{locale === 'ar' ? 'طباعة الفاتورة' : 'Print Bill'}</span>
              </button>
              <button
                onClick={() => { setShowReceiptPrint(false); setPrintBillData(null); }}
                className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-xs text-[var(--text-muted)] hover:text-[var(--text-bright)] cursor-pointer"
              >
                {locale === 'ar' ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
