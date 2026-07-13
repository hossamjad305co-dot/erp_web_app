'use client';

import React, { useState, useEffect, useRef } from 'react';
import { ERPFormatter } from '@/services/formatter';
import { useTranslation } from './rtl-provider';
import { useToast } from './toast-provider';
import { useLoading } from './loading-provider';
import { InvoiceSkeleton } from './skeletons';
import { Plus, Trash, Upload, CheckCircle, AlertCircle, FileText, Eye, X, Printer, ShieldAlert } from 'lucide-react';
import BarcodeScanner from './barcode-scanner';

interface Partner {
  id: number;
  code: string;
  name: string;
  phone?: string;
  address?: string;
  tax_number?: string;
  credit_limit?: number;
  payment_terms?: string;
  current_balance?: number;
}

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

interface InvoiceItem {
  productId: number;
  quantity: number;
  unitPrice: number;
  unitUsed: string;
  code: string;
  name: string;
  warehouseId?: number;
}

interface Account {
  account_code: string;
  name_ar: string;
  name_en: string;
  account_type: string;
}

interface InvoiceFormProps {
  editInvoiceNo?: string;
  editInvoiceType?: 'Sales' | 'Purchase';
  initialType?: 'Sales' | 'Purchase';
  onCancelEdit?: () => void;
}

export default function InvoiceForm({ editInvoiceNo, editInvoiceType, initialType, onCancelEdit }: InvoiceFormProps) {
  const { locale, t } = useTranslation();
  const { showToast } = useToast();
  const { registerLoadingTask } = useLoading();

  const getPaymentTypeLabel = (type: string) => {
    if (locale === 'ar') {
      switch (type) {
        case 'Cash': return 'نقداً';
        case 'Credit': return 'آجل';
        case 'Bank': return 'بنك';
        case 'Mixed': return 'مختلط';
        default: return type;
      }
    }
    return type;
  };
  
  const [invoiceType, setInvoiceType] = useState<'Sales' | 'Purchase'>(initialType || 'Sales');
  const [partners, setPartners] = useState<Partner[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  
  // Form fields
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [partnerId, setPartnerId] = useState('');
  const [paymentType, setPaymentType] = useState<'Cash' | 'Credit' | 'Bank' | 'Mixed'>('Cash');
  const [currency, setCurrency] = useState('ILS');
  const [exchangeRate, setExchangeRate] = useState(1.0);
  const [taxRate, setTaxRate] = useState(0.16); // Default 16% Palestinian Tax
  const [discount, setDiscount] = useState('0');
  const [paidAmount, setPaidAmount] = useState('0');
  const [paymentAccount, setPaymentAccount] = useState('1001'); // Default Cashbox
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentNotes, setPaymentNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<InvoiceItem[]>([
    { productId: 0, quantity: 1, unitPrice: 0, unitUsed: '', code: '', name: '' }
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
  const [productQuery, setProductQuery] = useState('');
  const [selectedSearchIdx, setSelectedSearchIdx] = useState(0);
  const [density, setDensity] = useState<'comfortable' | 'compact' | 'ultra-compact'>('comfortable');
  const [submitted, setSubmitted] = useState(false);
  
  // Attachments State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);

  const [loading, setLoading] = useState(false);
  const [invoiceLoaded, setInvoiceLoaded] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Warning dialog options
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [warningMessage, setWarningMessage] = useState('');

  // Branding and Preview States
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [user, setUser] = useState<any>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [usdExchangeRate, setUsdExchangeRate] = useState(3.7);

  // Edit Mode Flag
  const isEditMode = !!editInvoiceNo;

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowWarningModal(false);
        setShowPreviewModal(false);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  useEffect(() => {
    if (editInvoiceType) {
      setInvoiceType(editInvoiceType);
    }
  }, [editInvoiceType]);

  useEffect(() => {
    if (initialType) {
      setInvoiceType(initialType);
    }
  }, [initialType]);

  useEffect(() => {
    fetchDirectoryData();
    fetchSettingsAndUser();
  }, [invoiceType]);

  useEffect(() => {
    setExchangeRate(currency === 'USD' ? usdExchangeRate : 1.0);
  }, [currency, usdExchangeRate]);

  // Load invoice details if in edit mode
  useEffect(() => {
    if (isEditMode && editInvoiceNo) {
      loadInvoiceForEdit();
    } else {
      const typeParam = invoiceType === 'Sales' ? 'SAL' : 'PUR';
      fetch(`/api/settings/next-number?type=${typeParam}`)
        .then(async res => {
          const data = await res.json();
          if (!res.ok || !data.invoiceNo) {
            throw new Error(data.message || 'Failed to generate invoice number');
          }
          setInvoiceNo(data.invoiceNo);
        })
        .catch((err) => {
          setInvoiceNo('');
          const msg = err.message || (locale === 'ar' ? 'فشل توليد رقم الفاتورة' : 'Failed to generate invoice number');
          setError(msg);
          showToast(msg, 'error');
        });
    }
  }, [editInvoiceNo, isEditMode, invoiceType]);

  // Adjust paid amount based on payment type selected
  useEffect(() => {
    const total = grandTotal;
    if (paymentType === 'Cash' || paymentType === 'Bank') {
      setPaidAmount(total.toFixed(2));
      setPaymentAccount(paymentType === 'Cash' ? '1001' : '1002');
    } else if (paymentType === 'Credit') {
      setPaidAmount('0');
    }
  }, [paymentType, items, discount, taxRate]);

  const loadInvoiceForEdit = async () => {
    setLoading(true);
    setError('');
    setInvoiceLoaded(false);
    try {
      const endpoint = editInvoiceType === 'Sales'
        ? `/api/invoices/sales?invoiceNo=${editInvoiceNo}`
        : `/api/invoices/purchase?invoiceNo=${editInvoiceNo}`;
      
      const res = await fetch(endpoint);
      if (!res.ok) {
        throw new Error(locale === 'ar' ? 'فشل تحميل الفاتورة للتعديل.' : 'Failed to load invoice for editing.');
      }
      const data = await res.json();
      const inv = data.invoice;
      
      setInvoiceNo(inv.invoice_no);
      setInvoiceDate(inv.invoice_date.split(' ')[0]);
      setPartnerId(String(editInvoiceType === 'Sales' ? inv.customer_id : inv.supplier_id));
      setPaymentType(inv.payment_type || 'Cash');
      setCurrency(inv.currency);
      setExchangeRate(inv.exchange_rate);
      setTaxRate(inv.tax_rate !== undefined ? inv.tax_rate : 0.16);
      setDiscount(String(inv.discount || 0));
      setPaidAmount(String(inv.paid_amount || 0));
      setPaymentAccount(inv.payment_account || '1001');
      setPaymentDate(inv.payment_date ? inv.payment_date.split(' ')[0] : inv.invoice_date.split(' ')[0]);
      setPaymentNotes(inv.payment_notes || '');
      setNotes(inv.notes || '');
      
      // Map items
      const mappedItems = data.items.map((item: any) => ({
        productId: item.product_id,
        quantity: item.quantity,
        unitPrice: item.unit_price,
        unitUsed: item.unit_used,
        code: item.code,
        name: locale === 'ar' ? item.name_ar : item.name_en,
        warehouseId: item.warehouse_id
      }));
      setItems(mappedItems);
      setInvoiceLoaded(true);
    } catch (err: any) {
      setError(err.message || 'Error loading invoice');
    } finally {
      setLoading(false);
    }
  };

  const [permissions, setPermissions] = useState<any[]>([]);

  const fetchSettingsAndUser = async () => {
    try {
      const [settingsRes, userRes, rolesRes] = await Promise.all([
        fetch('/api/settings'),
        fetch('/api/auth/me'),
        fetch('/api/roles')
      ]);
      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        const retrievedSettings = settingsData.settings || {};
        setSettings(retrievedSettings);
        if (retrievedSettings['Tax Rate'] && !isEditMode) {
          const parsedRate = Number(retrievedSettings['Tax Rate']);
          if (!isNaN(parsedRate)) {
            setTaxRate(parsedRate);
          }
        }
        if (settingsData.usdExchangeRate) {
          setUsdExchangeRate(settingsData.usdExchangeRate);
        }
      }
      if (userRes.ok) {
        const userData = await userRes.json();
        setUser(userData.user);
      }
      if (rolesRes.ok) {
        const rolesData = await rolesRes.json();
        setPermissions(rolesData.permissions || []);
      }
    } catch (err) {
      console.error('Error fetching settings/user in invoice-form:', err);
    }
  };

  const checkPermission = (moduleName: string, action: 'view' | 'add' | 'edit' | 'delete' | 'print' | 'export') => {
    if (user?.role === 'Administrator') return true;
    const userPerm = permissions.find(p => p.role === user?.role && p.module_name === moduleName);
    if (!userPerm) return false;
    const col = `can_${action}`;
    return userPerm[col] === 'Yes';
  };

  const logPrintAction = async (actionType: 'Print' | 'Export PDF') => {
    try {
      await fetch('/api/print-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentType: invoiceType === 'Sales' ? 'Sales Invoice' : 'Purchase Invoice',
          documentNumber: invoiceNo || 'Draft',
          actionType,
        }),
      });
    } catch (err) {
      console.error('Failed to log print action:', err);
    }
  };

  const fetchDirectoryData = async () => {
    const resolve = registerLoadingTask('invoice-directory');
    try {
      // Fetch Products
      const prodRes = await fetch('/api/products');
      const prodData = await prodRes.json();
      if (prodRes.ok) setProducts(prodData.products || []);

      // Fetch Customers or Suppliers based on invoice type
      const partnerRes = await fetch(invoiceType === 'Sales' ? '/api/partners/customers' : '/api/partners/suppliers');
      const partnerData = await partnerRes.json();
      if (partnerRes.ok) {
        setPartners(invoiceType === 'Sales' ? partnerData.customers : partnerData.suppliers);
      }

      // Fetch Accounts for Cash/Bank dropdown
      const accRes = await fetch('/api/accounts');
      if (accRes.ok) {
        const accData = await accRes.json();
        // filter asset cashbox/bank accounts
        const cashBankAccs = (accData.accounts || []).filter((a: any) =>
          a.account_type === 'Asset' && (a.account_code.startsWith('100') || a.account_code === '1001' || a.account_code === '1002')
        );
        setAccounts(cashBankAccs);
      }
    } catch (err) {
      console.error(err);
    } finally {
      resolve();
    }
  };

  const handleBarcodeScan = (barcode: string) => {
    setError('');
    setSuccess('');
    const prod = products.find(p => p.barcode === barcode);
    if (!prod) {
      setError(locale === 'ar' ? `المنتج بالباركود ${barcode} غير مسجل.` : `Product with barcode ${barcode} not found.`);
      return;
    }

    const existingIndex = items.findIndex(item => item.productId === prod.id);
    if (existingIndex !== -1) {
      const updated = [...items];
      updated[existingIndex].quantity += 1;
      setItems(updated);
      setSuccess(locale === 'ar' ? `تم زيادة كمية الصنف ${prod.name_ar || prod.name_en}` : `Increased quantity of ${prod.name_en || prod.name_ar}`);
    } else {
      const newItem: InvoiceItem = {
        productId: prod.id,
        quantity: 1,
        unitPrice: Number((invoiceType === 'Sales' ? prod.retail_price : prod.purchase_price / exchangeRate).toFixed(2)),
        unitUsed: invoiceType === 'Sales' ? prod.sales_unit : prod.purchase_unit,
        code: prod.code,
        name: locale === 'ar' ? prod.name_ar : prod.name_en
      };
      
      if (items.length === 1 && items[0].productId === 0) {
        setItems([newItem]);
      } else {
        setItems([...items, newItem]);
      }
      setSuccess(locale === 'ar' ? `تم إضافة الصنف ${prod.name_ar || prod.name_en}` : `Added ${prod.name_en || prod.name_ar}`);
    }
  };

  const handleProductSelect = (index: number, productId: number) => {
    const prod = products.find(p => p.id === productId);
    if (!prod) return;

    const updated = [...items];
    updated[index].productId = productId;
    updated[index].code = prod.code;
    updated[index].name = locale === 'ar' ? prod.name_ar : prod.name_en;
    updated[index].unitUsed = invoiceType === 'Sales' ? prod.sales_unit : prod.purchase_unit;
    if (!updated[index].warehouseId) {
      updated[index].warehouseId = defaultWarehouseId;
    }
    
    const defaultPrice = invoiceType === 'Sales' ? prod.retail_price : prod.purchase_price;
    updated[index].unitPrice = Number((defaultPrice / exchangeRate).toFixed(2));
    
    setItems(updated);
  };

  const handleUnitChange = (index: number, newUnit: string) => {
    const updated = [...items];
    const item = updated[index];
    const prod = products.find(p => p.id === item.productId);
    if (!prod) return;

    const isSales = invoiceType === 'Sales';
    const basePrice = isSales ? prod.retail_price : prod.purchase_price;
    const factor = prod.conversion_factor || 1.0;

    let newPrice = basePrice;
    if (newUnit !== prod.base_unit) {
      newPrice = basePrice * factor;
    }

    updated[index].unitUsed = newUnit;
    updated[index].unitPrice = Number((newPrice / exchangeRate).toFixed(2));
    setItems(updated);
  };

  const handleItemChange = (index: number, field: keyof InvoiceItem, val: any) => {
    const updated = [...items];
    updated[index][field] = val as never;
    setItems(updated);
  };

  const addItemRow = () => {
    setItems([...items, { productId: 0, quantity: 1, unitPrice: 0, unitUsed: '', code: '', name: '', warehouseId: defaultWarehouseId }]);
  };

  const handleKeyDownOnCell = (e: React.KeyboardEvent, idx: number, field: string) => {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      addItemRow();
      setTimeout(() => {
        const nextSelect = document.querySelector(`#item-row-${items.length} .item-product-select`) as HTMLSelectElement;
        nextSelect?.focus();
      }, 100);
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (field === 'product') {
        const el = document.querySelector(`#item-row-${idx} .item-warehouse-select`) as HTMLSelectElement;
        el?.focus();
      } else if (field === 'warehouse') {
        const el = document.querySelector(`#item-row-${idx} .item-qty-input`) as HTMLInputElement;
        el?.focus();
      } else if (field === 'quantity') {
        const el = (document.querySelector(`#item-row-${idx} .item-unit-select`) || document.querySelector(`#item-row-${idx} .item-price-input`)) as HTMLElement;
        el?.focus();
      } else if (field === 'unit') {
        const el = document.querySelector(`#item-row-${idx} .item-price-input`) as HTMLInputElement;
        el?.focus();
      } else if (field === 'price') {
        if (idx === items.length - 1) {
          addItemRow();
          setTimeout(() => {
            const el = document.querySelector(`#item-row-${idx + 1} .item-product-select`) as HTMLSelectElement;
            el?.focus();
          }, 100);
        } else {
          const el = document.querySelector(`#item-row-${idx + 1} .item-product-select`) as HTMLSelectElement;
          el?.focus();
        }
      }
    } else if (e.key === 'Tab' && !e.shiftKey) {
      if (field === 'price' && idx === items.length - 1) {
        e.preventDefault();
        addItemRow();
        setTimeout(() => {
          const el = document.querySelector(`#item-row-${idx + 1} .item-product-select`) as HTMLSelectElement;
          el?.focus();
        }, 100);
      }
    }
  };

  const removeItemRow = (index: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setAttachmentFile(e.target.files[0]);
    }
  };

  const filteredPartners = partners.filter(p => 
    p.name.toLowerCase().includes(partnerSearch.toLowerCase()) || 
    p.code.toLowerCase().includes(partnerSearch.toLowerCase())
  );

  const filteredSearchProducts = productQuery.trim() === '' ? [] : products.filter(p => 
    p.name_ar.toLowerCase().includes(productQuery.toLowerCase()) || 
    p.name_en.toLowerCase().includes(productQuery.toLowerCase()) || 
    p.code.toLowerCase().includes(productQuery.toLowerCase()) || 
    (p.barcode && p.barcode.includes(productQuery))
  ).slice(0, 10);

  const addSearchedProduct = (prod: Product) => {
    const newItem: InvoiceItem = {
      productId: prod.id,
      quantity: 1,
      unitPrice: Number((invoiceType === 'Sales' ? prod.retail_price : prod.purchase_price / exchangeRate).toFixed(2)),
      unitUsed: invoiceType === 'Sales' ? prod.sales_unit : prod.purchase_unit,
      code: prod.code,
      name: locale === 'ar' ? prod.name_ar : prod.name_en
    };
    
    if (items.length === 1 && items[0].productId === 0) {
      setItems([newItem]);
    } else {
      setItems([...items, newItem]);
    }
    setProductQuery('');
  };

  // Computations
  const subtotal = items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);
  const discountVal = Number(discount) || 0;
  const taxAmount = (subtotal - discountVal) * taxRate;
  const grandTotal = subtotal - discountVal + taxAmount;
  const remaining = grandTotal - (Number(paidAmount) || 0);

  const handlePostInvoice = async (e: React.FormEvent, forceOption?: number) => {
    if (e) e.preventDefault();
    if (loading) return;
    setError('');
    setSuccess('');
    setSubmitted(true);

    const validItems = items.filter(i => i.productId !== 0);
    if (validItems.length === 0) {
      showToast(locale === 'ar' ? 'يرجى إضافة بند واحد على الأقل للفاتورة.' : 'Please add at least one product item.', 'warning');
      return;
    }
    if (!partnerId) {
      showToast(locale === 'ar' ? 'يرجى اختيار الحساب المقابل للفاتورة.' : 'Please select customer/supplier.', 'warning');
      return;
    }

    setLoading(true);

    try {
      const endpoint = isEditMode 
        ? '/api/invoices/edit' 
        : (invoiceType === 'Sales' ? '/api/invoices/sales' : '/api/invoices/purchase');
      
      const invoicePayload: any = {
        invoiceNo,
        invoiceDate,
        [invoiceType === 'Sales' ? 'customerId' : 'supplierId']: Number(partnerId),
        paymentType,
        currency,
        exchangeRate,
        subtotal,
        discount: discountVal,
        tax: taxAmount,
        taxRate,
        grandTotal,
        paidAmount: Number(paidAmount),
        paymentAccount,
        paymentDate,
        paymentNotes,
        notes: notes || `${invoiceType === 'Sales' ? 'Sales' : 'Purchase'} Invoice`,
        items: validItems.map(i => ({
          productId: i.productId,
          quantity: Number(i.quantity),
          unitPrice: Number(i.unitPrice),
          unitUsed: i.unitUsed,
          warehouseId: i.warehouseId
        }))
      };

      if (isEditMode) {
        invoicePayload.type = invoiceType;
        if (forceOption !== undefined) {
          invoicePayload.option = forceOption;
        }
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(invoicePayload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Posting failed');
      }

      // Check if API returned edit warning prompt
      if (data.warning) {
        setWarningMessage(data.message);
        setShowWarningModal(true);
        setLoading(false);
        return;
      }

      // Upload attachment if any
      if (attachmentFile) {
        setUploadingFile(true);
        const formData = new FormData();
        formData.append('file', attachmentFile);
        formData.append('entityType', 'Invoice');
        formData.append('entityId', invoiceNo);

        await fetch('/api/uploads', {
          method: 'POST',
          body: formData
        });
      }

      const successMsg = locale === 'ar' 
        ? (isEditMode ? 'تم تحديث الفاتورة والحركات المحاسبية بنجاح!' : 'تم ترحيل الفاتورة وحركة المستودع والمحاسبة بنجاح!')
        : (isEditMode ? 'Invoice and JVs updated successfully!' : 'Invoice, stock, and ledger posted successfully!');
      
      showToast(successMsg, 'success');
      setSuccess(successMsg);
      
      if (isEditMode && onCancelEdit) {
        setTimeout(() => {
          onCancelEdit();
        }, 1500);
      } else {
        // Reset Form
        const typeParam = invoiceType === 'Sales' ? 'SAL' : 'PUR';
        const seqRes = await fetch(`/api/settings/next-number?type=${typeParam}`);
        const seqData = await seqRes.json();
        setInvoiceNo(seqRes.ok && seqData.invoiceNo ? seqData.invoiceNo : '');
        setPartnerId('');
        setDiscount('0');
        setPaidAmount('0');
        setAttachmentFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        setItems([{ productId: 0, quantity: 1, unitPrice: 0, unitUsed: '', code: '', name: '' }]);
      }
    } catch (err: any) {
      showToast(err.message || 'Error occurred', 'error');
      setError(err.message || 'Error occurred');
    } finally {
      setLoading(false);
      setUploadingFile(false);
    }
  };

  const handleWarningResponse = (opt: number) => {
    setShowWarningModal(false);
    handlePostInvoice(null as any, opt);
  };

  const renderInvoiceDocument = (isPrintView = false) => {
    const companyLogoUrl = settings['Company Logo'] || '';
    const companyStampUrl = settings['Company Stamp'] || '';
    const watermarkUrl = settings['Invoice Watermark'] || '';
    
    const showLogo = settings['Print Show Logo'] === 'Yes' && companyLogoUrl;
    const showStamp = settings['Print Show Stamp'] === 'Yes' && companyStampUrl;
    const showWatermark = settings['Print Show Watermark'] === 'Yes' && watermarkUrl;
    const watermarkOpacity = Number(settings['Print Watermark Opacity']) || 0.15;
    
    const headerLayout = settings['Print Header Layout'] || 'Standard';
    const showSig = settings['Print Show Signature Area'] !== 'No';
    const showStampArea = settings['Print Show Stamp Area'] !== 'No';
    const showPageNum = settings['Print Show Page Numbers'] !== 'No';
    const showPrintDate = settings['Print Show Date'] !== 'No';
    const showPrintedByUser = settings['Print Show Printed By'] !== 'No';
    
    const selectedPartner = partners.find(p => p.id === Number(partnerId));
    
    return (
      <div className={`relative bg-white text-black p-8 border border-gray-200 rounded-lg max-w-4xl mx-auto font-sans text-start leading-relaxed ${isPrintView ? 'w-full print:border-none print:shadow-none print:p-0' : 'w-full'}`} style={{ direction: locale === 'ar' ? 'rtl' : 'ltr' }}>
        {showWatermark && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0" style={{ opacity: watermarkOpacity }}>
            <img src={watermarkUrl} alt="Watermark" className="w-[300px] h-[300px] object-contain" />
          </div>
        )}
        
        <div className="relative z-10 flex flex-col justify-between space-y-6">
          {/* Header */}
          <div className="border-b-2 border-gray-800 pb-4">
            {headerLayout === 'Standard' && (
              <div className="flex justify-between items-start gap-4">
                <div className="text-start space-y-1">
                  {settings['Company Name Arabic'] && <h2 className="text-lg font-bold text-gray-900">{settings['Company Name Arabic']}</h2>}
                  {settings['Company Address Arabic'] && <p className="text-xs text-gray-600">{settings['Company Address Arabic']}</p>}
                  {settings['Company Phone'] && <p className="text-xs text-gray-600">تلفون: {settings['Company Phone']}</p>}
                  {settings['Company Tax Number'] && <p className="text-xs text-gray-600">الرقم الضريبي: {settings['Company Tax Number']}</p>}
                </div>
                {showLogo && (
                  <div className="flex-shrink-0 flex items-center justify-center h-20 w-24">
                    <img src={companyLogoUrl} alt="Company Logo" className="max-h-full max-w-full object-contain" />
                  </div>
                )}
                <div className="text-end space-y-1">
                  {settings['Company Name English'] && <h2 className="text-lg font-bold text-gray-900">{settings['Company Name English']}</h2>}
                  {settings['Company Address English'] && <p className="text-xs text-gray-600">{settings['Company Address English']}</p>}
                  {settings['Company Mobile'] && <p className="text-xs text-gray-600">Mobile: {settings['Company Mobile']}</p>}
                  {settings['Company Email'] && <p className="text-xs text-gray-600">Email: {settings['Company Email']}</p>}
                </div>
              </div>
            )}
            {headerLayout === 'Simple' && (
              <div className="flex items-center gap-6 justify-center">
                {showLogo && (
                  <div className="h-16 w-20">
                    <img src={companyLogoUrl} alt="Logo" className="max-h-full max-w-full object-contain" />
                  </div>
                )}
                <div className="text-center">
                  <h2 className="text-xl font-bold text-gray-900">{locale === 'ar' ? (settings['Company Name Arabic'] || 'فاتورة') : (settings['Company Name English'] || 'Invoice')}</h2>
                  <p className="text-xs text-gray-600">{locale === 'ar' ? settings['Company Address Arabic'] : settings['Company Address English']}</p>
                </div>
              </div>
            )}
            {headerLayout === 'Compact' && (
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold">{locale === 'ar' ? settings['Company Name Arabic'] : settings['Company Name English']}</span>
                {settings['Company Phone'] && <span>Tel: {settings['Company Phone']}</span>}
                {settings['Company Tax Number'] && <span>Tax: {settings['Company Tax Number']}</span>}
              </div>
            )}
          </div>
          
          {/* Metadata */}
          <div className="grid grid-cols-2 gap-6 bg-gray-50 p-4 rounded border border-gray-200 text-xs">
            <div className="space-y-1">
              <h3 className="text-md font-bold text-gray-900 uppercase">
                {invoiceType === 'Sales' ? (locale === 'ar' ? 'فاتورة ضريبية مبيعات' : 'Sales Tax Invoice') : (locale === 'ar' ? 'فاتورة شراء' : 'Purchase Invoice')}
              </h3>
              <p><span className="font-semibold">{locale === 'ar' ? 'رقم الفاتورة:' : 'Invoice No:'}</span> <span className="font-mono">{invoiceNo}</span></p>
              <p><span className="font-semibold">{locale === 'ar' ? 'التاريخ:' : 'Date:'}</span> {invoiceDate}</p>
              <p><span className="font-semibold">{locale === 'ar' ? 'طريقة الدفع:' : 'Payment Type:'}</span> {getPaymentTypeLabel(paymentType)}</p>
            </div>
            <div className="space-y-1">
              <h4 className="font-bold text-gray-800">{invoiceType === 'Sales' ? (locale === 'ar' ? 'العميل:' : 'Customer:') : (locale === 'ar' ? 'المورد:' : 'Supplier:')}</h4>
              {selectedPartner ? (
                <>
                  <p className="font-semibold">{selectedPartner.name}</p>
                  <p>Code: {selectedPartner.code}</p>
                </>
              ) : (
                <p className="text-gray-500 italic">{locale === 'ar' ? 'لم يتم اختيار حساب' : 'No partner chosen'}</p>
              )}
            </div>
          </div>
          
          {/* Table */}
          <div>
            <table className="w-full text-xs border-collapse border border-gray-300">
              <thead>
                <tr className="bg-gray-100 text-gray-700">
                  <th className="border border-gray-300 py-1.5 px-2 text-center w-8">#</th>
                  <th className="border border-gray-300 py-1.5 px-2 text-start">{locale === 'ar' ? 'رمز الصنف' : 'Item Code'}</th>
                  <th className="border border-gray-300 py-1.5 px-2 text-start">{locale === 'ar' ? 'اسم الصنف' : 'Item Name'}</th>
                  <th className="border border-gray-300 py-1.5 px-2 text-center w-16">{locale === 'ar' ? 'الكمية' : 'Qty'}</th>
                  <th className="border border-gray-300 py-1.5 px-2 text-center w-16">{locale === 'ar' ? 'الوحدة' : 'Unit'}</th>
                  <th className="border border-gray-300 py-1.5 px-2 text-end w-24">{locale === 'ar' ? 'سعر الوحدة' : 'Unit Price'}</th>
                  <th className="border border-gray-300 py-1.5 px-2 text-end w-28">{locale === 'ar' ? 'المجموع' : 'Subtotal'}</th>
                </tr>
              </thead>
              <tbody>
                {items.filter(i => i.productId !== 0).map((item, index) => (
                  <tr key={index} className="text-gray-800 font-mono">
                    <td className="border border-gray-300 py-1 px-2 text-center font-sans">{index + 1}</td>
                    <td className="border border-gray-300 py-1 px-2">{item.code}</td>
                    <td className="border border-gray-300 py-1 px-2 font-sans">{item.name}</td>
                    <td className="border border-gray-300 py-1 px-2 text-center">{item.quantity}</td>
                    <td className="border border-gray-300 py-1 px-2 text-center font-sans">{item.unitUsed}</td>
                    <td className="border border-gray-300 py-1 px-2 text-end">{item.unitPrice.toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</td>
                    <td className="border border-gray-300 py-1 px-2 text-end font-bold">{(item.quantity * item.unitPrice).toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
          {/* Totals */}
          <div className="grid grid-cols-2 gap-6 items-start text-xs pt-4">
            <div className="text-start space-y-2">
              {settings['Company Invoice Notes'] && (
                <div>
                  <h5 className="font-bold text-gray-800">{locale === 'ar' ? 'شروط وملاحظات الفاتورة:' : 'Terms & Conditions:'}</h5>
                  <p className="text-[10px] text-gray-600 whitespace-pre-line font-sans">{settings['Company Invoice Notes']}</p>
                </div>
              )}
            </div>
            <div className="space-y-1.5 font-mono text-end max-w-sm ml-auto w-full text-xs">
              <div className="flex justify-between text-gray-600">
                <span>{locale === 'ar' ? 'المجموع الفرعي:' : 'Subtotal:'}</span>
                <span>{subtotal.toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</span>
              </div>
              {discountVal > 0 && (
                <div className="flex justify-between text-gray-600">
                  <span>{locale === 'ar' ? 'خصم مسموح:' : 'Discount:'}</span>
                  <span>-{discountVal.toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</span>
                </div>
              )}
              <div className="flex justify-between text-gray-600">
                <span>{locale === 'ar' ? `ضريبة القيمة المضافة (${(taxRate*100).toFixed(0)}%):` : `VAT (${(taxRate*100).toFixed(0)}%):`}</span>
                <span>{taxAmount.toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-gray-900 border-t border-gray-300 pt-1">
                <span>{locale === 'ar' ? 'الإجمالي النهائي:' : 'Grand Total:'}</span>
                <span>{grandTotal.toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</span>
              </div>
              {currency !== 'ILS' && (
                <div className="flex justify-between text-[10px] text-gray-700 font-semibold border-t border-gray-200 pt-1">
                  <span>{locale === 'ar' ? 'المعادل بالشيكل:' : 'ILS Equivalent:'}</span>
                  <span>{(grandTotal * exchangeRate).toFixed(2)} ₪</span>
                </div>
              )}
            </div>
          </div>
          
          {/* Signatures & Stamp */}
          {(showSig || showStampArea) && (
            <div className="flex justify-between items-end pt-8 mt-4 border-t border-dashed border-gray-200">
              {showSig && (
                <div className="w-[30%] text-center text-[10px]">
                  <div className="border-t border-dashed border-gray-400 pt-1">
                    {locale === 'ar' ? 'توقيع المستلم / العميل' : 'Customer Signature'}
                  </div>
                </div>
              )}
              {showStampArea && (
                <div className="w-[30%] h-24 border border-dashed border-gray-400 rounded-lg flex items-center justify-center p-2 relative">
                  <span className="text-[9px] text-gray-400 select-none absolute top-1">{locale === 'ar' ? 'خاتم الشركة' : 'Company Stamp'}</span>
                  {showStamp && (
                    <img src={companyStampUrl} alt="Stamp" className="max-h-full max-w-full object-contain z-10" />
                  )}
                </div>
              )}
              {showSig && (
                <div className="w-[30%] text-center text-[10px]">
                  <div className="border-t border-dashed border-gray-400 pt-1">
                    {locale === 'ar' ? 'المحاسبة المسؤول' : 'Authorized Signature'}
                  </div>
                </div>
              )}
            </div>
          )}
          {/* Rebrand Ownership & Development Print Footer */}
          <div className="border-t border-dashed border-gray-300 pt-3 mt-4 text-center text-xs space-y-1 font-sans text-gray-500">
            <p className="font-bold text-gray-700">{locale === 'ar' ? 'نظام البركة المحاسبي' : 'Al-Barakah Accounting System'}</p>
            <p className="text-[10px]">{locale === 'ar' ? 'تم تطوير النظام بواسطة' : 'System developed by'}</p>
            <p className="text-[10px] font-bold text-gray-700">{locale === 'ar' ? 'شركة الرزاق الاستثمارية' : 'Al-Razzaq Investment Company'}</p>
          </div>
          
          {/* Footer Page Meta */}
          <div className="border-t border-gray-300 pt-2 flex justify-between text-[9px] text-gray-500 font-mono">
            {showPrintedByUser && (
              <span className="font-sans">
                {locale === 'ar' ? `المستخرج: ${user ? user.fullname : 'نظام ERP'}` : `Printed by: ${user ? user.fullname : 'ERP System'}`}
              </span>
            )}
            {showPrintDate && (
              <span>
                {locale === 'ar' ? `تاريخ وقت الطباعة: ${new Date().toLocaleString(locale, { numberingSystem: 'latn' })}` : `Printed on: ${new Date().toLocaleString(locale, { numberingSystem: 'latn' })}`}
              </span>
            )}
            {showPageNum && (
              <span className="font-sans">
                {locale === 'ar' ? 'صفحة 1 من 1' : 'Page 1 of 1'}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (loading && isEditMode && !invoiceLoaded) {
    return (
      <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)]">
        <InvoiceSkeleton />
      </div>
    );
  }

  const selectedPartner = partners.find(p => String(p.id) === String(partnerId));

  return (
    <>
      <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start no-print">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-base)] pb-4">
          <div>
            <h2 className="text-xl font-bold text-[var(--text-bright)]">
              {isEditMode 
                ? (invoiceType === 'Sales' ? (locale === 'ar' ? 'تعديل فاتورة مبيعات' : 'Edit Sales Invoice') : (locale === 'ar' ? 'تعديل فاتورة مشتريات' : 'Edit Purchase Invoice'))
                : (invoiceType === 'Sales' ? t('salesInvoices') : t('purchaseInvoices'))
              }
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {locale === 'ar' ? 'إصدار الفواتير وترحيل الحركات المخزنية والقيود تلقائياً' : 'Issue operational billing vouchers with automatic stock and ledger logs'}
            </p>
          </div>

          {/* Toggle Invoice Type (only enabled in new mode) */}
          {!isEditMode && (
            <div className="flex rounded-lg border border-[var(--border-base)] p-0.5 bg-[var(--bg-base)]">
              <button
                type="button"
                onClick={() => setInvoiceType('Sales')}
                className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer font-semibold ${
                  invoiceType === 'Sales' ? 'bg-[var(--color-primary)] text-[var(--bg-base)]' : 'text-[var(--text-muted)] hover:text-[var(--text-bright)]'
                }`}
              >
                {locale === 'ar' ? 'فاتورة مبيعات' : 'Sales Invoice'}
              </button>
              <button
                type="button"
                onClick={() => setInvoiceType('Purchase')}
                className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer font-semibold ${
                  invoiceType === 'Purchase' ? 'bg-[var(--color-primary)] text-[var(--bg-base)]' : 'text-[var(--text-muted)] hover:text-[var(--text-bright)]'
                }`}
              >
                {locale === 'ar' ? 'فاتورة مشتريات' : 'Purchase Invoice'}
              </button>
            </div>
          )}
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

        {/* Main Form fields */}
        <form onSubmit={(e) => handlePostInvoice(e)} className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start w-full">
          <div className="lg:col-span-2 space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-[var(--bg-base)] p-4 rounded-xl border border-[var(--border-base)]">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'رقم الفاتورة' : 'Invoice Number'} <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                readOnly={isEditMode}
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                className={`w-full px-3 py-1.5 border rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono disabled:opacity-70 ${submitted && !invoiceNo ? 'border-red-500 focus:ring-1 focus:ring-red-500 bg-[var(--bg-surface)]' : 'border-[var(--border-base)] bg-[var(--bg-surface)]'}`}
              />
              {submitted && !invoiceNo && (
                <span className="text-red-500 text-[10px] block mt-1">{locale === 'ar' ? 'يرجى إدخال رقم الفاتورة' : 'This field is required'}</span>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'التاريخ' : 'Date'} <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {invoiceType === 'Sales' ? (locale === 'ar' ? 'العميل' : 'Customer') : (locale === 'ar' ? 'المورد' : 'Supplier')} <span className="text-rose-500">*</span>
              </label>
              <div className="space-y-1.5">
                <input 
                  type="text" 
                  placeholder={locale === 'ar' ? '🔍 ابحث باسم أو كود الشريك...' : '🔍 Search partner name or code...'}
                  value={partnerSearch}
                  onChange={(e) => setPartnerSearch(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)] font-sans"
                />
                <select
                  required
                  value={partnerId}
                  onChange={(e) => setPartnerId(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] cursor-pointer"
                >
                  <option value="">{locale === 'ar' ? '-- اختر الحساب --' : '-- Choose Account --'}</option>
                  {filteredPartners.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.code} - {p.name}
                    </option>
                  ))}
                </select>
                {submitted && !partnerId && (
                  <span className="text-red-500 text-[10px] block mt-1">{locale === 'ar' ? 'يرجى اختيار الحساب المقابل للفاتورة' : 'This field is required'}</span>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'طريقة الدفع' : 'Payment Type'}
              </label>
              <select
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value as any)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none cursor-pointer"
              >
                <option value="Cash">{locale === 'ar' ? 'نقداً / Cash' : 'Cash'}</option>
                <option value="Credit">{locale === 'ar' ? 'آجل / Credit' : 'Credit'}</option>
                <option value="Bank">{locale === 'ar' ? 'بنك / Bank' : 'Bank'}</option>
                <option value="Mixed">{locale === 'ar' ? 'مختلط / Mixed' : 'Mixed'}</option>
              </select>
            </div>
          </div>

          {/* Currency selection row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-[var(--bg-base)] p-4 rounded-xl border border-[var(--border-base)]">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'عملة الفاتورة' : 'Invoice Currency'}
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none cursor-pointer font-mono"
              >
                <option value="ILS">ILS / شيكل ₪</option>
                <option value="USD">USD / دولار $</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'سعر الصرف للشيكل' : 'Exchange Rate'}
              </label>
              <input
                type="number"
                step="0.01"
                required
                disabled={currency === 'ILS'}
                value={exchangeRate}
                onChange={(e) => setExchangeRate(Number(ERPFormatter.normalizeDigitsToLatin(e.target.value)) || 1.0)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed font-mono"
              />
            </div>
            
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'الضريبة المضافة' : 'VAT Rate'}
              </label>
              <select
                value={taxRate}
                disabled={!checkPermission('Sales_Tax', 'edit')}
                onChange={(e) => setTaxRate(Number(ERPFormatter.normalizeDigitsToLatin(e.target.value)))}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <option value="0.16">
                  {locale === 'ar' ? 'الضريبة القياسية 16%' : 'Palestine Standard 16%'}
                </option>
                <option value="0.0">
                  {locale === 'ar' ? 'بدون ضريبة 0%' : 'Zero Tax 0%'}
                </option>
                {settings['Tax Rate'] && Number(settings['Tax Rate']) !== 0.16 && Number(settings['Tax Rate']) !== 0.0 && (
                  <option value={Number(settings['Tax Rate'])}>
                    {locale === 'ar' 
                      ? `ضريبة مخصصة (${Number(settings['Tax Rate']) * 100}%)` 
                      : `Custom Tax (${Number(settings['Tax Rate']) * 100}%)`}
                  </option>
                )}
              </select>
            </div>
          </div>

          {/* Quick Product Search Bar */}
          <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] space-y-2 no-print">
            <div className="flex justify-between items-center">
              <label className="block text-xs font-bold text-[var(--color-primary)] uppercase tracking-wider">
                {locale === 'ar' ? 'إضافة سريعة للصنف (F2 للتركيز)' : 'Quick Item Add (F2 to Focus)'}
              </label>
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
            </div>
            <div className="relative">
              <input
                id="quick-product-search"
                type="text"
                placeholder={locale === 'ar' ? 'ابحث بالاسم، الكود، أو الباركود ثم اضغط Enter للإضافة...' : 'Search product name, code, or barcode, then press Enter...'}
                value={productQuery}
                onChange={(e) => {
                  setProductQuery(e.target.value);
                  setSelectedSearchIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSelectedSearchIdx(prev => Math.min(prev + 1, filteredSearchProducts.length - 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSelectedSearchIdx(prev => Math.max(prev - 1, 0));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (filteredSearchProducts[selectedSearchIdx]) {
                      addSearchedProduct(filteredSearchProducts[selectedSearchIdx]);
                    }
                  }
                }}
                className="w-full px-3 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
              />
              {filteredSearchProducts.length > 0 && (
                <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-lg shadow-2xl z-50 divide-y divide-[var(--border-base)]">
                  {filteredSearchProducts.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addSearchedProduct(p)}
                      className={`w-full text-start px-4 py-2 text-xs flex justify-between items-center transition-all cursor-pointer ${
                        idx === selectedSearchIdx ? 'bg-[var(--color-primary-light)] text-[var(--color-primary)] font-bold' : 'text-[var(--text-base)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <div className="text-start">
                        <span className="block font-bold">{p.code} - {locale === 'ar' ? p.name_ar : p.name_en}</span>
                        <span className="text-[10px] text-[var(--text-muted)]">{locale === 'ar' ? 'الكمية: ' : 'Stock: '}{p.current_stock} {p.sales_unit}</span>
                      </div>
                      <span className="font-mono text-[var(--color-primary)] font-semibold">{invoiceType === 'Sales' ? p.retail_price.toFixed(2) : p.purchase_price.toFixed(2)} ILS</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {!isEditMode && (
            <div className="no-print">
              <BarcodeScanner onScan={handleBarcodeScan} />
            </div>
          )}

          {/* Itemised lines table */}
          <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
            <div className="max-h-[350px] overflow-y-auto relative">
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)] sticky top-0 z-10 shadow-sm">
                  <tr>
                    <th className="py-2 px-3 text-start w-1/3">{locale === 'ar' ? 'البند / المنتج' : 'Product Item'}</th>
                    <th className="py-2 px-3 text-start w-32">{locale === 'ar' ? 'المستودع' : 'Warehouse'}</th>
                    <th className="py-2 px-3 text-start w-20">{locale === 'ar' ? 'الكمية' : 'Qty'}</th>
                    <th className="py-2 px-3 text-start w-24">{locale === 'ar' ? 'الوحدة' : 'Unit'}</th>
                    <th className="py-2 px-3 text-start w-28">{locale === 'ar' ? 'سعر الوحدة' : 'Unit Price'}</th>
                    <th className="py-2 px-3 text-start w-32">{locale === 'ar' ? 'المجموع' : 'Subtotal'}</th>
                    <th className="py-2 px-3 text-center w-12">&nbsp;</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-base)] bg-[var(--bg-surface)]">
                  {items.map((item, idx) => {
                    const rowPadding = density === 'comfortable' ? 'p-2' : density === 'compact' ? 'p-1.5' : 'p-1';
                    return (
                      <tr key={idx} id={`item-row-${idx}`} className="hover:bg-[var(--bg-hover)]/30 transition-all">
                        <td className={rowPadding}>
                          <select
                            value={item.productId}
                            required
                            onChange={(e) => handleProductSelect(idx, Number(e.target.value))}
                            onKeyDown={(e) => handleKeyDownOnCell(e, idx, 'product')}
                            className={`w-full px-2 py-1 border rounded text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] cursor-pointer item-product-select ${
                              submitted && item.productId === 0 ? 'border-red-500 bg-[var(--bg-surface)]' : 'border-[var(--border-base)] bg-[var(--bg-base)]'
                            }`}
                          >
                            <option value="">{locale === 'ar' ? '-- اختر الصنف --' : '-- Select Product --'}</option>
                            {products.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.code} - {locale === 'ar' ? p.name_ar : p.name_en}
                              </option>
                            ))}
                          </select>
                          {submitted && item.productId === 0 && (
                            <span className="text-red-500 text-[9px] block mt-0.5">{locale === 'ar' ? 'يرجى اختيار صنف' : 'Required'}</span>
                          )}
                        </td>
                        <td className={rowPadding}>
                          <select
                            value={item.warehouseId || ''}
                            required
                            onChange={(e) => handleItemChange(idx, 'warehouseId', Number(e.target.value))}
                            onKeyDown={(e) => handleKeyDownOnCell(e, idx, 'warehouse')}
                            className="w-full px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-base)] rounded text-sm text-[var(--text-bright)] focus:outline-none cursor-pointer item-warehouse-select"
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
                            step="0.01"
                            min="0.1"
                            required
                            value={item.quantity}
                            onChange={(e) => handleItemChange(idx, 'quantity', ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                            onKeyDown={(e) => handleKeyDownOnCell(e, idx, 'quantity')}
                            className={`w-full px-2 py-1 border rounded text-sm text-[var(--text-bright)] focus:outline-none text-right font-mono item-qty-input ${
                              submitted && (Number(item.quantity) <= 0 || !item.quantity) ? 'border-red-500 bg-[var(--bg-surface)]' : 'border-[var(--border-base)] bg-[var(--bg-base)]'
                            }`}
                          />
                        </td>
                        <td className={rowPadding}>
                          {(() => {
                            const prod = products.find(p => p.id === item.productId);
                            if (prod && prod.conversion_factor && prod.conversion_factor > 1) {
                              const secondaryUnit = invoiceType === 'Sales' ? prod.sales_unit : prod.purchase_unit;
                              return (
                                <select
                                  value={item.unitUsed}
                                  onChange={(e) => handleUnitChange(idx, e.target.value)}
                                  onKeyDown={(e) => handleKeyDownOnCell(e, idx, 'unit')}
                                  className="w-full px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-base)] rounded text-sm text-[var(--text-bright)] focus:outline-none cursor-pointer item-unit-select"
                                >
                                  <option value={prod.base_unit}>{prod.base_unit}</option>
                                  {secondaryUnit !== prod.base_unit && (
                                    <option value={secondaryUnit}>{secondaryUnit}</option>
                                  )}
                                </select>
                              );
                            }
                            return (
                              <input
                                type="text"
                                readOnly
                                value={item.unitUsed}
                                placeholder="UoM"
                                onKeyDown={(e) => handleKeyDownOnCell(e, idx, 'unit')}
                                className="w-full px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-base)] rounded text-sm text-[var(--text-muted)] focus:outline-none text-center bg-opacity-30 item-unit-input"
                              />
                            );
                          })()}
                        </td>
                        <td className={rowPadding}>
                          <input
                            type="number"
                            step="0.01"
                            required
                            value={item.unitPrice || ''}
                            onChange={(e) => handleItemChange(idx, 'unitPrice', ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                            onKeyDown={(e) => handleKeyDownOnCell(e, idx, 'price')}
                            placeholder="0.00"
                            className={`w-full px-2 py-1 border rounded text-sm text-[var(--text-bright)] focus:outline-none text-right font-mono item-price-input ${
                              submitted && (!item.unitPrice || Number(item.unitPrice) < 0) ? 'border-red-500 bg-[var(--bg-surface)]' : 'border-[var(--border-base)] bg-[var(--bg-base)]'
                            }`}
                          />
                        </td>
                        <td className={`${rowPadding} font-mono text-right font-semibold text-[var(--text-bright)] pr-4`}>
                          {(item.quantity * item.unitPrice).toFixed(2)}
                        </td>
                        <td className={`${rowPadding} text-center`}>
                          <button
                            type="button"
                            onClick={() => removeItemRow(idx)}
                            disabled={items.length <= 1}
                            className="text-red-500 hover:text-red-400 p-1 cursor-pointer disabled:opacity-30"
                          >
                            <Trash size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Add item row */}
            <div className="p-3 bg-[var(--bg-surface)]/50 border-t border-[var(--border-base)] text-start no-print">
              <button
                type="button"
                onClick={addItemRow}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-muted)] transition-all cursor-pointer font-semibold"
              >
                <Plus size={14} />
                <span>{locale === 'ar' ? 'إضافة بند آخر' : 'Add Item Row'}</span>
              </button>
            </div>
          </div>

          {/* Attachment Upload area */}
          <div className="bg-[var(--bg-base)] border border-[var(--border-base)] p-4 rounded-xl flex items-center justify-between no-print">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded bg-[var(--color-primary-light)] text-[var(--color-primary)]">
                <FileText size={20} />
              </div>
              <div className="text-start">
                <h4 className="text-xs font-bold text-[var(--text-bright)]">
                  {locale === 'ar' ? 'مستندات ومرفقات الفاتورة' : 'Voucher Receipt Attachments'}
                </h4>
                <p className="text-[10px] text-[var(--text-muted)]">
                  {attachmentFile ? attachmentFile.name : (locale === 'ar' ? 'لم يتم إرفاق ملفات مستندات.' : 'No receipt PDFs or images attached.')}
                </p>
              </div>
            </div>
            <div>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-muted)] transition-all cursor-pointer font-semibold"
              >
                <Upload size={14} />
                <span>{locale === 'ar' ? 'اختيار ملف مرفق' : 'Attach Document'}</span>
              </button>
            </div>
          </div>
        </div> {/* End of Left Column */}

        {/* Right Sticky Column */}
        <div className="lg:sticky lg:top-20 space-y-6 h-fit">
          {/* Partner Intelligence Context Card */}
          {selectedPartner && (
            <div className="p-5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] text-start space-y-4 animate-fadeIn">
              <h3 className="text-xs font-bold text-[var(--color-primary)] uppercase tracking-wider border-b border-[var(--border-base)] pb-2 flex items-center justify-between">
                <span>{locale === 'ar' ? 'معلومات شريك الأعمال' : 'Partner Intelligence'}</span>
                <span className="text-[10px] font-mono bg-[var(--bg-surface)] px-1.5 py-0.5 rounded border border-[var(--border-base)] text-[var(--text-bright)]">
                  {selectedPartner.code}
                </span>
              </h3>
              
              <div className="text-xs space-y-2.5 font-sans">
                <div>
                  <p className="font-semibold text-sm text-[var(--text-bright)]">{selectedPartner.name}</p>
                  {selectedPartner.phone && <p className="text-[11px] text-[var(--text-muted)] mt-0.5">📞 {selectedPartner.phone}</p>}
                  {selectedPartner.address && <p className="text-[11px] text-[var(--text-muted)]">📍 {selectedPartner.address}</p>}
                </div>
                
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-base)]">
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] block">{locale === 'ar' ? 'الرصيد الحالي:' : 'Current Balance:'}</span>
                    <span className={`font-mono font-bold text-xs ${
                      Number(selectedPartner.current_balance || 0) > 0 
                        ? (invoiceType === 'Sales' ? 'text-rose-400' : 'text-emerald-400') 
                        : 'text-[var(--text-bright)]'
                    }`}>
                      {Number(selectedPartner.current_balance || 0).toFixed(2)} ₪
                    </span>
                  </div>
                  {invoiceType === 'Sales' && (
                    <div>
                      <span className="text-[10px] text-[var(--text-muted)] block">{locale === 'ar' ? 'حد الائتمان:' : 'Credit Limit:'}</span>
                      <span className="font-mono font-bold text-xs text-[var(--text-bright)]">
                        {Number(selectedPartner.credit_limit || 0).toFixed(2)} ₪
                      </span>
                    </div>
                  )}
                </div>

                {invoiceType === 'Sales' && selectedPartner.credit_limit && (
                  <div className="pt-2 border-t border-[var(--border-base)]">
                    <div className="flex justify-between items-center text-[11px]">
                      <span>{locale === 'ar' ? 'الائتمان المتبقي:' : 'Remaining Credit:'}</span>
                      <span className={`font-mono font-bold ${
                        (Number(selectedPartner.credit_limit) - Number(selectedPartner.current_balance || 0) - grandTotal) < 0
                          ? 'text-red-400 font-extrabold'
                          : 'text-[var(--text-bright)]'
                      }`}>
                        {(Number(selectedPartner.credit_limit) - Number(selectedPartner.current_balance || 0) - grandTotal).toFixed(2)} ₪
                      </span>
                    </div>
                    {(Number(selectedPartner.credit_limit) - Number(selectedPartner.current_balance || 0) - grandTotal) < 0 && (
                      <div className="mt-1.5 p-2 rounded bg-red-500/10 border border-red-500/20 text-red-400 text-[10px] font-bold flex items-center gap-1.5">
                        <ShieldAlert size={12} className="flex-shrink-0" />
                        <span>{locale === 'ar' ? 'لقد تجاوز العميل حد الائتمان المسموح به!' : 'Customer has exceeded credit limit!'}</span>
                      </div>
                    )}
                  </div>
                )}
                
                {selectedPartner.payment_terms && (
                  <div className="pt-2 border-t border-[var(--border-base)] text-[10px] text-[var(--text-muted)]">
                    <span>{locale === 'ar' ? 'شروط الدفع المتفق عليها:' : 'Agreement Terms:'} </span>
                    <span className="font-bold text-[var(--text-bright)]">{selectedPartner.payment_terms}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Payment Section (Always visible, fields vary by Type) */}
          <div className="p-5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] text-start space-y-4">
            <h3 className="text-xs font-bold text-[var(--color-primary)] uppercase tracking-wider border-b border-[var(--border-base)] pb-2">
              {locale === 'ar' ? 'تفاصيل السداد وحالة الدفع' : 'Payment & Settlement Details'}
            </h3>
            
            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'المبلغ المدفوع' : 'Paid Amount'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  disabled={paymentType === 'Cash' || paymentType === 'Bank'}
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'المبلغ المتبقي' : 'Remaining Amount'}
                </label>
                <input
                  type="text"
                  readOnly
                  value={remaining.toFixed(2)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-muted)] focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'حساب الدفع (صندوق/بنك)' : 'Payment Account'}
                </label>
                <select
                  disabled={paymentType === 'Cash' || paymentType === 'Bank'}
                  value={paymentAccount}
                  onChange={(e) => setPaymentAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'تاريخ الدفع' : 'Payment Date'}
                </label>
                <input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'ملاحظات الدفع' : 'Payment Notes'}
                </label>
                <input
                  type="text"
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  placeholder={locale === 'ar' ? 'مثال: دفعة بموجب شيك رقم...' : 'e.g. Paid via check...'}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-sans"
                />
              </div>
            </div>
          </div>

          {/* Pricing Totals Card */}
          <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-4">
            <h3 className="text-xs font-bold text-[var(--color-primary)] uppercase tracking-wider border-b border-[var(--border-base)] pb-2">
              {locale === 'ar' ? 'ملخص الحساب والترحيل' : 'Pricing Summary & Post'}
            </h3>
            
            <div className="space-y-3 font-mono text-xs">
              <div className="flex justify-between text-[var(--text-muted)]">
                <span>{locale === 'ar' ? 'المجموع الفرعي:' : 'Subtotal:'}</span>
                <span>{subtotal.toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</span>
              </div>

              <div className="flex justify-between text-[var(--text-muted)] items-center">
                <span>{locale === 'ar' ? 'خصم مسموح:' : 'Allow Discount:'}</span>
                <input
                  type="number"
                  step="0.01"
                  value={discount}
                  disabled={!checkPermission('Sales_Discount', 'add')}
                  onChange={(e) => setDiscount(ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                  className="w-24 px-1.5 py-0.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-right text-sm text-[var(--text-bright)] focus:outline-none font-mono disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              <div className="flex justify-between text-[var(--text-muted)]">
                <span>{locale === 'ar' ? `ضريبة القيمة المضافة (${(taxRate*100).toFixed(0)}%):` : `VAT Amount (${(taxRate*100).toFixed(0)}%):`}</span>
                <span>{taxAmount.toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</span>
              </div>

              <div className="flex justify-between text-base font-bold text-[var(--text-bright)] border-t border-[var(--border-base)] pt-2">
                <span>{locale === 'ar' ? 'الإجمالي النهائي:' : 'Grand Total:'}</span>
                <span>{grandTotal.toFixed(2)} {currency === 'ILS' ? '₪' : '$'}</span>
              </div>

              {currency !== 'ILS' && (
                <div className="flex justify-between text-xs text-[var(--color-primary)]">
                  <span>{locale === 'ar' ? 'المجموع المعادل بالشيكل:' : 'ILS Converted Total:'}</span>
                  <span>{(grandTotal * exchangeRate).toFixed(2)} ₪</span>
                </div>
              )}
            </div>

            <div className="space-y-2 text-start font-sans">
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'ملاحظات الفاتورة العامة' : 'General Notes'}
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
              />
            </div>

            {/* Actions button */}
            <div className="pt-4 flex flex-col gap-2 no-print">
              <button
                id="post-invoice-btn"
                type="submit"
                disabled={loading || uploadingFile}
                className="w-full py-2.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] text-sm font-bold transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <span className="spinner"></span>
                    <span>{t('loading')}</span>
                  </>
                ) : (
                  isEditMode ? (locale === 'ar' ? 'تحديث الفاتورة' : 'Update Invoice') : t('save')
                )}
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(true)}
                  className="flex-1 py-2 rounded-lg border border-[var(--border-base)] bg-[var(--color-primary-light)] text-[var(--color-primary)] hover:bg-[var(--color-primary)]/20 text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1"
                >
                  <Eye size={14} />
                  <span>{locale === 'ar' ? 'معاينة' : 'Preview'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logPrintAction('Print');
                    window.print();
                  }}
                  className="flex-1 py-2 rounded-lg border border-[var(--border-base)] text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer flex items-center justify-center gap-1 font-semibold"
                >
                  <FileText size={14} />
                  <span>{locale === 'ar' ? 'طباعة' : 'Print'}</span>
                </button>
              </div>

              {isEditMode && onCancelEdit && (
                <button
                  type="button"
                  onClick={onCancelEdit}
                  className="w-full py-2 rounded-lg border border-[var(--border-base)] text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer font-semibold"
                >
                  {locale === 'ar' ? 'إلغاء التعديل' : 'Cancel Edit'}
                </button>
              )}
            </div>
          </div>
        </div>
              </form>
      </div>

      {/* Hidden Print View Container (only visible when printing) */}
      <div className="hidden print:block w-full">
        {renderInvoiceDocument(true)}
      </div>

      {/* On-Screen Print Preview Modal */}
      {showPreviewModal && (
        <div 
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowPreviewModal(false);
            }
          }}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto no-print"
        >
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-4xl w-full shadow-2xl animate-scaleIn flex flex-col my-8">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="text-md font-bold text-[var(--text-bright)] flex items-center gap-2">
                <Eye size={18} className="text-[var(--color-primary)]" />
                <span>{locale === 'ar' ? 'معاينة ترويسة وهندسة المطبوعات للفاتورة' : 'Invoice Layout Print Preview'}</span>
              </h3>
              <button 
                onClick={() => setShowPreviewModal(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1 max-h-[70vh] bg-[var(--bg-base)]/30">
              {renderInvoiceDocument(false)}
            </div>

            <div className="p-4 border-t border-[var(--border-base)] flex justify-end gap-3 bg-[var(--bg-base)] no-print">
              <button
                onClick={() => setShowPreviewModal(false)}
                className="px-4 py-2 rounded-lg border border-[var(--border-base)] text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer font-semibold"
              >
                {locale === 'ar' ? 'إغلاق المعاينة' : 'Close Preview'}
              </button>
              <button
                onClick={() => {
                  setShowPreviewModal(false);
                  logPrintAction('Print');
                  setTimeout(() => window.print(), 100);
                }}
                className="px-6 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] text-sm font-semibold transition-all cursor-pointer flex items-center gap-1"
              >
                <Printer size={16} />
                <span>{locale === 'ar' ? 'طباعة المستند' : 'Print Document'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Warning Options Dialog for Linked Payment Records */}
      {showWarningModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[60] flex items-center justify-center p-4 no-print">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-md w-full shadow-2xl p-6 space-y-6 text-start">
            <div className="flex items-center gap-3 text-amber-400">
              <ShieldAlert size={36} />
              <h3 className="text-lg font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? 'تعديل السداد والدفوعات المرتبطة' : 'Linked Vouchers Detected'}
              </h3>
            </div>
            
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              {warningMessage}
            </p>

            <div className="flex flex-col gap-2 pt-2">
              <button
                onClick={() => handleWarningResponse(1)}
                className="w-full py-2.5 px-4 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] text-sm font-bold transition-all text-start"
              >
                {locale === 'ar' ? '1. تحديث السند المرتبط تلقائياً (إلغاء القديم وتوليد جديد)' : '1. Update linked voucher (Reverses & replaces)'}
              </button>
              
              <button
                onClick={() => handleWarningResponse(2)}
                className="w-full py-2.5 px-4 rounded-lg bg-[var(--color-primary)]/10 hover:bg-[var(--color-primary)]/20 text-[var(--color-primary)] border border-[var(--border-base)] text-sm font-bold transition-all text-start"
              >
                {locale === 'ar' ? '2. إنشاء سند تسوية إضافي لفرق الدفع' : '2. Create adjustment voucher (Keeps original, adds diff)'}
              </button>
              
              <button
                onClick={() => setShowWarningModal(false)}
                className="w-full py-2 px-4 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-bright)] text-sm font-semibold transition-all"
              >
                {locale === 'ar' ? '3. إلغاء العملية بالكامل' : '3. Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
