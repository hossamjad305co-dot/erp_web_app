'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from './rtl-provider';
import { useToast } from './toast-provider';
import { useLoading } from './loading-provider';
import { DirectorySkeleton } from './skeletons';
import { 
  Package, Building2, Trash2, Plus, Edit2, CheckCircle, 
  AlertCircle, Search, ArrowLeftRight, AlertTriangle, ShieldAlert,
  Calendar, DollarSign, RefreshCw, FileText, Check, X
} from 'lucide-react';
import BarcodeScanner from './barcode-scanner';
import WarehousesManager from './warehouses-manager';
import WasteManager from './waste-manager';

interface Product {
  id: number;
  code: string;
  barcode: string;
  name_ar: string;
  name_en: string;
  category: string;
  brand: string;
  base_unit: string;
  purchase_unit: string;
  sales_unit: string;
  conversion_factor: number;
  purchase_price: number;
  retail_price: number;
  wholesale_price: number;
  current_stock: number;
  min_stock_level: number;
  track_batch: number;
  track_expiry: number;
  preferred_supplier: string;
  notes: string;
}

export default function InventoryWorkspace({ initialTab = 'products' }: { initialTab?: 'products' | 'warehouses' | 'waste' }) {
  const { locale, t } = useTranslation();
  const { showToast } = useToast();
  const { registerLoadingTask } = useLoading();

  const [activeSubTab, setActiveSubTab] = useState<'products' | 'warehouses' | 'waste'>(initialTab);

  // Products List State
  const [productsList, setProductsList] = useState<Product[]>([]);
  const [productTotal, setProductTotal] = useState(0);
  const [productPage, setProductPage] = useState(1);
  const productPageSize = 10;
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingProducts, setLoadingProducts] = useState(false);

  // Selected Product Details for Right Pane
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [selectedProductDetails, setSelectedProductDetails] = useState<any>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Quick Action Forms State
  const [transferQty, setTransferQty] = useState('');
  const [fromWarehouseId, setFromWarehouseId] = useState('');
  const [toWarehouseId, setToWarehouseId] = useState('');
  const [transferNotes, setTransferNotes] = useState('');
  const [postingTransfer, setPostingTransfer] = useState(false);

  const [wasteQty, setWasteQty] = useState('');
  const [wasteWarehouseId, setWasteWarehouseId] = useState('');
  const [wasteReason, setWasteReason] = useState('Damaged');
  const [wasteNotes, setWasteNotes] = useState('');
  const [postingWaste, setPostingWaste] = useState(false);

  // Product Add/Edit Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);

  // Product Form Field States
  const [prodCode, setProdCode] = useState('');
  const [prodBarcode, setProdBarcode] = useState('');
  const [prodNameAr, setProdNameAr] = useState('');
  const [prodNameEn, setProdNameEn] = useState('');
  const [prodBaseUnit, setProdBaseUnit] = useState('حبة / Pcs');
  const [prodCost, setProdCost] = useState('0');
  const [prodRetail, setProdRetail] = useState('0');
  const [prodWholesale, setProdWholesale] = useState('0');
  const [prodOpeningStock, setProdOpeningStock] = useState('0');
  const [prodPurchaseUnit, setProdPurchaseUnit] = useState('كرتونة / Carton');
  const [prodSalesUnit, setProdSalesUnit] = useState('حبة / Pcs');
  const [prodConversionFactor, setProdConversionFactor] = useState('24');
  const [prodPurchaseCartonPrice, setProdPurchaseCartonPrice] = useState('0');
  const [prodSaleCartonPrice, setProdSaleCartonPrice] = useState('0');
  const [prodDefaultPurchaseUnit, setProdDefaultPurchaseUnit] = useState('piece');
  const [prodDefaultSaleUnit, setProdDefaultSaleUnit] = useState('piece');

  // Warehouses list for dropdowns
  const [warehouses, setWarehouses] = useState<any[]>([]);

  useEffect(() => {
    fetchProducts();
    fetchWarehouses();
  }, [productPage, searchQuery]);

  useEffect(() => {
    if (selectedProductId) {
      fetchProductDetails(selectedProductId);
    } else {
      setSelectedProductDetails(null);
    }
  }, [selectedProductId]);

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

  const fetchProducts = async () => {
    const resolve = registerLoadingTask('products-directory');
    setLoadingProducts(true);
    try {
      const offset = (productPage - 1) * productPageSize;
      const res = await fetch(`/api/products?limit=${productPageSize}&offset=${offset}&search=${encodeURIComponent(searchQuery)}`);
      if (res.ok) {
        const data = await res.json();
        setProductsList(data.products || []);
        setProductTotal(data.totalCount || 0);
      }
    } catch (err) {
      console.error(err);
      showToast('Error loading products list', 'error');
    } finally {
      setLoadingProducts(false);
      resolve();
    }
  };

  const fetchProductDetails = async (id: number) => {
    setLoadingDetails(true);
    try {
      const res = await fetch(`/api/products/movements?productId=${id}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedProductDetails(data);
      }
    } catch (err) {
      console.error(err);
      showToast('Error loading product details', 'error');
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleBarcodeScan = (barcode: string) => {
    setSearchQuery(barcode);
    setProductPage(1);
    showToast(locale === 'ar' ? `تم مسح الباركود: ${barcode}` : `Scanned Barcode: ${barcode}`, 'success');
  };

  const handleOpenAddModal = () => {
    setProdCode('P' + Math.floor(Math.random() * 9000 + 1000));
    setProdBarcode('');
    setProdNameAr('');
    setProdNameEn('');
    setProdBaseUnit('حبة / Pcs');
    setProdCost('0');
    setProdRetail('0');
    setProdWholesale('0');
    setProdOpeningStock('0');
    setProdPurchaseUnit('كرتونة / Carton');
    setProdSalesUnit('حبة / Pcs');
    setProdConversionFactor('24');
    setProdPurchaseCartonPrice('0');
    setProdSaleCartonPrice('0');
    setProdDefaultPurchaseUnit('piece');
    setProdDefaultSaleUnit('piece');
    setShowAddModal(true);
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormSubmitting(true);
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: prodCode,
          barcode: prodBarcode,
          nameAr: prodNameAr,
          nameEn: prodNameEn,
          baseUnit: prodBaseUnit,
          purchaseUnit: prodPurchaseUnit,
          salesUnit: prodSalesUnit,
          conversionFactor: Number(prodConversionFactor) || 1,
          purchasePrice: Number(prodCost) || 0,
          retailPrice: Number(prodRetail) || 0,
          wholesalePrice: Number(prodWholesale) || 0,
          openingStock: Number(prodOpeningStock) || 0,
          minStockLevel: 5,
          trackBatch: 0,
          trackExpiry: 0,
          purchaseCartonPrice: Number(prodPurchaseCartonPrice) || 0,
          saleCartonPrice: Number(prodSaleCartonPrice) || 0,
          defaultPurchaseUnit: prodDefaultPurchaseUnit,
          defaultSaleUnit: prodDefaultSaleUnit
        })
      });

      const data = await res.json();
      if (res.ok) {
        showToast(locale === 'ar' ? 'تم حفظ المنتج بنجاح' : 'Product saved successfully', 'success');
        setShowAddModal(false);
        fetchProducts();
      } else {
        showToast(data.message || 'Error saving product', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Connection error', 'error');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleStartEdit = (p: Product) => {
    setEditingProduct(p);
    setProdCode(p.code);
    setProdBarcode(p.barcode || '');
    setProdNameAr(p.name_ar);
    setProdNameEn(p.name_en);
    setProdBaseUnit(p.base_unit);
    setProdCost(String(p.purchase_price));
    setProdRetail(String(p.retail_price));
    setProdWholesale(String(p.wholesale_price));
    setProdOpeningStock('0'); // Read-only after opening
    setProdPurchaseUnit(p.purchase_unit);
    setProdSalesUnit(p.sales_unit);
    setProdConversionFactor(String(p.conversion_factor));
    setShowEditModal(true);
  };

  const handleEditProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setFormSubmitting(true);
    try {
      const res = await fetch(`/api/products`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingProduct.id,
          code: prodCode,
          barcode: prodBarcode,
          nameAr: prodNameAr,
          nameEn: prodNameEn,
          baseUnit: prodBaseUnit,
          purchaseUnit: prodPurchaseUnit,
          salesUnit: prodSalesUnit,
          conversionFactor: Number(prodConversionFactor) || 1,
          purchasePrice: Number(prodCost) || 0,
          retailPrice: Number(prodRetail) || 0,
          wholesalePrice: Number(prodWholesale) || 0
        })
      });

      const data = await res.json();
      if (res.ok) {
        showToast(locale === 'ar' ? 'تم تعديل المنتج بنجاح' : 'Product updated successfully', 'success');
        setShowEditModal(false);
        setEditingProduct(null);
        fetchProducts();
        if (selectedProductId === editingProduct.id) {
          fetchProductDetails(editingProduct.id);
        }
      } else {
        showToast(data.message || 'Error updating product', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Connection error', 'error');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDeleteProduct = async (id: number) => {
    if (!window.confirm(locale === 'ar' ? 'هل أنت متأكد من حذف هذا الصنف؟' : 'Are you sure you want to delete this product?')) return;
    try {
      const res = await fetch(`/api/products?id=${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        showToast(locale === 'ar' ? 'تم نقل الصنف إلى سلة المحذوفات' : 'Product moved to recycle bin', 'success');
        if (selectedProductId === id) setSelectedProductId(null);
        fetchProducts();
      } else {
        showToast(data.message || 'Failed to delete product', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Connection error', 'error');
    }
  };

  const handlePostTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId || !fromWarehouseId || !toWarehouseId || !transferQty) {
      showToast('Please fill in all transfer fields', 'error');
      return;
    }
    setPostingTransfer(true);
    try {
      const res = await fetch('/api/products/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: selectedProductId,
          fromWarehouseId: Number(fromWarehouseId),
          toWarehouseId: Number(toWarehouseId),
          quantity: Number(transferQty),
          notes: transferNotes
        })
      });

      const data = await res.json();
      if (res.ok) {
        showToast(locale === 'ar' ? 'تم ترحيل مناقلة المخزون بنجاح' : 'Stock transfer posted successfully', 'success');
        setTransferQty('');
        setTransferNotes('');
        // Refresh directory & detail pane
        fetchProducts();
        fetchProductDetails(selectedProductId);
      } else {
        showToast(data.message || 'Transfer failed', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Transfer failed', 'error');
    } finally {
      setPostingTransfer(false);
    }
  };

  const handlePostWaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId || !wasteWarehouseId || !wasteQty || !wasteReason) {
      showToast('Please fill in all waste details', 'error');
      return;
    }
    setPostingWaste(true);
    try {
      const res = await fetch('/api/waste', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: selectedProductId,
          warehouseId: Number(wasteWarehouseId),
          quantity: Number(wasteQty),
          unit: selectedProductDetails?.product?.base_unit || 'Pcs',
          reason: wasteReason,
          notes: wasteNotes,
          transactionDate: new Date().toISOString().split('T')[0]
        })
      });

      const data = await res.json();
      if (res.ok) {
        showToast(locale === 'ar' ? 'تم تسجيل التالف بنجاح وتم توليد قيد اليومية تلقائياً' : 'Waste transaction logged and balanced JV created', 'success');
        setWasteQty('');
        setWasteNotes('');
        // Refresh directory & detail pane
        fetchProducts();
        fetchProductDetails(selectedProductId);
      } else {
        showToast(data.message || 'Failed to log waste', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Waste logging failed', 'error');
    } finally {
      setPostingWaste(false);
    }
  };

  return (
    <div className="space-y-6 text-start">
      {/* Unified Tab Bar Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-[var(--border-base)] pb-4 gap-4 bg-[var(--bg-surface)] p-6 rounded-xl border border-[var(--border-base)] shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-bright)]">
            {locale === 'ar' ? 'مركز العمليات المستودعية والمخزون' : 'Inventory Control & Logistics Center'}
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {locale === 'ar' 
              ? 'مراقبة مستويات البضاعة، مناقلة الكميات بين المستودعات وتسجيل التالف والمفقودات في نافذة واحدة' 
              : 'Monitor stock levels, execute branch transfers, and log item waste transactionally in one workspace'}
          </p>
        </div>

        {/* Navigation Tabs */}
        <div className="flex rounded-lg border border-[var(--border-base)] p-0.5 bg-[var(--bg-base)] self-start md:self-center">
          <button
            onClick={() => setActiveSubTab('products')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs rounded-md transition-all cursor-pointer font-semibold ${
              activeSubTab === 'products' 
                ? 'bg-[var(--color-primary)] text-[var(--bg-base)]' 
                : 'text-[var(--text-muted)] hover:text-[var(--text-bright)]'
            }`}
          >
            <Package size={14} />
            <span>{locale === 'ar' ? 'الأصناف والمخزون' : 'Products & Stock'}</span>
          </button>
          <button
            onClick={() => setActiveSubTab('warehouses')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs rounded-md transition-all cursor-pointer font-semibold ${
              activeSubTab === 'warehouses' 
                ? 'bg-[var(--color-primary)] text-[var(--bg-base)]' 
                : 'text-[var(--text-muted)] hover:text-[var(--text-bright)]'
            }`}
          >
            <Building2 size={14} />
            <span>{locale === 'ar' ? 'الفروع والمستودعات' : 'Warehouses'}</span>
          </button>
          <button
            onClick={() => setActiveSubTab('waste')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs rounded-md transition-all cursor-pointer font-semibold ${
              activeSubTab === 'waste' 
                ? 'bg-[var(--color-primary)] text-[var(--bg-base)]' 
                : 'text-[var(--text-muted)] hover:text-[var(--text-bright)]'
            }`}
          >
            <AlertTriangle size={14} />
            <span>{locale === 'ar' ? 'سجل التوالف والضرر' : 'Waste Logs'}</span>
          </button>
        </div>
      </div>

      {/* Conditional Sub-Module Rendering */}
      {activeSubTab === 'warehouses' && (
        <div className="animate-fadeIn">
          <WarehousesManager />
        </div>
      )}

      {activeSubTab === 'waste' && (
        <div className="animate-fadeIn">
          <WasteManager />
        </div>
      )}

      {activeSubTab === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start animate-fadeIn">
          
          {/* Left Column: Products Stock Directory (2/3 width) */}
          <div className="lg:col-span-2 space-y-6">
            <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-md space-y-6">
              
              <div className="flex items-center justify-between border-b border-[var(--border-base)] pb-4">
                <span className="text-xs font-bold text-[var(--color-primary)] uppercase tracking-wider">
                  {locale === 'ar' ? 'دليل إدارة المخزون' : 'Active Stock Records'}
                </span>
                <button
                  onClick={handleOpenAddModal}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-xs font-semibold transition-all cursor-pointer"
                >
                  <Plus size={14} />
                  <span>{locale === 'ar' ? 'إضافة صنف جديد' : 'New Product'}</span>
                </button>
              </div>

              {/* Barcode & Search Controls */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
                    <Search size={16} />
                  </div>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setProductPage(1); }}
                    placeholder={locale === 'ar' ? 'البحث بالرمز، الاسم أو الباركود...' : 'Search by code, name, barcode...'}
                    className="w-full pl-9 pr-4 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)] font-sans"
                  />
                </div>
                <div className="no-print">
                  <BarcodeScanner onScan={handleBarcodeScan} />
                </div>
              </div>

              {/* Table */}
              <div className="border border-[var(--border-base)] rounded-lg overflow-x-auto bg-[var(--bg-base)]">
                {loadingProducts ? (
                  <div className="p-12 text-center text-xs text-[var(--text-muted)] flex items-center justify-center gap-2">
                    <RefreshCw className="animate-spin" size={14} />
                    <span>{locale === 'ar' ? 'جاري تحميل البضاعة...' : 'Loading items...'}</span>
                  </div>
                ) : productsList.length === 0 ? (
                  <div className="p-12 text-center text-xs text-[var(--text-muted)]">
                    {locale === 'ar' ? 'لا يوجد منتجات تطابق البحث' : 'No products found'}
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                      <tr className="text-xs">
                        <th className="py-2 px-3 text-start">{locale === 'ar' ? 'رمز المنتج' : 'Code'}</th>
                        <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم الصنف' : 'Item Name'}</th>
                        <th className="py-2 px-3 text-start w-24">{locale === 'ar' ? 'سعر التكلفة' : 'Cost Price'}</th>
                        <th className="py-2 px-3 text-start w-24">{locale === 'ar' ? 'سعر البيع' : 'Retail Price'}</th>
                        <th className="py-2 px-3 text-start w-20">{locale === 'ar' ? 'المخزون' : 'Stock'}</th>
                        <th className="py-2 px-3 text-center w-28">&nbsp;</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-base)] bg-[var(--bg-surface)]">
                      {productsList.map(p => (
                        <tr 
                          key={p.id} 
                          onClick={() => setSelectedProductId(p.id)}
                          className={`hover:bg-[var(--bg-hover)]/30 transition-all font-mono text-xs cursor-pointer ${
                            selectedProductId === p.id ? 'bg-[var(--bg-hover)]/50 border-l-2 border-teal-500' : ''
                          }`}
                        >
                          <td className="p-2.5 text-start font-bold text-teal-400">{p.code}</td>
                          <td className="p-2.5 text-start text-[var(--text-bright)] font-sans font-semibold">
                            {locale === 'ar' ? p.name_ar : p.name_en}
                          </td>
                          <td className="p-2.5 text-start">{Number(p.purchase_price).toFixed(2)} ₪</td>
                          <td className="p-2.5 text-start">{Number(p.retail_price).toFixed(2)} ₪</td>
                          <td className="p-2.5 text-start">
                            <span className={`font-bold ${p.current_stock <= p.min_stock_level ? 'text-red-400 font-black animate-pulse' : 'text-teal-400'}`}>
                              {p.current_stock}
                            </span>
                          </td>
                          <td className="p-2.5 text-center flex items-center justify-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => handleStartEdit(p)}
                              className="p-1 rounded hover:bg-[var(--bg-hover)] text-teal-400 cursor-pointer"
                              title={locale === 'ar' ? 'تعديل الصنف' : 'Edit Product'}
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              onClick={() => handleDeleteProduct(p.id)}
                              className="p-1 rounded hover:bg-[var(--bg-hover)] text-rose-400 cursor-pointer"
                              title={locale === 'ar' ? 'حذف الصنف' : 'Delete Product'}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between pt-4 border-t border-[var(--border-base)] text-xs text-[var(--text-muted)] font-sans">
                <div>
                  {locale === 'ar' ? (
                    <span>عرض {productsList.length} من {productTotal} أصناف</span>
                  ) : (
                    <span>Showing {productsList.length} of {productTotal} items</span>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={productPage === 1 || loadingProducts}
                    onClick={() => setProductPage(p => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer font-semibold text-[var(--text-base)]"
                  >
                    {locale === 'ar' ? 'السابق' : 'Previous'}
                  </button>
                  <span className="flex items-center px-2 font-mono">
                    {productPage} / {Math.ceil(productTotal / productPageSize) || 1}
                  </span>
                  <button
                    type="button"
                    disabled={productPage >= Math.ceil(productTotal / productPageSize) || loadingProducts}
                    onClick={() => setProductPage(p => p + 1)}
                    className="px-2.5 py-1 rounded border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer font-semibold text-[var(--text-base)]"
                  >
                    {locale === 'ar' ? 'التالي' : 'Next'}
                  </button>
                </div>
              </div>

            </div>
          </div>

          {/* Right Column: Selected Product Intelligence & Quick Actions (1/3 width) */}
          <div className="space-y-6">
            {!selectedProductId ? (
              <div className="p-8 rounded-xl border border-dashed border-[var(--border-base)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)] space-y-2 py-20">
                <Package size={36} className="mx-auto text-[var(--text-muted)] opacity-50" />
                <p className="font-semibold text-sm text-[var(--text-bright)]">
                  {locale === 'ar' ? 'مركز معلومات الصنف' : 'Product Intelligence Hub'}
                </p>
                <p>{locale === 'ar' ? 'اختر صنفاً من الدليل الجانبي لعرض مستويات مخزونه وتفاصيله وخط الحركات ومناقلة البضائع مباشرة' : 'Select an active item to inspect stock layout, transfer levels, and log damages'}</p>
              </div>
            ) : loadingDetails ? (
              <div className="p-8 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)] py-20 space-y-3">
                <RefreshCw size={24} className="animate-spin mx-auto text-teal-400" />
                <p>{locale === 'ar' ? 'تحميل معلومات الصنف الحية...' : 'Loading live stock details...'}</p>
              </div>
            ) : selectedProductDetails ? (
              <div className="space-y-6">
                
                {/* Details & Stock breakdown */}
                <div className="p-5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] text-start space-y-4 shadow-md">
                  <h3 className="text-xs font-bold text-[var(--color-primary)] uppercase tracking-wider border-b border-[var(--border-base)] pb-2 flex items-center justify-between">
                    <span>{locale === 'ar' ? 'تفاصيل المخزون والمستودعات' : 'Warehouse Stock Levels'}</span>
                    <span className="text-[10px] font-mono bg-[var(--bg-base)] px-1.5 py-0.5 rounded border border-[var(--border-base)] text-[var(--text-bright)]">
                      {selectedProductDetails.product?.code}
                    </span>
                  </h3>

                  <div className="text-xs space-y-2 font-sans">
                    <p className="font-semibold text-sm text-[var(--text-bright)]">
                      {locale === 'ar' ? selectedProductDetails.product?.name_ar : selectedProductDetails.product?.name_en}
                    </p>
                    <div className="flex justify-between items-center text-[11px] text-[var(--text-muted)] border-b border-[var(--border-base)] pb-1.5">
                      <span>{locale === 'ar' ? 'إجمالي المخزون المتاح:' : 'Total Stock On-Hand:'}</span>
                      <span className="font-bold font-mono text-teal-400 text-sm">{selectedProductDetails.product?.current_stock} {selectedProductDetails.product?.base_unit}</span>
                    </div>

                    {/* Stock level per warehouse breakdown */}
                    <div className="space-y-2">
                      <p className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                        {locale === 'ar' ? 'توزيع المخزون بالمستودعات:' : 'Warehouse Distribution:'}
                      </p>
                      {selectedProductDetails.warehouseStock?.length === 0 ? (
                        <p className="text-[10px] text-[var(--text-muted)] italic">{locale === 'ar' ? 'لا يوجد مخزون مسجل في أي مستودع' : 'No warehouse stock found'}</p>
                      ) : (
                        <div className="space-y-1">
                          {selectedProductDetails.warehouseStock?.map((ws: any) => (
                            <div key={ws.warehouse_id} className="flex justify-between items-center bg-[var(--bg-base)] px-2.5 py-1.5 rounded border border-[var(--border-base)] font-mono text-[11px]">
                              <span className="font-sans text-[var(--text-bright)]">
                                {locale === 'ar' ? ws.warehouse_name_ar : ws.warehouse_name_en}
                              </span>
                              <span className={`font-bold ${ws.quantity_on_hand <= 0 ? 'text-[var(--text-muted)]' : 'text-teal-400'}`}>
                                {Number(ws.quantity_on_hand).toFixed(0)} {selectedProductDetails.product?.base_unit}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Stock Transfer Form Card */}
                <div className="p-5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] text-start space-y-4 shadow-md">
                  <h3 className="text-xs font-bold text-[var(--color-primary)] uppercase tracking-wider border-b border-[var(--border-base)] pb-2 flex items-center justify-between">
                    <span>{locale === 'ar' ? 'تحويل كميات بين المستودعات' : 'Branch Stock Transfer'}</span>
                    <ArrowLeftRight size={14} className="text-teal-400" />
                  </h3>

                  <form onSubmit={handlePostTransfer} className="space-y-3 text-xs">
                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                        {locale === 'ar' ? 'من مستودع (المصدر)' : 'From Warehouse'}
                      </label>
                      <select 
                        required 
                        value={fromWarehouseId}
                        onChange={(e) => setFromWarehouseId(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
                      >
                        <option value="">{locale === 'ar' ? '-- اختر المصدر --' : '-- Choose Source --'}</option>
                        {selectedProductDetails.warehouseStock?.map((ws: any) => (
                          <option key={ws.warehouse_id} value={ws.warehouse_id} disabled={ws.quantity_on_hand <= 0}>
                            {locale === 'ar' ? ws.warehouse_name_ar : ws.warehouse_name_en} ({Number(ws.quantity_on_hand).toFixed(0)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                        {locale === 'ar' ? 'إلى مستودع (الوجهة)' : 'To Warehouse'}
                      </label>
                      <select 
                        required 
                        value={toWarehouseId}
                        onChange={(e) => setToWarehouseId(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
                      >
                        <option value="">{locale === 'ar' ? '-- اختر الوجهة --' : '-- Choose Destination --'}</option>
                        {warehouses.map((w: any) => (
                          <option key={w.id} value={w.id} disabled={Number(w.id) === Number(fromWarehouseId)}>
                            {locale === 'ar' ? w.warehouse_name_ar : w.warehouse_name_en}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                          {locale === 'ar' ? 'الكمية المحولة' : 'Qty to Transfer'}
                        </label>
                        <input 
                          type="number" 
                          required 
                          min="0.1" 
                          step="0.01"
                          value={transferQty}
                          onChange={(e) => setTransferQty(e.target.value)}
                          placeholder="0"
                          className="w-full px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none font-mono text-right"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                          {locale === 'ar' ? 'الوحدة' : 'Unit'}
                        </label>
                        <input 
                          type="text" 
                          readOnly 
                          value={selectedProductDetails.product?.base_unit || ''}
                          className="w-full px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-muted)] focus:outline-none text-center bg-opacity-40"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                        {locale === 'ar' ? 'ملاحظات التحويل' : 'Transfer Notes'}
                      </label>
                      <input 
                        type="text"
                        value={transferNotes}
                        onChange={(e) => setTransferNotes(e.target.value)}
                        placeholder={locale === 'ar' ? 'مثال: مناقلة بضاعة للفرع الثاني...' : 'e.g. branch re-stock'}
                        className="w-full px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={postingTransfer || !fromWarehouseId || !toWarehouseId || !transferQty}
                      className="w-full py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-xs font-semibold disabled:opacity-50 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {postingTransfer ? (
                        <>
                          <RefreshCw className="animate-spin" size={12} />
                          <span>{locale === 'ar' ? 'جاري التحويل...' : 'Posting Transfer...'}</span>
                        </>
                      ) : (
                        <span>{locale === 'ar' ? 'ترحيل مناقلة المخزون' : 'Post Transfer Order'}</span>
                      )}
                    </button>
                  </form>
                </div>

                {/* Log Waste Form Card */}
                <div className="p-5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] text-start space-y-4 shadow-md">
                  <h3 className="text-xs font-bold text-[var(--color-primary)] uppercase tracking-wider border-b border-[var(--border-base)] pb-2 flex items-center justify-between">
                    <span>{locale === 'ar' ? 'إهلاك بضاعة تالفة ومفقودات' : 'Log Stock Damage & Loss'}</span>
                    <Trash2 size={14} className="text-rose-400" />
                  </h3>

                  <form onSubmit={handlePostWaste} className="space-y-3 text-xs">
                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                        {locale === 'ar' ? 'من مستودع' : 'Warehouse Location'}
                      </label>
                      <select 
                        required 
                        value={wasteWarehouseId}
                        onChange={(e) => setWasteWarehouseId(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
                      >
                        <option value="">{locale === 'ar' ? '-- اختر المستودع --' : '-- Choose Warehouse --'}</option>
                        {selectedProductDetails.warehouseStock?.map((ws: any) => (
                          <option key={ws.warehouse_id} value={ws.warehouse_id} disabled={ws.quantity_on_hand <= 0}>
                            {locale === 'ar' ? ws.warehouse_name_ar : ws.warehouse_name_en} ({Number(ws.quantity_on_hand).toFixed(0)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                          {locale === 'ar' ? 'الكمية التالفة' : 'Qty Wasted'}
                        </label>
                        <input 
                          type="number" 
                          required 
                          min="0.1" 
                          step="0.01"
                          value={wasteQty}
                          onChange={(e) => setWasteQty(e.target.value)}
                          placeholder="0"
                          className="w-full px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none font-mono text-right"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                          {locale === 'ar' ? 'السبب' : 'Reason'}
                        </label>
                        <select 
                          required 
                          value={wasteReason}
                          onChange={(e) => setWasteReason(e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none cursor-pointer"
                        >
                          <option value="Damaged">{locale === 'ar' ? 'بضاعة تالفة' : 'Damaged'}</option>
                          <option value="Expired">{locale === 'ar' ? 'منتهي الصلاحية' : 'Expired'}</option>
                          <option value="Lost">{locale === 'ar' ? 'فقد وعجز جرد' : 'Lost'}</option>
                          <option value="Broken">{locale === 'ar' ? 'مكسور' : 'Broken'}</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                        {locale === 'ar' ? 'ملاحظات وتفاصيل التلف' : 'Damage Details'}
                      </label>
                      <input 
                        type="text"
                        value={wasteNotes}
                        onChange={(e) => setWasteNotes(e.target.value)}
                        placeholder={locale === 'ar' ? 'تفاصيل إهلاك الصنف...' : 'e.g. broken during handling'}
                        className="w-full px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={postingWaste || !wasteWarehouseId || !wasteQty}
                      className="w-full py-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 text-xs font-semibold disabled:opacity-50 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {postingWaste ? (
                        <>
                          <RefreshCw className="animate-spin" size={12} />
                          <span>{locale === 'ar' ? 'جاري الإهلاك...' : 'Logging Loss...'}</span>
                        </>
                      ) : (
                        <span>{locale === 'ar' ? 'تسجيل وإهلاك الكمية التالفة' : 'Post Damage Ledger'}</span>
                      )}
                    </button>
                  </form>
                </div>

                {/* Traceability movements timeline */}
                <div className="p-5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] text-start space-y-4 shadow-md">
                  <h3 className="text-xs font-bold text-[var(--color-primary)] uppercase tracking-wider border-b border-[var(--border-base)] pb-2">
                    {locale === 'ar' ? 'خط حركة البضاعة والحسابات' : 'Inventory Movements History'}
                  </h3>

                  <div className="max-h-[300px] overflow-y-auto space-y-3 font-sans text-xs">
                    {selectedProductDetails.movements?.length === 0 ? (
                      <p className="text-[10px] text-[var(--text-muted)] italic">{locale === 'ar' ? 'لا يوجد حركات مسجلة لهذا الصنف' : 'No movements history'}</p>
                    ) : (
                      selectedProductDetails.movements?.map((m: any) => (
                        <div key={m.id} className="p-2.5 rounded-lg bg-[var(--bg-base)] border border-[var(--border-base)] space-y-1 font-mono text-[10px]">
                          <div className="flex justify-between items-center text-[11px] font-sans font-semibold">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] ${
                              m.movement_type === 'Purchase' || m.movement_type === 'Adjustment In' || m.movement_type === 'Opening Stock'
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                            }`}>
                              {m.movement_type}
                            </span>
                            <span className="text-[var(--text-bright)]">
                              {m.quantity} {selectedProductDetails.product?.base_unit}
                            </span>
                          </div>
                          
                          <div className="flex justify-between text-[var(--text-muted)] text-[9px] font-sans">
                            <span>{m.ref_no}</span>
                            <span>{new Date(m.movement_date).toLocaleDateString(undefined, { numberingSystem: 'latn' })}</span>
                          </div>
                          
                          {m.warehouse_code && (
                            <div className="text-[var(--text-muted)] text-[9px] font-sans">
                              🏢 {locale === 'ar' ? m.warehouse_name_ar : m.warehouse_name_en} ({m.warehouse_code})
                            </div>
                          )}

                          {m.notes && (
                            <div className="text-[var(--text-muted)] text-[9px] italic border-t border-[var(--border-base)] pt-1 mt-1 font-sans">
                              {m.notes}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>
            ) : null}
          </div>

        </div>
      )}

      {/* Add Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-scaleIn">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)] text-start">
              <h3 className="text-sm font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? 'إضافة منتج / صنف جديد للمخازن' : 'Create New Inventory Item'}
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-[var(--text-muted)] text-xl hover:text-[var(--text-bright)] cursor-pointer">&times;</button>
            </div>
            
            <form onSubmit={handleCreateProduct} className="p-6 space-y-4 text-start text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'رمز الصنف' : 'Product Code'} <span className="text-rose-500">*</span></label>
                  <input type="text" autoFocus required value={prodCode} onChange={(e) => setProdCode(e.target.value)} placeholder="e.g. P1004" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الباركود' : 'Barcode'}</label>
                  <input type="text" value={prodBarcode} onChange={(e) => setProdBarcode(e.target.value)} placeholder="622..." className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الاسم (عربي)' : 'Name (Arabic)'} <span className="text-rose-500">*</span></label>
                  <input type="text" required value={prodNameAr} onChange={(e) => setProdNameAr(e.target.value)} placeholder="حلاوة طحينية" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الاسم (إنجليزي)' : 'Name (English)'} <span className="text-rose-500">*</span></label>
                  <input type="text" required value={prodNameEn} onChange={(e) => setProdNameEn(e.target.value)} placeholder="Halawa Carton" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الوحدة الأساسية (الحبة)' : 'Base Unit (Piece)'}</label>
                  <input type="text" required value={prodBaseUnit} onChange={(e) => setProdBaseUnit(e.target.value)} placeholder="حبة" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'وحدة الشراء (الكرتونة)' : 'Purchase Unit (Carton)'}</label>
                  <input type="text" required value={prodPurchaseUnit} onChange={(e) => setProdPurchaseUnit(e.target.value)} placeholder="كرتونة" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'عدد القطع بالكرتونة' : 'Conversion Ratio'}</label>
                  <input type="number" required value={prodConversionFactor} onChange={(e) => setProdConversionFactor(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none font-mono" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'تكلفة الحبة' : 'Unit Cost'}</label>
                  <input type="number" step="0.01" required value={prodCost} onChange={(e) => setProdCost(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none font-mono" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سعر البيع المفرد' : 'Retail Sale Price'}</label>
                  <input type="number" step="0.01" required value={prodRetail} onChange={(e) => setProdRetail(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none font-mono" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'رصيد مخزون أول المدة' : 'Opening Stock'}</label>
                  <input type="number" required value={prodOpeningStock} onChange={(e) => setProdOpeningStock(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none font-mono" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سعر بيع الجملة' : 'Wholesale Price'}</label>
                  <input type="number" step="0.01" required value={prodWholesale} onChange={(e) => setProdWholesale(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none font-mono" />
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--border-base)] flex justify-end gap-3 font-sans">
                <button type="button" disabled={formSubmitting} onClick={() => setShowAddModal(false)} className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-xs text-[var(--text-muted)] disabled:opacity-50 transition-all cursor-pointer">{t('cancel')}</button>
                <button type="submit" disabled={formSubmitting} className="px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-xs font-semibold disabled:opacity-50 transition-all cursor-pointer flex items-center gap-1.5">
                  {formSubmitting ? <RefreshCw className="animate-spin" size={12} /> : null}
                  <span>{t('save')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Product Modal */}
      {showEditModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-scaleIn">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)] text-start">
              <h3 className="text-sm font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? 'تعديل الصنف والأسعار' : 'Edit Product details'}
              </h3>
              <button onClick={() => setShowEditModal(false)} className="text-[var(--text-muted)] text-xl hover:text-[var(--text-bright)] cursor-pointer">&times;</button>
            </div>
            
            <form onSubmit={handleEditProductSubmit} className="p-6 space-y-4 text-start text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'رمز الصنف' : 'Product Code'} <span className="text-rose-500">*</span></label>
                  <input type="text" required value={prodCode} onChange={(e) => setProdCode(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الباركود' : 'Barcode'}</label>
                  <input type="text" value={prodBarcode} onChange={(e) => setProdBarcode(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الاسم (عربي)' : 'Name (Arabic)'} <span className="text-rose-500">*</span></label>
                  <input type="text" required value={prodNameAr} onChange={(e) => setProdNameAr(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الاسم (إنجليزي)' : 'Name (English)'} <span className="text-rose-500">*</span></label>
                  <input type="text" required value={prodNameEn} onChange={(e) => setProdNameEn(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'عدد القطع بالكرتونة' : 'Piece Ratio'}</label>
                  <input type="number" required value={prodConversionFactor} onChange={(e) => setProdConversionFactor(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none font-mono" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سعر التكلفة' : 'Unit Cost'}</label>
                  <input type="number" step="0.01" required value={prodCost} onChange={(e) => setProdCost(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none font-mono" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سعر البيع الافتراضي' : 'Retail Price'}</label>
                  <input type="number" step="0.01" required value={prodRetail} onChange={(e) => setProdRetail(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none font-mono" />
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--border-base)] flex justify-end gap-3 font-sans">
                <button type="button" disabled={formSubmitting} onClick={() => setShowEditModal(false)} className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-xs text-[var(--text-muted)] disabled:opacity-50 transition-all cursor-pointer">{t('cancel')}</button>
                <button type="submit" disabled={formSubmitting} className="px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-xs font-semibold disabled:opacity-50 transition-all cursor-pointer flex items-center gap-1.5">
                  {formSubmitting ? <RefreshCw className="animate-spin" size={12} /> : null}
                  <span>{t('save')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
