'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from './rtl-provider';
import { Plus, Trash, CheckCircle, AlertCircle, FileText, Eye, X, Printer, ShieldAlert, RotateCcw, Search } from 'lucide-react';

interface Partner {
  id: number;
  code: string;
  name: string;
}

interface Product {
  id: number;
  code: string;
  name_ar: string;
  name_en: string;
  base_unit: string;
  retail_price: number;
  purchase_price: number;
}

interface ReturnItem {
  productId: number;
  quantity: number;
  unitPrice: number;
  unitUsed: string;
  code: string;
  name: string;
  originalQty?: number;
  previouslyReturned?: number;
  warehouseId?: number;
}

interface Account {
  account_code: string;
  name_ar: string;
  name_en: string;
}

interface ReturnFormProps {
  prefilledInvoiceNo?: string;
  prefilledInvoiceType?: 'Sales' | 'Purchase';
  onSuccess?: () => void;
}

export default function ReturnForm({ prefilledInvoiceNo, prefilledInvoiceType, onSuccess }: ReturnFormProps) {
  const { locale, t } = useTranslation();

  const [type, setType] = useState<'Sales' | 'Purchase'>('Sales');
  const [originalInvoiceNo, setOriginalInvoiceNo] = useState('');
  const [partners, setPartners] = useState<Partner[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  
  // Form fields
  const [partnerId, setPartnerId] = useState('');
  const [returnDate, setReturnDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentType, setPaymentType] = useState<'Cash' | 'Credit'>('Cash');
  const [refundMethod, setRefundMethod] = useState<'Cash' | 'Store Credit'>('Cash');
  const [currency, setCurrency] = useState('ILS');
  const [exchangeRate, setExchangeRate] = useState(1.0);
  const [taxRate, setTaxRate] = useState(0.16);
  const [discount, setDiscount] = useState('0');
  const [paymentAccount, setPaymentAccount] = useState('1001'); // Default Cashbox
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<ReturnItem[]>([
    { productId: 0, quantity: 0, unitPrice: 0, unitUsed: '', code: '', name: '' }
  ]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [defaultWarehouseId, setDefaultWarehouseId] = useState<number | undefined>(undefined);

  useEffect(() => {
    const fetchWarehouses = async () => {
      try {
        const res = await fetch('/api/warehouses?activeOnly=true');
        if (res.ok) {
          const data = await res.json();
          const list = data.warehouses || [];
          setWarehouses(list);
          const defaultWh = list.find((w: any) => w.is_default === 1) || list[0];
          if (defaultWh) {
            setDefaultWarehouseId(defaultWh.id);
            // Pre-fill initial row with default warehouse
            setItems(prev => prev.map(item => item.warehouseId ? item : { ...item, warehouseId: defaultWh.id }));
          }
        }
      } catch (err) {
        console.error('Failed to fetch warehouses', err);
      }
    };
    fetchWarehouses();
  }, []);
  const [partnerSearch, setPartnerSearch] = useState('');
  const [density, setDensity] = useState<'comfortable' | 'compact' | 'ultra-compact'>('comfortable');
  const [submitted, setSubmitted] = useState(false);

  const [loading, setLoading] = useState(false);
  const [searchingInvoice, setSearchingInvoice] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [user, setUser] = useState<any>(null);

  // Auto sequential return number preview
  const [returnNoPreview, setReturnNoPreview] = useState('');

  useEffect(() => {
    fetchPartners();
    fetchProducts();
    fetchAccounts();
    fetchSettings();
    fetchCurrentUser();
  }, [type]);

  useEffect(() => {
    if (prefilledInvoiceNo && prefilledInvoiceType) {
      setType(prefilledInvoiceType);
      setOriginalInvoiceNo(prefilledInvoiceNo);
      loadInvoiceDetails(prefilledInvoiceNo, prefilledInvoiceType);
    }
  }, [prefilledInvoiceNo, prefilledInvoiceType]);

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const data = await res.json();
        setSettings(data.settings || {});
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchCurrentUser = async () => {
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

  const fetchPartners = async () => {
    try {
      const endpoint = type === 'Sales' ? '/api/partners/customers' : '/api/partners/suppliers';
      const res = await fetch(endpoint);
      const data = await res.json();
      if (res.ok) {
        setPartners(type === 'Sales' ? data.customers : data.suppliers);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchProducts = async () => {
    try {
      const res = await fetch('/api/products');
      const data = await res.json();
      if (res.ok) {
        setProducts(data.products || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAccounts = async () => {
    try {
      const res = await fetch('/api/accounts');
      if (res.ok) {
        const data = await res.json();
        setAccounts(data.accounts || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadInvoiceDetails = async (invNo: string, invType: 'Sales' | 'Purchase') => {
    if (!invNo) return;
    setSearchingInvoice(true);
    setError('');
    try {
      const endpoint = invType === 'Sales' 
        ? `/api/invoices/sales?invoiceNo=${invNo}` 
        : `/api/invoices/purchase?invoiceNo=${invNo}`;
      const res = await fetch(endpoint);
      if (!res.ok) {
        throw new Error(locale === 'ar' ? 'لم يتم العثور على الفاتورة الأصلية.' : 'Original invoice not found.');
      }
      const data = await res.json();
      const invoice = data.invoice;
      const invoiceItems = data.items || [];

      if (invoice) {
        setPartnerId(invType === 'Sales' ? invoice.customer_id : invoice.supplier_id);
        setCurrency(invoice.currency);
        setExchangeRate(invoice.exchange_rate);
        setTaxRate(invoice.tax_rate || 0.16);
        
        // Fetch any previously returned quantities for this invoice to show limits
        const prevReturnsRes = await fetch(`/api/reports?type=returns_summary&invoiceNo=${invNo}&invoiceType=${invType}`);
        const previouslyReturnedMap: Record<number, number> = {};
        if (prevReturnsRes.ok) {
          const prevData = await prevReturnsRes.json();
          (prevData.returns || []).forEach((r: any) => {
            previouslyReturnedMap[r.product_id] = (previouslyReturnedMap[r.product_id] || 0) + r.quantity;
          });
        }

        const mappedItems = invoiceItems.map((item: any) => ({
          productId: item.product_id,
          quantity: item.quantity - (previouslyReturnedMap[item.product_id] || 0), // Default to remaining returnable quantity
          unitPrice: item.unit_price,
          unitUsed: item.unit_used,
          code: item.code || '',
          name: locale === 'ar' ? item.name_ar : item.name_en,
          originalQty: item.quantity,
          previouslyReturned: previouslyReturnedMap[item.product_id] || 0,
          warehouseId: item.warehouse_id
        })).filter((item: any) => item.quantity > 0); // Only keep items that have returnable quantities

        if (mappedItems.length === 0) {
          setError(locale === 'ar' ? 'هذه الفاتورة تم إرجاعها بالكامل مسبقاً.' : 'This invoice has already been fully returned.');
          setItems([{ productId: 0, quantity: 0, unitPrice: 0, unitUsed: '', code: '', name: '', warehouseId: defaultWarehouseId }]);
        } else {
          setItems(mappedItems);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Error loading invoice');
    } finally {
      setSearchingInvoice(false);
    }
  };

  const handleItemProductChange = (index: number, prodId: number) => {
    const selected = products.find(p => p.id === prodId);
    if (!selected) return;

    const newItems = [...items];
    newItems[index] = {
      productId: prodId,
      quantity: 1,
      unitPrice: type === 'Sales' ? selected.retail_price : selected.purchase_price,
      unitUsed: selected.base_unit,
      code: selected.code,
      name: locale === 'ar' ? selected.name_ar : selected.name_en,
      originalQty: undefined,
      previouslyReturned: undefined,
      warehouseId: defaultWarehouseId
    };
    setItems(newItems);
  };

  const handleItemQtyChange = (index: number, qty: number) => {
    const newItems = [...items];
    const item = newItems[index];

    // Validate limit if original invoice is loaded
    if (item.originalQty !== undefined && item.previouslyReturned !== undefined) {
      const remaining = item.originalQty - item.previouslyReturned;
      if (qty > remaining) {
        setError(
          locale === 'ar' 
            ? `الكمية المرتجعة لا يمكن أن تتجاوز المتبقي (${remaining}) للصنف ${item.name}`
            : `Returned quantity cannot exceed remaining quantity (${remaining}) for item ${item.name}`
        );
        qty = remaining;
      } else {
        setError('');
      }
    }

    item.quantity = qty;
    setItems(newItems);
  };

  const handleItemPriceChange = (index: number, price: number) => {
    const newItems = [...items];
    newItems[index].unitPrice = price;
    setItems(newItems);
  };

  const handleItemWarehouseChange = (index: number, whId: number) => {
    const newItems = [...items];
    newItems[index].warehouseId = whId;
    setItems(newItems);
  };

  const addItemRow = () => {
    setItems([...items, { productId: 0, quantity: 0, unitPrice: 0, unitUsed: '', code: '', name: '', warehouseId: defaultWarehouseId }]);
  };

  const removeItemRow = (index: number) => {
    if (items.length === 1) {
      setItems([{ productId: 0, quantity: 0, unitPrice: 0, unitUsed: '', code: '', name: '', warehouseId: defaultWarehouseId }]);
    } else {
      setItems(items.filter((_, idx) => idx !== index));
    }
  };

  // Calculations
  const filteredPartners = partners.filter(p => 
    p.name.toLowerCase().includes(partnerSearch.toLowerCase()) || 
    p.code.toLowerCase().includes(partnerSearch.toLowerCase())
  );
  
  const subtotalValue = items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);
  const discountValue = Number(discount) || 0;
  const taxableAmount = Math.max(0, subtotalValue - discountValue);
  const taxValue = taxableAmount * taxRate;
  const grandTotalValue = taxableAmount + taxValue;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    // Filter invalid items
    const validItems = items.filter(item => item.productId > 0 && item.quantity > 0);
    if (validItems.length === 0) {
      setError(locale === 'ar' ? 'الرجاء إضافة صنف صالح واحد على الأقل.' : 'Please add at least one valid item.');
      setLoading(false);
      return;
    }

    if (!partnerId) {
      setError(locale === 'ar' ? 'الرجاء اختيار العميل/المورد.' : 'Please select a Customer/Supplier.');
      setLoading(false);
      return;
    }

    const payload = {
      type,
      originalInvoiceNo: originalInvoiceNo || null,
      partnerId: Number(partnerId),
      returnDate: returnDate + ' 12:00:00',
      paymentType,
      refundMethod,
      currency,
      exchangeRate: Number(exchangeRate),
      subtotal: subtotalValue,
      discount: discountValue,
      tax: taxValue,
      taxRate: taxRate,
      grandTotal: grandTotalValue,
      paymentAccount: refundMethod === 'Cash' ? paymentAccount : null,
      reason,
      notes: notes || (type === 'Sales' ? `مردودات مبيعات` : `مردودات مشتريات`),
      items: validItems.map(item => ({
        productId: item.productId,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
        unitUsed: item.unitUsed,
        warehouseId: item.warehouseId
      }))
    };

    try {
      const res = await fetch('/api/invoices/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok) {
        setSuccess(locale === 'ar' ? 'تم تسجيل فاتورة المردودات بنجاح وتحديث المخزون والحسابات!' : 'Return invoice registered successfully!');
        if (onSuccess) {
          setTimeout(() => {
            onSuccess();
          }, 1500);
        } else {
          // Reset Form
          setOriginalInvoiceNo('');
          setPartnerId('');
          setDiscount('0');
          setReason('');
          setNotes('');
          setItems([{ productId: 0, quantity: 0, unitPrice: 0, unitUsed: '', code: '', name: '', warehouseId: defaultWarehouseId }]);
        }
      } else {
        setError(data.message || 'Error creating return document');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to submit return');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start no-print">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-[var(--border-base)] pb-4 gap-4">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-bright)] flex items-center gap-2">
            <RotateCcw className="text-[var(--color-primary)]" size={24} />
            <span>{locale === 'ar' ? 'تسجيل مردودات البيع والشراء' : 'Returns Management (Sales/Purchase)'}</span>
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {locale === 'ar' 
              ? 'تسجيل عمليات إرجاع الأصناف مع التحقق من الكميات الأصلية للفاتورة، وتعديل حركات المستودعات والحسابات وصناديق المال تلقائياً'
              : 'Record product returns against original invoices, automatically updating stock levels and financial balances'}
          </p>
        </div>

        {/* Return Type Toggle */}
        <div className="flex rounded-lg border border-[var(--border-base)] p-0.5 bg-[var(--bg-base)]">
          <button
            type="button"
            onClick={() => { setType('Sales'); setOriginalInvoiceNo(''); setPartnerId(''); setItems([{ productId: 0, quantity: 0, unitPrice: 0, unitUsed: '', code: '', name: '' }]); }}
            className={`px-3 py-1.5 text-xs rounded-md transition-all cursor-pointer font-semibold ${type === 'Sales' ? 'bg-[var(--color-primary)] text-[var(--bg-base)]' : 'text-[var(--text-muted)]'}`}
          >
            {locale === 'ar' ? 'مردودات مبيعات' : 'Sales Return'}
          </button>
          <button
            type="button"
            onClick={() => { setType('Purchase'); setOriginalInvoiceNo(''); setPartnerId(''); setItems([{ productId: 0, quantity: 0, unitPrice: 0, unitUsed: '', code: '', name: '' }]); }}
            className={`px-3 py-1.5 text-xs rounded-md transition-all cursor-pointer font-semibold ${type === 'Purchase' ? 'bg-[var(--color-primary)] text-[var(--bg-base)]' : 'text-[var(--text-muted)]'}`}
          >
            {locale === 'ar' ? 'مردودات مشتريات' : 'Purchase Return'}
          </button>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="p-4 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm flex items-center gap-3">
          <AlertCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm flex items-center gap-3">
          <CheckCircle size={18} className="shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Return Form */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start w-full">
        <div className="lg:col-span-2 space-y-6">
          {/* Document meta settings */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[var(--bg-base)] p-4 rounded-xl border border-[var(--border-base)]">
            {/* Link to Invoice Search */}
            <div className="space-y-1 md:col-span-1">
              <label className="block text-xs font-semibold text-[var(--text-muted)]">{locale === 'ar' ? 'ربط بفاتورة أصلية (اختياري)' : 'Link to Original Invoice (Optional)'}</label>
              <div className="relative">
                <input
                  type="text"
                  value={originalInvoiceNo}
                  onChange={(e) => setOriginalInvoiceNo(e.target.value)}
                  placeholder={locale === 'ar' ? 'مثال: INV-100234' : 'e.g. INV-100234'}
                  className="w-full pl-3 pr-10 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => loadInvoiceDetails(originalInvoiceNo, type)}
                  disabled={searchingInvoice || !originalInvoiceNo}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-[var(--color-primary)] hover:text-[var(--color-primary-hover)] disabled:opacity-40 cursor-pointer border-l border-[var(--border-base)]"
                >
                  {searchingInvoice ? <AlertCircle size={14} className="animate-spin" /> : <Search size={14} />}
                </button>
              </div>
            </div>

            {/* Partner Selector */}
            <div className="space-y-1 md:col-span-1">
              <label className="block text-xs font-semibold text-[var(--text-muted)]">{type === 'Sales' ? (locale === 'ar' ? 'العميل' : 'Customer') : (locale === 'ar' ? 'المورد' : 'Supplier')} <span className="text-rose-500">*</span></label>
              <div className="space-y-1">
                <input 
                  type="text" 
                  placeholder={locale === 'ar' ? '🔍 ابحث باسم الشريك...' : '🔍 Search partner...'}
                  value={partnerSearch}
                  onChange={(e) => setPartnerSearch(e.target.value)}
                  className="w-full px-3 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
                />
                <select
                  value={partnerId}
                  required
                  onChange={(e) => setPartnerId(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none cursor-pointer"
                >
                  <option value="">{locale === 'ar' ? 'اختر الشريك...' : 'Select Partner...'}</option>
                  {filteredPartners.map(p => (
                    <option key={p.id} value={p.id}>{p.code} - {p.name}</option>
                  ))}
                </select>
                {submitted && !partnerId && (
                  <span className="text-red-500 text-[10px] block mt-1">{locale === 'ar' ? 'يرجى اختيار الشريك المقابل للفاتورة' : 'This field is required'}</span>
                )}
              </div>
            </div>

            {/* Return Date */}
            <div className="space-y-1 md:col-span-1">
              <label className="block text-xs font-semibold text-[var(--text-muted)]">{locale === 'ar' ? 'تاريخ المرتجع' : 'Return Date'}</label>
              <input
                type="date"
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
              />
            </div>
          </div>

          {/* Return Items Panel */}
          <div className="space-y-2">
            <div className="flex justify-between items-center bg-[var(--bg-surface)] p-3 rounded-lg border border-[var(--border-base)]">
              <h3 className="text-sm font-bold text-[var(--text-muted)] uppercase">{locale === 'ar' ? 'أصناف المرتجع' : 'Returned Items'}</h3>
              <div className="flex gap-4 items-center">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setDensity('comfortable')}
                    className={`px-2 py-0.5 text-[10px] rounded border ${density === 'comfortable' ? 'bg-[var(--color-primary)] text-[var(--bg-base)] border-[var(--color-primary)] font-bold' : 'border-[var(--border-base)] text-[var(--text-muted)]'}`}
                  >
                    {locale === 'ar' ? 'مريح' : 'Cozy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDensity('compact')}
                    className={`px-2 py-0.5 text-[10px] rounded border ${density === 'compact' ? 'bg-[var(--color-primary)] text-[var(--bg-base)] border-[var(--color-primary)] font-bold' : 'border-[var(--border-base)] text-[var(--text-muted)]'}`}
                  >
                    {locale === 'ar' ? 'مدمج' : 'Compact'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDensity('ultra-compact')}
                    className={`px-2 py-0.5 text-[10px] rounded border ${density === 'ultra-compact' ? 'bg-[var(--color-primary)] text-[var(--bg-base)] border-[var(--color-primary)] font-bold' : 'border-[var(--border-base)] text-[var(--text-muted)]'}`}
                  >
                    {locale === 'ar' ? 'دقيق جداً' : 'Ultra-Compact'}
                  </button>
                </div>
                {!originalInvoiceNo && (
                  <button
                    type="button"
                    onClick={addItemRow}
                    className="flex items-center gap-1 px-2 py-1 bg-[var(--color-primary-light)] border border-[var(--border-base)] hover:bg-[var(--color-primary)]/20 text-[var(--color-primary)] text-[11px] font-semibold rounded transition-all cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>{locale === 'ar' ? 'إضافة صنف' : 'Add Item'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Table */}
            <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
              <div className="max-h-[350px] overflow-y-auto relative">
                <table className="w-full text-xs text-start">
                  <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)] sticky top-0 z-10 shadow-sm">
                    <tr>
                      <th className="py-2 px-3 text-start w-10">#</th>
                      <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم الصنف' : 'Item Name'}</th>
                      <th className="py-2 px-3 text-start w-32">{locale === 'ar' ? 'المستودع' : 'Warehouse'}</th>
                      <th className="py-2 px-3 text-center w-24">{locale === 'ar' ? 'الكمية المرتجعة' : 'Return Qty'}</th>
                      <th className="py-2 px-3 text-center w-24">{locale === 'ar' ? 'الوحدة' : 'Unit'}</th>
                      <th className="py-2 px-3 text-end w-32">{locale === 'ar' ? 'سعر المرتجع للوحدة' : 'Unit Price'}</th>
                      <th className="py-2 px-3 text-end w-36">{locale === 'ar' ? 'الإجمالي' : 'Total'}</th>
                      <th className="py-2 px-3 text-center w-12"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-base)] bg-[var(--bg-surface)]">
                    {items.map((item, idx) => {
                      const rowPadding = density === 'comfortable' ? 'p-2' : density === 'compact' ? 'p-1.5' : 'p-1';
                      return (
                        <tr key={idx} className="hover:bg-[var(--bg-hover)]/30 transition-all font-mono">
                          <td className={`${rowPadding} text-start text-[var(--text-muted)]`}>{idx + 1}</td>
                          <td className={`${rowPadding} text-start font-sans`}>
                            {originalInvoiceNo ? (
                              <div className="text-sm font-semibold text-[var(--text-bright)] py-1.5">
                                {item.name}
                                {item.originalQty !== undefined && (
                                  <span className="block text-[10px] text-[var(--text-muted)] mt-0.5">
                                    {locale === 'ar' 
                                      ? `الفاتورة الأصلية: ${item.originalQty} | المرتجع سابقاً: ${item.previouslyReturned}` 
                                      : `Original invoice: ${item.originalQty} | Returned previously: ${item.previouslyReturned}`}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <select
                                value={item.productId || ''}
                                required
                                onChange={(e) => handleItemProductChange(idx, Number(e.target.value))}
                                className={`w-full px-2 py-1.5 border rounded text-xs text-[var(--text-bright)] focus:outline-none cursor-pointer font-sans ${
                                  submitted && !item.productId ? 'border-red-500 bg-[var(--bg-surface)]' : 'border-[var(--border-base)] bg-[var(--bg-base)]'
                                }`}
                              >
                                <option value="">{locale === 'ar' ? 'اختر منتج...' : 'Select item...'}</option>
                                {products.map(p => (
                                  <option key={p.id} value={p.id}>{p.code} - {locale === 'ar' ? p.name_ar : p.name_en}</option>
                                ))}
                              </select>
                            )}
                            {submitted && !item.productId && !originalInvoiceNo && (
                              <span className="text-red-500 text-[9px] block mt-0.5">{locale === 'ar' ? 'مطلوب' : 'Required'}</span>
                            )}
                          </td>
                          <td className={rowPadding}>
                            <select
                              value={item.warehouseId || ''}
                              required
                              onChange={(e) => handleItemWarehouseChange(idx, Number(e.target.value))}
                              className="w-full px-2 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded text-xs text-[var(--text-bright)] focus:outline-none cursor-pointer"
                            >
                              {warehouses.map(w => (
                                <option key={w.id} value={w.id}>
                                  {locale === 'ar' ? w.warehouse_name_ar : w.warehouse_name_en}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className={rowPadding}>
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              required
                              value={item.quantity || ''}
                              onChange={(e) => handleItemQtyChange(idx, Number(e.target.value))}
                              className={`w-20 px-2 py-1 border rounded text-center text-xs text-[var(--text-bright)] focus:outline-none ${
                                submitted && (!item.quantity || Number(item.quantity) <= 0) ? 'border-red-500 bg-[var(--bg-surface)]' : 'border-[var(--border-base)] bg-[var(--bg-base)]'
                              }`}
                            />
                            {submitted && (!item.quantity || Number(item.quantity) <= 0) && (
                              <span className="text-red-500 text-[9px] block mt-0.5">{locale === 'ar' ? 'غير صالح' : 'Invalid'}</span>
                            )}
                          </td>
                          <td className={`${rowPadding} text-center text-[var(--text-muted)] font-sans`}>
                            {item.unitUsed || '-'}
                          </td>
                          <td className={rowPadding}>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              required
                              disabled={originalInvoiceNo !== ''} // Disabled if linked to invoice to preserve prices
                              value={item.unitPrice || ''}
                              onChange={(e) => handleItemPriceChange(idx, Number(e.target.value))}
                              className="w-24 px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-base)] rounded text-end text-xs text-[var(--text-bright)] focus:outline-none disabled:opacity-60"
                            />
                          </td>
                          <td className={`${rowPadding} text-end text-sm font-bold text-[var(--text-bright)]`}>
                            {(item.quantity * item.unitPrice).toFixed(2)} {currency === 'ILS' ? '₪' : '$'}
                          </td>
                          <td className={`${rowPadding} text-center`}>
                            {!originalInvoiceNo && (
                              <button
                                type="button"
                                onClick={() => removeItemRow(idx)}
                                className="text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                              >
                                <Trash size={14} />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div> {/* End left column */}

        {/* Right Sticky Column */}
        <div className="lg:sticky lg:top-20 space-y-6 h-fit">
          {/* Refund & Finance Rules */}
          <div className="p-5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] text-start space-y-4">
            <h3 className="text-xs font-bold text-[var(--color-primary)] uppercase tracking-wider border-b border-[var(--border-base)] pb-2">
              {locale === 'ar' ? 'طريقة التعويض والمالية' : 'Refund Method & Finance'}
            </h3>
            
            <div className="space-y-4">
              {/* Refund Method */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[var(--text-muted)]">{locale === 'ar' ? 'طريقة التعويض / Refund' : 'Refund Method'}</label>
                <select
                  value={refundMethod}
                  onChange={(e) => {
                    setRefundMethod(e.target.value as any);
                    if (e.target.value === 'Store Credit') {
                      setPaymentType('Credit');
                    } else {
                      setPaymentType('Cash');
                    }
                  }}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none cursor-pointer"
                >
                  <option value="Cash">{locale === 'ar' ? 'نقدي (استرداد مالي)' : 'Cash Refund'}</option>
                  <option value="Store Credit">{locale === 'ar' ? 'رصيد دائن للحساب' : 'Store Credit (Account balance)'}</option>
                </select>
              </div>

              {/* Refund Account (Cashbox/Bank) */}
              {refundMethod === 'Cash' && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[var(--text-muted)]">{locale === 'ar' ? 'حساب الاسترداد المالي' : 'Refund Account'}</label>
                  <select
                    value={paymentAccount}
                    onChange={(e) => setPaymentAccount(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none cursor-pointer"
                  >
                    {accounts.filter(a => a.account_code.startsWith('1001') || a.account_code.startsWith('1002')).map(a => (
                      <option key={a.account_code} value={a.account_code}>
                        {a.account_code} - {locale === 'ar' ? a.name_ar : a.name_en}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Reason */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[var(--text-muted)]">{locale === 'ar' ? 'سبب الإرجاع' : 'Reason for Return'}</label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={locale === 'ar' ? 'مثال: بضاعة تالفة...' : 'e.g. Damaged stock...'}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Pricing Summary Card */}
          <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-4">
            <h3 className="text-xs font-bold text-[var(--color-primary)] uppercase tracking-wider border-b border-[var(--border-base)] pb-2">
              {locale === 'ar' ? 'ملخص الحساب والتعويض' : 'Summary & Refund'}
            </h3>
            
            <div className="space-y-3 font-mono text-xs">
              <div className="flex justify-between text-[var(--text-muted)]">
                <span>{locale === 'ar' ? 'المجموع الفرعي:' : 'Subtotal:'}</span>
                <span>{subtotalValue.toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</span>
              </div>
              
              {/* Discount */}
              <div className="flex justify-between items-center text-[var(--text-muted)] gap-4">
                <span>{locale === 'ar' ? 'خصم إضافي:' : 'Extra Discount:'}</span>
                <div className="flex items-center gap-1 justify-end font-sans">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-16 px-1.5 py-0.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-end text-xs text-[var(--text-bright)] focus:outline-none font-mono"
                  />
                  <span>{currency === 'ILS' ? '₪' : '$'}</span>
                </div>
              </div>

              <div className="flex justify-between text-[var(--text-muted)]">
                <span>{locale === 'ar' ? `الضريبة (${(taxRate*100).toFixed(0)}%):` : `VAT (${(taxRate*100).toFixed(0)}%):`}</span>
                <span>{taxValue.toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</span>
              </div>

              <div className="flex justify-between text-lg font-bold text-[var(--text-bright)] border-t border-[var(--border-base)] pt-2">
                <span>{locale === 'ar' ? 'قيمة التعويض الكلي:' : 'Total Refund:'}</span>
                <span>{grandTotalValue.toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</span>
              </div>
            </div>

            <div className="space-y-2 text-start font-sans">
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'ملاحظات إضافية' : 'Additional Notes'}</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder={locale === 'ar' ? 'ملاحظات الفاتورة...' : 'Notes...'}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-sans"
              />
            </div>

            <div className="pt-4 flex justify-end gap-3 no-print">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-50 text-[var(--bg-base)] text-sm font-semibold rounded-lg cursor-pointer transition-all flex items-center justify-center gap-2"
              >
                {loading ? <AlertCircle size={16} className="animate-spin" /> : <RotateCcw size={16} />}
                <span>{locale === 'ar' ? 'ترحيل مستند المرتجع' : 'Post Return Document'}</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
