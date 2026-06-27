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
          previouslyReturned: previouslyReturnedMap[item.product_id] || 0
        })).filter((item: any) => item.quantity > 0); // Only keep items that have returnable quantities

        if (mappedItems.length === 0) {
          setError(locale === 'ar' ? 'هذه الفاتورة تم إرجاعها بالكامل مسبقاً.' : 'This invoice has already been fully returned.');
          setItems([{ productId: 0, quantity: 0, unitPrice: 0, unitUsed: '', code: '', name: '' }]);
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
      previouslyReturned: undefined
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

  const addItemRow = () => {
    setItems([...items, { productId: 0, quantity: 0, unitPrice: 0, unitUsed: '', code: '', name: '' }]);
  };

  const removeItemRow = (index: number) => {
    if (items.length === 1) {
      setItems([{ productId: 0, quantity: 0, unitPrice: 0, unitUsed: '', code: '', name: '' }]);
    } else {
      setItems(items.filter((_, idx) => idx !== index));
    }
  };

  // Calculations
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
        unitUsed: item.unitUsed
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
          setItems([{ productId: 0, quantity: 0, unitPrice: 0, unitUsed: '', code: '', name: '' }]);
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
    <div className="p-6 rounded-xl border border-[#30363d] bg-[#161b22] shadow-lg space-y-6 text-start no-print">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-[#30363d] pb-4 gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#f0f6fc] flex items-center gap-2">
            <RotateCcw className="text-teal-400" size={24} />
            <span>{locale === 'ar' ? 'تسجيل مردودات البيع والشراء' : 'Returns Management (Sales/Purchase)'}</span>
          </h2>
          <p className="text-xs text-[#8b949e] mt-1">
            {locale === 'ar' 
              ? 'تسجيل عمليات إرجاع الأصناف مع التحقق من الكميات الأصلية للفاتورة، وتعديل حركات المستودعات والحسابات وصناديق المال تلقائياً'
              : 'Record product returns against original invoices, automatically updating stock levels and financial balances'}
          </p>
        </div>

        {/* Return Type Toggle */}
        <div className="flex rounded-lg border border-[#30363d] p-0.5 bg-[#0d1117]">
          <button
            type="button"
            onClick={() => { setType('Sales'); setOriginalInvoiceNo(''); setPartnerId(''); setItems([{ productId: 0, quantity: 0, unitPrice: 0, unitUsed: '', code: '', name: '' }]); }}
            className={`px-3 py-1.5 text-xs rounded-md transition-all cursor-pointer font-semibold ${type === 'Sales' ? 'bg-teal-400 text-[#0d1117]' : 'text-[#8b949e]'}`}
          >
            {locale === 'ar' ? 'مردودات مبيعات' : 'Sales Return'}
          </button>
          <button
            type="button"
            onClick={() => { setType('Purchase'); setOriginalInvoiceNo(''); setPartnerId(''); setItems([{ productId: 0, quantity: 0, unitPrice: 0, unitUsed: '', code: '', name: '' }]); }}
            className={`px-3 py-1.5 text-xs rounded-md transition-all cursor-pointer font-semibold ${type === 'Purchase' ? 'bg-teal-400 text-[#0d1117]' : 'text-[#8b949e]'}`}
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
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Document meta settings */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Link to Invoice Search */}
          <div className="space-y-1 md:col-span-2">
            <label className="block text-xs font-semibold text-[#8b949e]">{locale === 'ar' ? 'ربط بفاتورة أصلية (اختياري)' : 'Link to Original Invoice (Optional)'}</label>
            <div className="relative">
              <input
                type="text"
                value={originalInvoiceNo}
                onChange={(e) => setOriginalInvoiceNo(e.target.value)}
                placeholder={locale === 'ar' ? 'مثال: INV-100234' : 'e.g. INV-100234'}
                className="w-full pl-3 pr-10 py-2 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => loadInvoiceDetails(originalInvoiceNo, type)}
                disabled={searchingInvoice || !originalInvoiceNo}
                className="absolute inset-y-0 right-0 px-3 flex items-center text-teal-400 hover:text-teal-300 disabled:opacity-40 cursor-pointer border-l border-[#30363d]"
              >
                {searchingInvoice ? <AlertCircle size={16} className="animate-spin" /> : <Search size={16} />}
              </button>
            </div>
            <p className="text-[10px] text-[#8b949e] mt-1">
              {locale === 'ar' ? 'يساعد ربط الفاتورة على التحقق التلقائي من كميات المواد لمنع تجاوز الكميات المبيعة/المشتراة' : 'Linking validates item quantities to prevent returning more than invoiced'}
            </p>
          </div>

          {/* Partner Selector */}
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#8b949e]">{type === 'Sales' ? (locale === 'ar' ? 'العميل' : 'Customer') : (locale === 'ar' ? 'المورد' : 'Supplier')}</label>
            <select
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
              className="w-full px-3 py-2 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none cursor-pointer"
            >
              <option value="">{locale === 'ar' ? 'اختر الشريك...' : 'Select Partner...'}</option>
              {partners.map(p => (
                <option key={p.id} value={p.id}>{p.code} - {p.name}</option>
              ))}
            </select>
          </div>

          {/* Return Date */}
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#8b949e]">{locale === 'ar' ? 'تاريخ المرتجع' : 'Return Date'}</label>
            <input
              type="date"
              value={returnDate}
              onChange={(e) => setReturnDate(e.target.value)}
              className="w-full px-3 py-2 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
            />
          </div>
        </div>

        {/* Refund & Finance Rules */}
        <div className="p-4 rounded-xl border border-[#30363d] bg-[#0d1117] grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Refund Method */}
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#8b949e]">{locale === 'ar' ? 'طريقة التعويض / Refund' : 'Refund Method'}</label>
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
              className="w-full px-3 py-2 border border-[#30363d] bg-[#161b22] rounded-lg text-sm text-[#f0f6fc] focus:outline-none cursor-pointer"
            >
              <option value="Cash">{locale === 'ar' ? 'نقدي (استرداد مالي)' : 'Cash Refund'}</option>
              <option value="Store Credit">{locale === 'ar' ? 'رصيد دائن للحساب' : 'Store Credit (Account balance)'}</option>
            </select>
          </div>

          {/* Refund Account (Cashbox/Bank) */}
          {refundMethod === 'Cash' && (
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#8b949e]">{locale === 'ar' ? 'حساب الاسترداد المالي' : 'Refund Account'}</label>
              <select
                value={paymentAccount}
                onChange={(e) => setPaymentAccount(e.target.value)}
                className="w-full px-3 py-2 border border-[#30363d] bg-[#161b22] rounded-lg text-sm text-[#f0f6fc] focus:outline-none cursor-pointer"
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
          <div className="space-y-1 md:col-span-2">
            <label className="block text-xs font-semibold text-[#8b949e]">{locale === 'ar' ? 'سبب الإرجاع' : 'Reason for Return'}</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={locale === 'ar' ? 'مثال: بضاعة تالفة، عدم مطابقة للمواصفات...' : 'e.g. Damaged stock, wrong specifications...'}
              className="w-full px-3 py-2 border border-[#30363d] bg-[#161b22] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
            />
          </div>
        </div>

        {/* Return Items Panel */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-[#8b949e] uppercase">{locale === 'ar' ? 'أصناف المرتجع' : 'Returned Items'}</h3>
            {!originalInvoiceNo && (
              <button
                type="button"
                onClick={addItemRow}
                className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#21262d] border border-[#30363d] hover:bg-[#30363d] text-teal-400 text-xs font-semibold transition-all cursor-pointer"
              >
                <Plus size={12} />
                <span>{locale === 'ar' ? 'إضافة صنف' : 'Add Item'}</span>
              </button>
            )}
          </div>

          <div className="border border-[#30363d] rounded-lg overflow-hidden bg-[#0d1117]">
            <table className="w-full text-xs text-start">
              <thead className="bg-[#161b22] text-[#8b949e] border-b border-[#30363d]">
                <tr>
                  <th className="py-2 px-3 text-start w-10">#</th>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم الصنف' : 'Item Name'}</th>
                  <th className="py-2 px-3 text-center w-24">{locale === 'ar' ? 'الكمية المرتجعة' : 'Return Qty'}</th>
                  <th className="py-2 px-3 text-center w-24">{locale === 'ar' ? 'الوحدة' : 'Unit'}</th>
                  <th className="py-2 px-3 text-end w-32">{locale === 'ar' ? 'سعر المرتجع للوحدة' : 'Unit Price'}</th>
                  <th className="py-2 px-3 text-end w-36">{locale === 'ar' ? 'الإجمالي' : 'Total'}</th>
                  <th className="py-2 px-3 text-center w-12"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d]">
                {items.map((item, idx) => (
                  <tr key={idx} className="hover:bg-[#161b22]/30 transition-all font-mono">
                    <td className="p-2 text-start text-[#8b949e]">{idx + 1}</td>
                    <td className="p-2 text-start font-sans">
                      {originalInvoiceNo ? (
                        <div className="text-sm font-semibold text-[#f0f6fc] py-1.5">
                          {item.name}
                          {item.originalQty !== undefined && (
                            <span className="block text-[10px] text-[#8b949e] mt-0.5">
                              {locale === 'ar' 
                                ? `الفاتورة الأصلية: ${item.originalQty} | المرتجع سابقاً: ${item.previouslyReturned}` 
                                : `Original invoice: ${item.originalQty} | Returned previously: ${item.previouslyReturned}`}
                            </span>
                          )}
                        </div>
                      ) : (
                        <select
                          value={item.productId || ''}
                          onChange={(e) => handleItemProductChange(idx, Number(e.target.value))}
                          className="w-full px-2 py-1.5 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc] focus:outline-none cursor-pointer font-sans"
                        >
                          <option value="">{locale === 'ar' ? 'اختر منتج...' : 'Select item...'}</option>
                          {products.map(p => (
                            <option key={p.id} value={p.id}>{p.code} - {locale === 'ar' ? p.name_ar : p.name_en}</option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="p-2 text-center">
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        value={item.quantity || ''}
                        onChange={(e) => handleItemQtyChange(idx, Number(e.target.value))}
                        className="w-20 px-2 py-1 border border-[#30363d] bg-[#161b22] rounded text-center text-xs text-[#f0f6fc] focus:outline-none"
                      />
                    </td>
                    <td className="p-2 text-center text-[#8b949e] font-sans">
                      {item.unitUsed || '-'}
                    </td>
                    <td className="p-2 text-end">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        disabled={originalInvoiceNo !== ''} // Disabled if linked to invoice to preserve prices
                        value={item.unitPrice || ''}
                        onChange={(e) => handleItemPriceChange(idx, Number(e.target.value))}
                        className="w-24 px-2 py-1 border border-[#30363d] bg-[#161b22] rounded text-end text-xs text-[#f0f6fc] focus:outline-none disabled:opacity-60"
                      />
                    </td>
                    <td className="p-2 text-end text-sm font-bold text-[#f0f6fc]">
                      {(item.quantity * item.unitPrice).toFixed(2)} {currency === 'ILS' ? '₪' : '$'}
                    </td>
                    <td className="p-2 text-center">
                      {!originalInvoiceNo && (
                        <button
                          type="button"
                          onClick={() => removeItemRow(idx)}
                          className="text-[#8b949e] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pricing Summary & Save */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[#30363d]">
          {/* Notes */}
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#8b949e]">{locale === 'ar' ? 'ملاحظات إضافية' : 'Additional Notes'}</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder={locale === 'ar' ? 'اكتب ملاحظات الفاتورة هنا...' : 'Write return invoice terms/notes...'}
              className="w-full px-3 py-2 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-sans"
            />
          </div>

          {/* Totals panel */}
          <div className="space-y-2 font-mono text-end max-w-sm ml-auto w-full text-sm">
            <div className="flex justify-between text-[#8b949e]">
              <span>{locale === 'ar' ? 'المجموع الفرعي:' : 'Subtotal:'}</span>
              <span>{subtotalValue.toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</span>
            </div>
            
            {/* Discount */}
            <div className="flex justify-between items-center text-[#8b949e] gap-4">
              <span>{locale === 'ar' ? 'خصم إضافي:' : 'Extra Discount:'}</span>
              <div className="flex items-center gap-1 justify-end">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-16 px-1.5 py-0.5 border border-[#30363d] bg-[#0d1117] rounded text-end text-xs text-[#f0f6fc] focus:outline-none"
                />
                <span>{currency === 'ILS' ? '₪' : '$'}</span>
              </div>
            </div>

            <div className="flex justify-between text-[#8b949e]">
              <span>{locale === 'ar' ? `الضريبة (${(taxRate*100).toFixed(0)}%):` : `VAT (${(taxRate*100).toFixed(0)}%):`}</span>
              <span>{taxValue.toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</span>
            </div>

            <div className="flex justify-between text-lg font-bold text-[#f0f6fc] border-t border-[#30363d] pt-2">
              <span>{locale === 'ar' ? 'قيمة التعويض الكلي:' : 'Total Refund:'}</span>
              <span>{grandTotalValue.toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</span>
            </div>

            <div className="pt-4 flex justify-end gap-3 no-print">
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2 bg-teal-400 hover:bg-teal-300 disabled:opacity-50 text-[#0d1117] text-sm font-semibold rounded-lg cursor-pointer transition-all flex items-center gap-2"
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
