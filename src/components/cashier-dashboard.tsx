'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from './rtl-provider';
import { useToast } from './toast-provider';
import { 
  Barcode, Search, ShoppingBag, CreditCard, User, 
  Plus, Minus, Trash2, Printer, XCircle, Pause, Play, CheckCircle2
} from 'lucide-react';

interface Product {
  id: number;
  code: string;
  barcode: string;
  name_ar: string;
  name_en: string;
  base_unit: string;
  purchase_unit: string;
  sales_unit: string;
  purchase_price: number;
  retail_price: number;
  current_stock: number;
  conversion_factor?: number;
}

interface Customer {
  id: number;
  code: string;
  name: string;
  current_balance: number;
}

interface CartItem {
  product: Product;
  quantity: number;
  unitPrice: number;
  discount: number;
  taxable: boolean; // new field: whether VAT applies to this line
  taxRate: number; // per-line VAT rate (e.g., 0.16 for 16%)
  unitUsed?: string;
}

export default function CashierDashboard() {
  const { locale, t } = useTranslation();
  const { showToast } = useToast();

  const getCurrencySymbol = (curr: string) => {
    if (curr === 'USD') return '$';
    if (curr === 'JOD') return 'JD';
    return '₪';
  };

  // Directory lists
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [applyTax, setApplyTax] = useState(true);
  const [keepChangeInBalance, setKeepChangeInBalance] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [permissions, setPermissions] = useState<any[]>([]);
  
  // Cart & checkout
  const [cart, setCart] = useState<CartItem[]>([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Bank' | 'Mixed'>('Cash');
  const [paidAmount, setPaidAmount] = useState<string>('');
  const [discountTotal, setDiscountTotal] = useState<string>('0');
  
  // App States
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [taxRate, setTaxRate] = useState(0.16); // Default 16% VAT
  const [settings, setSettings] = useState<Record<string, string>>({});
  
  // Drafts / Hold sales
  const [heldSales, setHeldSales] = useState<{ id: string; time: string; cart: CartItem[]; customerId: string }[]>([]);
  
  // Print preview
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [lastInvoice, setLastInvoice] = useState<any>(null);

  // Refs for keyboard controls
  const barcodeRef = useRef<HTMLInputElement>(null);
  const paidAmountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchDirectoryData();
    // Focus barcode on load
    setTimeout(() => {
      barcodeRef.current?.focus();
    }, 100);

    // Keyboard listener for shortcuts
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F8') {
        e.preventDefault();
        handleCompleteSale();
      } else if (e.key === 'F9') {
        e.preventDefault();
        barcodeRef.current?.focus();
      } else if (e.key === 'F2') {
        e.preventDefault();
        handleCancelSale();
      } else if (e.key === 'F4') {
        e.preventDefault();
        handleHoldSale();
      } else if (e.key === 'Escape') {
        setShowPrintModal((prev) => {
          if (prev) {
            setLastInvoice(null);
            setTimeout(() => barcodeRef.current?.focus(), 50);
          }
          return false;
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Update paidAmount automatically when cart or discount changes
  const subtotal = cart.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);
  const discountVal = Number(discountTotal) || 0;
  // Tax per line based on taxable flag and taxRate
  const taxAmount = applyTax ? cart.reduce((sum, item) => {
    if (item.taxable) {
      return sum + (item.quantity * item.unitPrice * (item.taxRate ?? taxRate));
    }
    return sum;
  }, 0) : 0;
  const grandTotal = Math.max(0, subtotal - discountVal + taxAmount);

  const [posCurrency, setPosCurrency] = useState<'ILS' | 'USD' | 'JOD'>('ILS');
  const [exchangeRate, setExchangeRate] = useState(1.0);

  useEffect(() => {
    if (posCurrency === 'USD') setExchangeRate(3.7);
    else if (posCurrency === 'JOD') setExchangeRate(5.2);
    else setExchangeRate(1.0);
  }, [posCurrency]);

  const convertedGrandTotal = grandTotal / exchangeRate;
  
  useEffect(() => {
    if (paymentMethod !== 'Mixed') {
      setPaidAmount(convertedGrandTotal.toFixed(2));
    }
  }, [convertedGrandTotal, paymentMethod]);

  const fetchDirectoryData = async () => {
    try {
      const [prodRes, custRes, settingsRes] = await Promise.all([
        fetch('/api/products'),
        fetch('/api/partners/customers'),
        fetch('/api/settings')
      ]);

      if (prodRes.ok) {
        const prodData = await prodRes.json();
        setProducts(prodData.products || []);
      }
      if (custRes.ok) {
        const custData = await custRes.json();
        const custs: Customer[] = custData.customers || [];
        setCustomers(custs);
        
        // Find C1001 walk-in customer and set as default
        const walkIn = custs.find(c => c.code === 'C1001');
        if (walkIn) {
          setSelectedCustomerId(String(walkIn.id));
        } else if (custs.length > 0) {
          setSelectedCustomerId(String(custs[0].id));
        }
      }
      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        setSettings(settingsData.settings || {});
        if (settingsData.settings['Tax Rate']) {
          setTaxRate(Number(settingsData.settings['Tax Rate']) || 0.16);
        }
        const taxDefault = settingsData.settings['Tax Default Behavior'] || 'Enable';
        setApplyTax(taxDefault === 'Enable');
      }

      const userRes = await fetch('/api/auth/me');
      if (userRes.ok) {
        const userData = await userRes.json();
        setUser(userData.user);
      }
      const rolesRes = await fetch('/api/roles');
      if (rolesRes.ok) {
        const rolesData = await rolesRes.json();
        setPermissions(rolesData.permissions || []);
      }
    } catch (err) {
      console.error('Error fetching directory data:', err);
    }
  };

  const checkPermission = (moduleName: string, action: 'view' | 'add' | 'edit' | 'delete' | 'print' | 'export') => {
    if (user?.role === 'Administrator') return true;
    const userPerm = permissions.find(p => p.role === user?.role && p.module_name === moduleName);
    if (!userPerm) return false;
    const col = `can_${action}`;
    return userPerm[col] === 'Yes';
  };

  const handleCartUnitChange = (productId: number, newUnit: string) => {
    setCart(prev => prev.map(item => {
      if (item.product.id !== productId) return item;
      const factor = item.product.conversion_factor || 1.0;
      let newPrice = item.product.retail_price;
      if (newUnit !== item.product.base_unit) {
        newPrice = item.product.retail_price * factor;
      }
      return {
        ...item,
        unitUsed: newUnit,
        unitPrice: Number(newPrice.toFixed(2))
      };
    }));
  };

  // Barcode input scan handler
  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeInput.trim()) return;

    const trimmed = barcodeInput.trim();
    // Search by barcode or code
    const prod = products.find(p => p.barcode === trimmed || p.code.toLowerCase() === trimmed.toLowerCase());
    
    if (prod) {
      addToCart(prod);
      showToast(locale === 'ar' ? `تمت إضافة: ${prod.name_ar}` : `Added: ${prod.name_en}`, 'success');
    } else {
      showToast(locale === 'ar' ? `المنتج بالرمز ${trimmed} غير موجود` : `Product with code ${trimmed} not found`, 'error');
    }
    
    setBarcodeInput('');
    barcodeRef.current?.focus();
  };

  // Search input handler
  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (!val.trim()) {
      setSearchResults([]);
      return;
    }
    const query = val.toLowerCase();
    const filtered = products.filter(p => 
      p.code.toLowerCase().includes(query) ||
      (p.barcode && p.barcode.includes(query)) ||
      p.name_ar.toLowerCase().includes(query) ||
      p.name_en.toLowerCase().includes(query)
    );
    setSearchResults(filtered.slice(0, 10));
  };

  const addToCart = (prod: Product) => {
    const existing = cart.find(item => item.product.id === prod.id);
    if (existing) {
      setCart(cart.map(item => 
        item.product.id === prod.id 
          ? { ...item, quantity: item.quantity + 1 }
          : item
      ));
    } else {
      setCart([...cart, { product: prod, quantity: 1, unitPrice: prod.retail_price, discount: 0, taxable: true, taxRate: taxRate }]);
    }
    setSearchQuery('');
    setSearchResults([]);
    barcodeRef.current?.focus();
  };

  const updateCartQty = (productId: number, qty: number) => {
    if (qty <= 0) {
      setCart(cart.filter(item => item.product.id !== productId));
      return;
    }
    setCart(cart.map(item => 
      item.product.id === productId ? { ...item, quantity: qty } : item
    ));
  };

  const updateCartPrice = (productId: number, price: number) => {
    setCart(cart.map(item => 
      item.product.id === productId ? { ...item, unitPrice: price } : item
    ));
  };

  const removeFromCart = (productId: number) => {
    setCart(cart.filter(item => item.product.id !== productId));
  };

  const handleCancelSale = () => {
    if (cart.length === 0) return;
    const confirmMsg = locale === 'ar' ? 'هل أنت متأكد من إلغاء العملية الحالية؟' : 'Are you sure you want to cancel the current sale?';
    if (window.confirm(confirmMsg)) {
      setCart([]);
      setDiscountTotal('0');
      setSuccessMsg('');
      setErrorMsg('');
      barcodeRef.current?.focus();
    }
  };

  const handleHoldSale = () => {
    if (cart.length === 0) {
      showToast(locale === 'ar' ? 'السلة فارغة حالياً' : 'Cart is empty', 'warning');
      return;
    }
    const newHold = {
      id: 'HOLD-' + Math.floor(Math.random() * 9000 + 1000),
      time: new Date().toLocaleTimeString(locale, { numberingSystem: 'latn' }),
      cart: [...cart],
      customerId: selectedCustomerId
    };
    setHeldSales([...heldSales, newHold]);
    setCart([]);
    setDiscountTotal('0');
    showToast(locale === 'ar' ? `تم تعليق العملية برقم: ${newHold.id}` : `Sale suspended with ID: ${newHold.id}`, 'info');
    barcodeRef.current?.focus();
  };

  const resumeHeldSale = (holdId: string) => {
    const held = heldSales.find(h => h.id === holdId);
    if (!held) return;
    setCart(held.cart);
    setSelectedCustomerId(held.customerId);
    setHeldSales(heldSales.filter(h => h.id !== holdId));
    showToast(locale === 'ar' ? `تم استئناف العملية: ${holdId}` : `Resumed suspended sale: ${holdId}`, 'info');
    barcodeRef.current?.focus();
  };

  const handleCompleteSale = async () => {
    if (loading) return;

    if (cart.length === 0) {
      showToast(locale === 'ar' ? 'السلة فارغة. يرجى إضافة منتجات أولاً.' : 'Cart is empty. Please add items.', 'warning');
      return;
    }
    if (!selectedCustomerId) {
      showToast(locale === 'ar' ? 'يرجى اختيار العميل.' : 'Please select customer.', 'warning');
      return;
    }

    const paidAmt = Number(paidAmount) || 0;
    if (paidAmt < 0) {
      showToast(locale === 'ar' ? 'المبلغ المدفوع غير صالح' : 'Invalid paid amount', 'error');
      return;
    }

    setLoading(true);

    try {
      const seqRes = await fetch('/api/settings/next-number?type=POS');
      const seqData = await seqRes.json();
      if (!seqRes.ok || !seqData.invoiceNo) {
        throw new Error(seqData.message || 'Failed to generate POS invoice number');
      }
      const invoiceNo = seqData.invoiceNo;

      const payload: any = {
        invoiceNo,
        invoiceDate: new Date().toISOString().split('T')[0],
        customerId: Number(selectedCustomerId),
        paymentType: paymentMethod,
        currency: posCurrency,
        exchangeRate,
        subtotal: subtotal / exchangeRate,
        discount: discountVal / exchangeRate,
        tax: taxAmount / exchangeRate,
        taxRate,
        grandTotal: convertedGrandTotal,
        paidAmount: paidAmt,
        paymentAccount: paymentMethod === 'Bank' ? '1002' : '1001',
        paymentDate: new Date().toISOString().split('T')[0],
        paymentNotes: locale === 'ar' ? 'عملية بيع سريعة عبر واجهة الكاشير' : 'POS sale via cashier interface',
        items: cart.map(item => ({
          productId: item.product.id,
          quantity: item.quantity,
          unitPrice: item.unitPrice / exchangeRate,
          unitUsed: item.unitUsed || item.product.sales_unit
        })),
        keepChange: keepChangeInBalance ? 1 : 0
      };

      const res = await fetch('/api/invoices/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Sale posting failed');
      }

      showToast(locale === 'ar' ? `تمت عملية البيع بنجاح! رقم الفاتورة: ${data.invoiceNo || invoiceNo}` : `Sale completed successfully! Invoice: ${data.invoiceNo || invoiceNo}`, 'success');
      setLastInvoice({
        ...payload,
        invoiceNo: data.invoiceNo || invoiceNo,
        customerName: customers.find(c => String(c.id) === selectedCustomerId)?.name || 'زبون نقدي',
        changeAmount: Math.max(0, paidAmt - grandTotal),
        keepChange: payload.keepChange
      });

      // Clear cart
      setCart([]);
      setDiscountTotal('0');
      setKeepChangeInBalance(false);
      
      setShowPrintModal(true);
      fetchDirectoryData();
    } catch (err: any) {
      showToast(err.message || (locale === 'ar' ? 'حدث خطأ غير متوقع أثناء إتمام البيع' : 'An error occurred completing sale'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const changeAmt = Math.max(0, (Number(paidAmount) || 0) - convertedGrandTotal);
  const remainingAmt = Math.max(0, convertedGrandTotal - (Number(paidAmount) || 0));

  return (
    <div className="space-y-6 text-start" style={{ direction: locale === 'ar' ? 'rtl' : 'ltr' }}>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg flex flex-col space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-base)] pb-3">
            <h2 className="text-lg font-bold text-[var(--text-bright)] flex items-center gap-2">
              <ShoppingBag className="text-[var(--color-primary)]" size={20} />
              <span>{locale === 'ar' ? 'سلة المبيعات الحالية' : 'Current Sales Cart'}</span>
            </h2>
            <div className="flex gap-2">
              <span className="text-xs bg-[var(--bg-hover)] text-[var(--text-muted)] px-2 py-1 rounded">F9: باركود</span>
              <span className="text-xs bg-[var(--bg-hover)] text-[var(--text-muted)] px-2 py-1 rounded">F8: دفع</span>
              <span className="text-xs bg-[var(--bg-hover)] text-[var(--text-muted)] px-2 py-1 rounded">F4: تعليق</span>
            </div>
          </div>

          <form onSubmit={handleBarcodeSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Barcode className="absolute right-3 top-2.5 text-[var(--text-muted)]" size={18} />
              <input
                ref={barcodeRef}
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder={locale === 'ar' ? 'امسح الباركود أو اكتب رمز الصنف ثم اضغط Enter...' : 'Scan barcode or enter code...'}
                className="w-full pr-10 pl-3 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] font-mono text-right"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] rounded-lg font-semibold text-sm transition-all"
            >
              {locale === 'ar' ? 'إضافة' : 'Add'}
            </button>
          </form>

          <div className="flex-1 border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)] min-h-[300px]">
            <table className="w-full text-sm">
              <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                <tr>
                  <th className="py-2 px-3 text-right">{locale === 'ar' ? 'الصنف' : 'Item'}</th>
                  <th className="py-2 px-3 text-center w-24">{locale === 'ar' ? 'الكمية' : 'Qty'}</th>
                  <th className="py-2 px-3 text-center w-20">{locale === 'ar' ? 'الوحدة' : 'Unit'}</th>
                  <th className="py-2 px-3 text-center w-24">{locale === 'ar' ? 'السعر (₪)' : 'Price'}</th>
                  <th className="py-2 px-3 text-left w-24">{locale === 'ar' ? 'المجموع (₪)' : 'Total'}</th>
                  <th className="py-2 px-2 text-center w-12">&nbsp;</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-base)]">
                {cart.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-[var(--text-muted)] italic font-sans">
                      {locale === 'ar' ? 'السلة فارغة. ابدأ بمسح الباركود أو البحث عن صنف' : 'Cart is empty. Scan products to start.'}
                    </td>
                  </tr>
                ) : (
                  cart.map((item) => (
                    <tr key={item.product.id} className="hover:bg-[var(--bg-surface)]/30 transition-all font-mono text-xs">
                      <td className="p-3 text-right">
                        <span className="font-semibold text-[var(--text-bright)] block font-sans text-start">
                          {locale === 'ar' ? item.product.name_ar : item.product.name_en}
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)] block font-mono text-start">
                          {item.product.code} {item.product.barcode ? `| ${item.product.barcode}` : ''}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.product.id, item.quantity - 1)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-bold border border-rose-500/20 text-sm transition-all cursor-pointer select-none"
                          >
                            <Minus size={14} />
                          </button>
                          <input
                            type="number"
                            value={item.quantity}
                            onChange={(e) => updateCartQty(item.product.id, Number(e.target.value) || 1)}
                            className="w-14 h-8 text-center bg-[var(--bg-base)] border border-[var(--border-base)] rounded-lg text-[var(--text-bright)] font-bold text-xs focus:outline-none font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.product.id, item.quantity + 1)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/20 text-sm transition-all cursor-pointer select-none"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </td>
                      <td className="p-3 text-center">
                        {item.product.conversion_factor && item.product.conversion_factor > 1 ? (
                          <select
                            value={item.unitUsed || item.product.base_unit}
                            onChange={(e) => handleCartUnitChange(item.product.id, e.target.value)}
                            className="px-1 py-0.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded text-xs text-[var(--text-bright)] focus:outline-none cursor-pointer font-sans"
                          >
                            <option value={item.product.base_unit}>{item.product.base_unit}</option>
                            <option value={item.product.sales_unit}>{item.product.sales_unit}</option>
                          </select>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)] font-sans">{item.unitUsed || item.product.base_unit}</span>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <input
                          type="number"
                          step="0.01"
                          value={item.unitPrice}
                          onChange={(e) => updateCartPrice(item.product.id, Number(e.target.value) || 0)}
                          className="w-16 text-center bg-[var(--bg-base)] border border-[var(--border-base)] rounded text-[var(--text-bright)] py-0.5 text-xs focus:outline-none"
                        />
                      </td>
                      <td className="p-3 text-left font-bold text-[var(--color-primary)]">
                        {(item.quantity * item.unitPrice).toFixed(2)}
                      </td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.product.id)}
                          className="text-red-400 hover:text-red-300 transition-all cursor-pointer"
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

        <div className="space-y-6">
          <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-bright)] flex items-center gap-1.5 border-b border-[var(--border-base)] pb-2">
              <Search size={16} className="text-[var(--color-primary)]" />
              <span>{locale === 'ar' ? 'البحث السريع عن الأصناف' : 'Quick Item Search'}</span>
            </h3>
            
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder={locale === 'ar' ? 'ابحث بالاسم أو الباركود...' : 'Search by name or code...'}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] font-sans text-right"
              />
              {searchResults.length > 0 && (
                <div className="absolute left-0 right-0 mt-1 rounded-lg border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-xl z-10 max-h-60 overflow-y-auto divide-y divide-[var(--border-base)]">
                  {searchResults.map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addToCart(p)}
                      className="w-full text-right p-2.5 hover:bg-[var(--bg-hover)] transition-all flex justify-between items-center text-xs text-start"
                    >
                      <div className="text-right">
                        <p className="font-bold text-[var(--text-bright)] font-sans text-start">{locale === 'ar' ? p.name_ar : p.name_en}</p>
                        <p className="text-[10px] text-[var(--text-muted)] font-mono text-start">{p.code} | {p.barcode || '-'}</p>
                      </div>
                      <span className="font-bold text-[var(--color-primary)] font-mono">{p.retail_price.toFixed(2)} ₪</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-bright)] flex items-center gap-1.5 border-b border-[var(--border-base)] pb-2">
              <User size={16} className="text-[var(--color-primary)]" />
              <span>{locale === 'ar' ? 'بيانات الزبون وطريقة الدفع' : 'Customer & Checkout details'}</span>
            </h3>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'العميل / المشتري' : 'Select Customer'}
              </label>
              <select
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
              >
                {customers.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'طريقة الدفع' : 'Payment Method'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Cash', 'Bank', 'Mixed'] as const).map(method => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`py-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                      paymentMethod === method
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-primary)]'
                        : 'border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--text-muted)] hover:text-[var(--text-bright)]'
                    }`}
                  >
                    {method === 'Cash' ? (locale === 'ar' ? 'نقدي' : 'Cash') : method === 'Bank' ? (locale === 'ar' ? 'شيك/بنك' : 'Bank') : (locale === 'ar' ? 'مختلط' : 'Mixed')}
                  </button>
                ))}
              </div>
            </div>

            {/* Currency Selector */}
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'عملة المعاملة' : 'Transaction Currency'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['ILS', 'USD', 'JOD'] as const).map(curr => (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => setPosCurrency(curr)}
                    className={`py-1 rounded-lg border text-xs font-mono font-bold transition-all cursor-pointer ${
                      posCurrency === curr
                        ? 'border-teal-400 bg-teal-400/10 text-teal-400'
                        : 'border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--text-muted)] hover:text-[var(--text-bright)]'
                    }`}
                  >
                    {curr}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 bg-[var(--bg-base)] rounded-lg border border-[var(--border-base)] text-xs space-y-2 font-mono">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)] font-sans">{locale === 'ar' ? 'المجموع الفرعي:' : 'Subtotal:'}</span>
                <span className="font-bold text-[var(--text-bright)]">{(subtotal / exchangeRate).toFixed(2)} {getCurrencySymbol(posCurrency)}</span>
              </div>
              <div className="flex justify-between items-center gap-4">
                <span className="text-[var(--text-muted)] font-sans">{locale === 'ar' ? 'خصم إضافي:' : 'Extra Discount:'}</span>
                <input
                  type="number"
                  value={discountTotal}
                  disabled={!checkPermission('Sales_Discount', 'add')}
                  onChange={(e) => setDiscountTotal(e.target.value)}
                  className="w-16 text-left bg-[var(--bg-surface)] border border-[var(--border-base)] rounded text-[var(--text-bright)] font-bold px-1.5 py-0.5 text-xs focus:outline-none disabled:opacity-50"
                />
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[var(--text-muted)] font-sans">{locale === 'ar' ? 'تطبيق ضريبة القيمة المضافة:' : 'Apply VAT Tax:'}</span>
                <input
                  type="checkbox"
                  checked={applyTax}
                  disabled={!checkPermission('Sales_Tax', 'edit')}
                  onChange={(e) => setApplyTax(e.target.checked)}
                  className="rounded border-[var(--border-base)] bg-[var(--bg-surface)] focus:ring-[var(--color-primary)] h-4 w-4 text-[var(--color-primary)] cursor-pointer disabled:opacity-50"
                />
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)] font-sans">{locale === 'ar' ? `ضريبة القيمة المضافة (${(taxRate*100).toFixed(0)}%):` : `VAT (${(taxRate*100).toFixed(0)}%):`}</span>
                <span className="font-bold text-[var(--text-bright)]">{(taxAmount / exchangeRate).toFixed(2)} {getCurrencySymbol(posCurrency)}</span>
              </div>
              <div className="border-t border-[var(--border-base)] my-1"></div>
              <div className="flex justify-between text-sm font-bold">
                <span className="text-[var(--color-primary)] font-sans">{locale === 'ar' ? 'المجموع النهائي:' : 'Net Total:'}</span>
                <span className="text-[var(--color-primary)]">{convertedGrandTotal.toFixed(2)} {getCurrencySymbol(posCurrency)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'المبلغ المقبوض' : 'Paid Amount'}
                </label>
                <input
                  ref={paidAmountRef}
                  type="number"
                  step="0.01"
                  disabled={paymentMethod === 'Bank'}
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {remainingAmt > 0 
                    ? (locale === 'ar' ? 'المتبقي ذمم' : 'Remaining') 
                    : (locale === 'ar' ? 'المتبقي فكة' : 'Change')}
                </label>
                <div className={`w-full px-3 py-1.5 rounded-lg border text-sm font-bold font-mono text-center ${
                  remainingAmt > 0 
                    ? 'bg-amber-500/10 border-amber-500/20 text-amber-400' 
                    : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                }`}>
                  {remainingAmt > 0 ? remainingAmt.toFixed(2) : changeAmt.toFixed(2)} {getCurrencySymbol(posCurrency)}
                </div>
              </div>
            </div>

            {/* Quick Cash Presets depending on transaction currency */}
            {paymentMethod !== 'Bank' && (
              <div className="space-y-1.5 pt-1">
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  {locale === 'ar' ? 'فئات النقد السريعة' : 'Quick Cash Denominations'}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(posCurrency === 'USD' ? [10, 20, 50, 100] : posCurrency === 'JOD' ? [5, 10, 20, 50] : [20, 50, 100, 200]).map(val => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setPaidAmount(String(val))}
                      className="px-2.5 py-1 text-xs font-mono font-bold rounded-lg border border-teal-500/20 bg-teal-500/5 hover:bg-teal-500/10 text-teal-400 cursor-pointer transition-all"
                    >
                      {getCurrencySymbol(posCurrency)}{val}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPaidAmount('')}
                    className="px-2 py-1 text-[10px] rounded-lg border border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--text-muted)] hover:text-rose-400 cursor-pointer transition-all"
                  >
                    {locale === 'ar' ? 'مسح' : 'Clear'}
                  </button>
                </div>
              </div>
            )}

            {changeAmt > 0 && selectedCustomerId && selectedCustomerId !== '1' && (
              <div className="flex items-center gap-2 p-2 bg-[var(--bg-base)] border border-[var(--border-base)] rounded-lg">
                <input
                  type="checkbox"
                  id="keepChange"
                  checked={keepChangeInBalance}
                  onChange={(e) => setKeepChangeInBalance(e.target.checked)}
                  className="rounded border-[var(--border-base)] bg-[var(--bg-surface)] focus:ring-[var(--color-primary)] h-4 w-4 text-[var(--color-primary)] cursor-pointer"
                />
                <label htmlFor="keepChange" className="text-xs text-[var(--text-muted)] font-sans cursor-pointer select-none">
                  {locale === 'ar' ? 'حفظ المتبقي (الفكة) في رصيد حساب العميل' : 'Keep change in customer account balance'}
                </label>
              </div>
            )}

            <div className="pt-2 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleCompleteSale}
                disabled={loading}
                className="col-span-2 py-2.5 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] rounded-lg font-bold text-sm transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <CreditCard size={16} />
                <span>{loading ? t('loading') : (locale === 'ar' ? 'إتمام البيع والسداد (F8)' : 'Complete Sale (F8)')}</span>
              </button>
              
              <button
                type="button"
                onClick={handleHoldSale}
                className="py-1.5 bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/20 text-amber-400 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1"
              >
                <Pause size={12} />
                <span>{locale === 'ar' ? 'تعليق (F4)' : 'Suspend (F4)'}</span>
              </button>
              
              <button
                type="button"
                onClick={handleCancelSale}
                className="py-1.5 bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 text-red-400 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1"
              >
                <Trash2 size={12} />
                <span>{locale === 'ar' ? 'إلغاء (F2)' : 'Cancel (F2)'}</span>
              </button>
            </div>
          </div>

          {heldSales.length > 0 && (
            <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-3">
              <h4 className="text-xs font-bold text-amber-400 border-b border-[var(--border-base)] pb-2 uppercase tracking-wider">
                {locale === 'ar' ? 'العمليات المعلقة حالياً' : 'Suspended Transactions'}
              </h4>
              <div className="space-y-2">
                {heldSales.map(h => (
                  <div key={h.id} className="flex justify-between items-center bg-[var(--bg-base)] p-2 rounded border border-[var(--border-base)] text-xs">
                    <div>
                      <span className="font-bold text-[var(--text-bright)] block text-start">{h.id}</span>
                      <span className="text-[10px] text-[var(--text-muted)] text-start block">{h.time} | {h.cart.length} {locale === 'ar' ? 'أصناف' : 'items'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => resumeHeldSale(h.id)}
                      className="px-2 py-1 bg-[var(--color-primary)]/10 hover:bg-[var(--color-primary)]/20 text-[var(--color-primary)] rounded font-semibold cursor-pointer flex items-center gap-1"
                    >
                      <Play size={10} />
                      <span>{locale === 'ar' ? 'استرجاع' : 'Resume'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {showPrintModal && lastInvoice && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-sm w-full overflow-hidden shadow-2xl animate-scaleIn">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="text-sm font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? 'طباعة إيصال الفاتورة' : 'Print Invoice Receipt'}
              </h3>
              <button 
                onClick={() => { setShowPrintModal(false); setLastInvoice(null); barcodeRef.current?.focus(); }} 
                className="text-[var(--text-muted)] text-xl cursor-pointer"
              >
                &times;
              </button>
            </div>
            
            <div className="p-4 flex flex-col items-center">
              <div className="w-full bg-white text-black p-4 font-mono text-[10px] space-y-2 border border-gray-300 rounded shadow-inner" style={{ direction: 'rtl' }}>
                <div className="text-center font-bold border-b border-dashed border-gray-400 pb-2">
                  <h4 className="text-xs uppercase">{settings['Store Name'] || 'نظام البركة ERP'}</h4>
                  <p className="text-[8px] font-sans text-center">هاتف: {settings['Company Phone'] || '059-1234567'}</p>
                </div>
                
                <div className="border-b border-dashed border-gray-400 pb-2 space-y-1 text-right">
                  <p>رقم الفاتورة: {lastInvoice.invoiceNo}</p>
                  <p>التاريخ: {lastInvoice.invoiceDate}</p>
                  <p>العميل: {lastInvoice.customerName}</p>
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
                    {lastInvoice.items?.map((item: any, idx: number) => {
                      const prod = products.find(p => p.id === item.productId);
                      return (
                        <tr key={idx}>
                          <td className="text-right py-0.5">{prod ? (locale === 'ar' ? prod.name_ar : prod.name_en) : 'صنف مجهول'}</td>
                          <td className="text-center py-0.5">{item.quantity}</td>
                          <td className="text-left py-0.5">{(item.quantity * item.unitPrice).toFixed(2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="space-y-1 text-right font-bold">
                  <div className="flex justify-between">
                    <span className="font-sans">المجموع الفرعي:</span>
                    <span>{lastInvoice.subtotal.toFixed(2)} ₪</span>
                  </div>
                  {lastInvoice.discount > 0 && (
                    <div className="flex justify-between">
                      <span className="font-sans">الخصم:</span>
                      <span>-{lastInvoice.discount.toFixed(2)} ₪</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="font-sans">الضريبة:</span>
                    <span>{lastInvoice.tax > 0 ? `${lastInvoice.tax.toFixed(2)} ₪` : 'معفى (0.00 ₪)'}</span>
                  </div>
                  <div className="flex justify-between text-xs font-black border-t border-dashed border-gray-400 pt-1">
                    <span className="font-sans">الإجمالي:</span>
                    <span>{lastInvoice.grandTotal.toFixed(2)} ₪</span>
                  </div>
                  <div className="flex justify-between font-normal text-gray-700">
                    <span className="font-sans">المدفوع:</span>
                    <span>{lastInvoice.paidAmount.toFixed(2)} ₪</span>
                  </div>
                  {lastInvoice.changeAmount > 0 && (
                    <div className="flex justify-between font-normal text-gray-700">
                      <span className="font-sans">
                        {lastInvoice.keepChange === 1 ? 'رصيد فكة مضاف للحساب:' : 'الفكة المرتجعة:'}
                      </span>
                      <span>{lastInvoice.changeAmount.toFixed(2)} ₪</span>
                    </div>
                  )}
                </div>

                <div className="text-center pt-3 border-t border-dashed border-gray-400 text-[8px] font-sans text-gray-500">
                  <p className="text-center">شكراً لزيارتكم</p>
                  <p className="text-center">نظام البركة المحاسبي الذكي</p>
                </div>
              </div>

              <div className="mt-4 flex gap-3 w-full">
                <button
                  onClick={() => window.print()}
                  className="flex-1 py-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] rounded-lg font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer size={16} />
                  <span>{locale === 'ar' ? 'طباعة الآن' : 'Print Receipt'}</span>
                </button>
                <button
                  onClick={() => { setShowPrintModal(false); setLastInvoice(null); barcodeRef.current?.focus(); }}
                  className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-sm text-[var(--text-muted)] hover:text-[var(--text-bright)] cursor-pointer"
                >
                  {locale === 'ar' ? 'إغلاق' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
