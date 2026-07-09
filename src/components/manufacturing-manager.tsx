'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import { 
  Plus, Trash, Edit, CheckCircle, AlertCircle, FileText, 
  Play, History, Layers, ClipboardList, Info, Loader2, Printer
} from 'lucide-react';

interface Product {
  id: number;
  code: string;
  name_ar: string;
  name_en: string;
  base_unit: string;
  current_stock: number;
  purchase_price: number;
}

interface Formula {
  id: number;
  finished_product_id: number;
  production_quantity: number;
  name_ar: string;
  name_en: string;
  notes: string;
  finished_name_ar: string;
  finished_name_en: string;
  finished_code: string;
  base_unit: string;
}

interface Operation {
  id: number;
  bom_formula_id: number;
  finished_product_id: number;
  quantity_produced: number;
  operation_date: string;
  notes: string;
  created_by: string;
  created_at: string;
  formula_name_ar: string;
  formula_name_en: string;
  product_name_ar: string;
  product_name_en: string;
  product_code: string;
  base_unit: string;
}

export default function ManufacturingManager() {
  const { locale, t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'formulas' | 'operations' | 'logs'>('formulas');
  
  // Lists
  const [products, setProducts] = useState<Product[]>([]);
  const [formulas, setFormulas] = useState<Formula[]>([]);
  const [operations, setOperations] = useState<Operation[]>([]);
  
  // Modals / Form states
  const [showFormulaModal, setShowFormulaModal] = useState(false);
  const [editingFormulaId, setEditingFormulaId] = useState<number | null>(null);
  
  // Formula Form
  const [formNameAr, setFormNameAr] = useState('');
  const [formNameEn, setFormNameEn] = useState('');
  const [formFinishedProductId, setFormFinishedProductId] = useState('');
  const [formProductionQty, setFormProductionQty] = useState('1.0');
  const [formNotes, setFormNotes] = useState('');
  const [formItems, setFormItems] = useState<{ rawProductId: string; quantity: string }[]>([
    { rawProductId: '', quantity: '1' }
  ]);

  // Operation Form
  const [opFormulaId, setOpFormulaId] = useState('');
  const [opQty, setOpQty] = useState('1.0');
  const [opDate, setOpDate] = useState(new Date().toISOString().split('T')[0]);
  const [opNotes, setOpNotes] = useState('');
  const [selectedFormulaDetails, setSelectedFormulaDetails] = useState<any>(null);

  // States
  const [loading, setLoading] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const prodRes = await fetch('/api/products');
      const prodData = await prodRes.json();
      if (prodRes.ok) setProducts(prodData.products || []);

      if (activeTab === 'formulas') {
        const formRes = await fetch('/api/manufacturing?type=formulas');
        const formData = await formRes.json();
        if (formRes.ok) setFormulas(formData.formulas || []);
      } else if (activeTab === 'logs') {
        const opRes = await fetch('/api/manufacturing?type=operations');
        const opData = await opRes.json();
        if (opRes.ok) setOperations(opData.operations || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Load details when formula selected in posting screen
  useEffect(() => {
    if (opFormulaId) {
      fetchFormulaDetails(opFormulaId);
    } else {
      setSelectedFormulaDetails(null);
    }
  }, [opFormulaId]);

  const fetchFormulaDetails = async (id: string) => {
    setLoadingDetails(true);
    try {
      const res = await fetch(`/api/manufacturing?type=formula-details&id=${id}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedFormulaDetails(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleStartCreateFormula = () => {
    setEditingFormulaId(null);
    setFormNameAr('');
    setFormNameEn('');
    setFormFinishedProductId('');
    setFormProductionQty('1.0');
    setFormNotes('');
    setFormItems([{ rawProductId: '', quantity: '1' }]);
    setError('');
    setSuccess('');
    setShowFormulaModal(true);
  };

  const handleStartEditFormula = async (f: Formula) => {
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch(`/api/manufacturing?type=formula-details&id=${f.id}`);
      if (!res.ok) throw new Error('Failed to load formula details');
      const data = await res.json();
      
      setEditingFormulaId(f.id);
      setFormNameAr(f.name_ar);
      setFormNameEn(f.name_en);
      setFormFinishedProductId(String(f.finished_product_id));
      setFormProductionQty(String(f.production_quantity));
      setFormNotes(f.notes || '');
      setFormItems(data.items.map((item: any) => ({
        rawProductId: String(item.raw_product_id),
        quantity: String(item.quantity)
      })));
      setShowFormulaModal(true);
    } catch (err: any) {
      setError(err.message || 'Error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleAddIngredient = () => {
    setFormItems([...formItems, { rawProductId: '', quantity: '1' }]);
  };

  const handleRemoveIngredient = (index: number) => {
    if (formItems.length <= 1) return;
    setFormItems(formItems.filter((_, i) => i !== index));
  };

  const handleIngredientChange = (index: number, field: 'rawProductId' | 'quantity', val: string) => {
    setFormItems(formItems.map((item, i) => {
      if (i !== index) return item;
      return { ...item, [field]: val };
    }));
  };

  const handleSaveFormula = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    
    const validItems = formItems.filter(item => item.rawProductId !== '' && Number(item.quantity) > 0);
    if (validItems.length === 0) {
      setError(locale === 'ar' ? 'يرجى إضافة مادة أولية واحدة على الأقل بالمعادلة.' : 'Please add at least one raw ingredient.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/manufacturing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save-formula',
          id: editingFormulaId,
          nameAr: formNameAr,
          nameEn: formNameEn,
          finishedProductId: formFinishedProductId,
          productionQuantity: Number(formProductionQty),
          notes: formNotes,
          items: validItems
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error saving formula');

      setSuccess(locale === 'ar' ? 'تم حفظ معادلة التصنيع بنجاح!' : 'BOM Formula saved successfully!');
      setShowFormulaModal(false);
      fetchData();
    } catch (err: any) {
      setError(err.message || 'Error saving formula');
    } finally {
      setLoading(false);
    }
  };

  const handlePostOperation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!opFormulaId || Number(opQty) <= 0 || !opDate) {
      setError(locale === 'ar' ? 'يرجى إكمال تفاصيل عملية الإنتاج بشكل صحيح.' : 'Please complete production details correctly.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/manufacturing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'post-operation',
          bomFormulaId: Number(opFormulaId),
          quantityProduced: Number(opQty),
          operationDate: opDate,
          notes: opNotes
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Production posting failed');

      setSuccess(locale === 'ar' ? 'تم تسجيل وتحديث المخزون وقيود اليومية لعملية التصنيع بنجاح!' : 'Production operation recorded successfully!');
      // Reset
      setOpFormulaId('');
      setOpQty('1.0');
      setOpNotes('');
      setSelectedFormulaDetails(null);
    } catch (err: any) {
      setError(err.message || 'Production error');
    } finally {
      setLoading(false);
    }
  };

  // Helper calculations for stock check
  const renderStockWarning = (item: any) => {
    if (!selectedFormulaDetails) return null;
    const formulaMultiplier = Number(opQty) / Number(selectedFormulaDetails.formula.production_quantity);
    const needed = Number(item.quantity) * formulaMultiplier;
    const available = item.current_stock || 0;
    const isShortage = available < needed;

    return (
      <tr key={item.id} className={isShortage ? 'bg-red-500/10 text-red-400 font-bold' : 'text-[var(--text-bright)]'}>
        <td className="p-2.5 text-right font-sans">{item.code} - {locale === 'ar' ? item.name_ar : item.name_en}</td>
        <td className="p-2.5 text-center font-mono">{Number(item.quantity).toFixed(2)} {item.base_unit}</td>
        <td className="p-2.5 text-center font-mono text-teal-400">{needed.toFixed(2)} {item.base_unit}</td>
        <td className={`p-2.5 text-center font-mono ${isShortage ? 'text-red-400' : 'text-emerald-400'}`}>
          {available.toFixed(2)} {item.base_unit}
        </td>
        <td className="p-2.5 text-center">
          {isShortage ? (
            <span className="text-[10px] bg-red-500/20 text-red-400 px-2 py-0.5 rounded font-sans">عجز / Shortage</span>
          ) : (
            <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded font-sans">كافٍ / Adequate</span>
          )}
        </td>
      </tr>
    );
  };

  return (
    <div className="space-y-6 text-start no-print" style={{ direction: locale === 'ar' ? 'rtl' : 'ltr' }}>
      {/* Breadcrumbs */}
      <div className="text-[10px] md:text-xs text-[var(--text-muted)] flex items-center gap-1.5 font-semibold">
        <span>{locale === 'ar' ? 'لوحة التحكم' : 'Dashboard'}</span>
        <span>&larr;</span>
        <span className="text-teal-400 font-bold">{locale === 'ar' ? 'قسم التصنيع والانتاج' : 'Manufacturing BOM & Operations'}</span>
      </div>

      {/* Header */}
      <div className="border-b border-[var(--border-base)] pb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-bright)]">
            {locale === 'ar' ? 'إدارة خطوط الإنتاج والـ BOM' : 'Manufacturing & Formula Engine'}
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {locale === 'ar' ? 'إنشاء تركيبات المنتجات، خصم المواد الخام وزيادة المنتجات الجاهزة آلياً مع القيود المحاسبية للمخازن' : 'Manage BOM recipes, subtract raw materials, add finished stock, and post balancing JVs'}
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
          <CheckCircle size={16} className="flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Tab selection */}
      <div className="flex border-b border-[var(--border-base)] gap-2 pb-1">
        <button
          onClick={() => { setActiveTab('formulas'); setError(''); setSuccess(''); }}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
            activeTab === 'formulas' 
              ? 'border-teal-400 text-teal-400 bg-teal-400/5' 
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)] hover:bg-[var(--bg-hover)]/30'
          }`}
        >
          <Layers size={14} />
          <span>{locale === 'ar' ? 'معادلات وتركيبات المنتجات (BOM)' : 'BOM Formulas'}</span>
        </button>

        <button
          onClick={() => { setActiveTab('operations'); setError(''); setSuccess(''); }}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
            activeTab === 'operations' 
              ? 'border-teal-400 text-teal-400 bg-teal-400/5' 
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)] hover:bg-[var(--bg-hover)]/30'
          }`}
        >
          <Play size={14} />
          <span>{locale === 'ar' ? 'تسجيل تشغيل/إنتاج جديد' : 'New Production Posting'}</span>
        </button>

        <button
          onClick={() => { setActiveTab('logs'); setError(''); setSuccess(''); }}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
            activeTab === 'logs' 
              ? 'border-teal-400 text-teal-400 bg-teal-400/5' 
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)] hover:bg-[var(--bg-hover)]/30'
          }`}
        >
          <History size={14} />
          <span>{locale === 'ar' ? 'أرشيف وسجل الإنتاج' : 'Manufacturing Logs'}</span>
        </button>
      </div>

      {/* Loading state */}
      {loading && !showFormulaModal && (
        <div className="py-12 text-center text-[var(--text-muted)] italic flex items-center justify-center gap-2">
          <Loader2 className="animate-spin text-teal-400" size={20} />
          <span>{t('loading')}</span>
        </div>
      )}

      {/* Tab 1: Formulas List */}
      {!loading && activeTab === 'formulas' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={handleStartCreateFormula}
              className="flex items-center gap-1.5 px-4 py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg font-bold text-xs transition-all cursor-pointer"
            >
              <Plus size={14} />
              <span>{locale === 'ar' ? 'إنشاء معادلة تركيب جديدة' : 'Add BOM Formula'}</span>
            </button>
          </div>

          <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
            <table className="w-full text-sm">
              <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                <tr>
                  <th className="py-2.5 px-3 text-right">{locale === 'ar' ? 'اسم المعادلة' : 'Formula Name'}</th>
                  <th className="py-2.5 px-3 text-right">{locale === 'ar' ? 'المنتج النهائي' : 'Finished Goods'}</th>
                  <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'كمية الوجبة المنتجة' : 'Yield Qty'}</th>
                  <th className="py-2.5 px-3 text-right">{locale === 'ar' ? 'ملاحظات' : 'Notes'}</th>
                  <th className="py-2.5 px-3 text-center w-24">&nbsp;</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d]">
                {formulas.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-[var(--text-muted)] italic">
                      {locale === 'ar' ? 'لا توجد معادلات تصنيع مسجلة حالياً.' : 'No BOM formulas registered.'}
                    </td>
                  </tr>
                ) : (
                  formulas.map((f) => (
                    <tr key={f.id} className="hover:bg-[var(--bg-surface)]/30 transition-all">
                      <td className="p-3 text-right font-bold text-[var(--text-bright)]">
                        {locale === 'ar' ? f.name_ar : f.name_en}
                      </td>
                      <td className="p-3 text-right">
                        <span className="font-semibold text-teal-400 block font-mono">{f.finished_code}</span>
                        <span className="text-xs text-[var(--text-muted)]">{locale === 'ar' ? f.finished_name_ar : f.finished_name_en}</span>
                      </td>
                      <td className="p-3 text-center font-mono text-emerald-400 font-bold">
                        {f.production_quantity} {f.base_unit}
                      </td>
                      <td className="p-3 text-right text-xs text-[var(--text-muted)] max-w-xs truncate">
                        {f.notes || '-'}
                      </td>
                      <td className="p-3 text-center flex items-center justify-center gap-2">
                        <button
                          onClick={() => handleStartEditFormula(f)}
                          className="p-1 rounded bg-[var(--bg-hover)] text-teal-400 hover:bg-[var(--bg-hover)] cursor-pointer"
                          title={locale === 'ar' ? 'تعديل التركيبة' : 'Edit BOM'}
                        >
                          <Edit size={14} />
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

      {/* Tab 2: New Production Operation */}
      {!loading && activeTab === 'operations' && (
        <form onSubmit={handlePostOperation} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-bright)] border-b border-[var(--border-base)] pb-2 flex items-center gap-1.5">
              <ClipboardList size={16} className="text-teal-400" />
              <span>{locale === 'ar' ? 'مراجعة المواد الخام والتحقق من الكميات المتوفرة' : 'Check ingredient stock levels'}</span>
            </h3>

            {!opFormulaId ? (
              <div className="py-12 text-center text-[var(--text-muted)] italic border border-dashed border-[var(--border-base)] rounded-lg">
                {locale === 'ar' ? 'اختر معادلة تصنيع من القائمة الجانبية لعرض المواد المطلوبة' : 'Choose a formula from the sidebar to inspect recipe ingredients'}
              </div>
            ) : loadingDetails ? (
              <div className="py-12 text-center text-[var(--text-muted)] flex justify-center items-center gap-2">
                <Loader2 className="animate-spin text-teal-400" size={16} />
                <span>{locale === 'ar' ? 'جاري تحميل تفاصيل المعادلة...' : 'Loading ingredients...'}</span>
              </div>
            ) : selectedFormulaDetails ? (
              <div className="space-y-4">
                <div className="p-3 bg-[var(--bg-base)]/80 rounded-lg border border-[var(--border-base)] text-xs grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <span className="block text-[var(--text-muted)] mb-0.5">{locale === 'ar' ? 'المنتج التام الناتج:' : 'Finished Output product:'}</span>
                    <span className="font-bold text-[var(--text-bright)]">{locale === 'ar' ? selectedFormulaDetails.formula.finished_name_ar : selectedFormulaDetails.formula.finished_name_en}</span>
                  </div>
                  <div>
                    <span className="block text-[var(--text-muted)] mb-0.5">{locale === 'ar' ? 'الوجبة القياسية بالمعادلة:' : 'Yield Standard Yield:'}</span>
                    <span className="font-bold font-mono text-emerald-400">{selectedFormulaDetails.formula.production_quantity} {selectedFormulaDetails.formula.base_unit}</span>
                  </div>
                </div>

                <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)] text-xs">
                  <table className="w-full">
                    <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                      <tr>
                        <th className="py-2 px-3 text-right">{locale === 'ar' ? 'اسم المادة الخام' : 'Ingredient Raw Material'}</th>
                        <th className="py-2 px-3 text-center w-28">{locale === 'ar' ? 'الكمية القياسية' : 'Standard Qty'}</th>
                        <th className="py-2 px-3 text-center w-28">{locale === 'ar' ? 'الكمية المطلوبة للإنتاج' : 'Required Qty'}</th>
                        <th className="py-2 px-3 text-center w-28">{locale === 'ar' ? 'المتوفر بالمخزن' : 'Current Stock'}</th>
                        <th className="py-2 px-2 text-center w-24">&nbsp;</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#21262d]">
                      {selectedFormulaDetails.items?.map((item: any) => renderStockWarning(item))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </div>

          <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-bright)] border-b border-[var(--border-base)] pb-2 flex items-center gap-1.5">
              <Play size={16} className="text-teal-400" />
              <span>{locale === 'ar' ? 'بيانات تشغيل الوجبة والكميات' : 'Production Parameters'}</span>
            </h3>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'معادلة التركيبة (BOM) المطلوبة' : 'BOM Formula'}
              </label>
              <select
                required
                value={opFormulaId}
                onChange={(e) => setOpFormulaId(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
              >
                <option value="">{locale === 'ar' ? '-- اختر التركيبة --' : '-- Choose Recipe Formula --'}</option>
                {formulas.map(f => (
                  <option key={f.id} value={f.id}>
                    {locale === 'ar' ? f.name_ar : f.name_en} ({f.finished_code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'الكمية المستهدفة لإنتاجها تام الصنع' : 'Target Quantity to Produce'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={opQty}
                onChange={(e) => setOpQty(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'تاريخ تشغيل التصنيع' : 'Production Date'}
              </label>
              <input
                type="date"
                required
                value={opDate}
                onChange={(e) => setOpDate(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'ملاحظات وتفاصيل عملية التشغيل' : 'Operation Notes'}
              </label>
              <textarea
                value={opNotes}
                onChange={(e) => setOpNotes(e.target.value)}
                rows={2}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading || !opFormulaId}
                className="w-full py-2.5 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg font-bold text-sm transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <ClipboardList size={16} />
                <span>{loading ? t('loading') : (locale === 'ar' ? 'ترحيل وتشغيل خط الإنتاج' : 'Post Production Output')}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tab 3: Logs */}
      {!loading && activeTab === 'logs' && (
        <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
          <table className="w-full text-sm">
            <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
              <tr>
                <th className="py-2.5 px-3 text-right">{locale === 'ar' ? 'كود التشغيل' : 'Operation ID'}</th>
                <th className="py-2.5 px-3 text-right">{locale === 'ar' ? 'المعادلة المستخدمة' : 'BOM Formula'}</th>
                <th className="py-2.5 px-3 text-right">{locale === 'ar' ? 'المنتج المصنع' : 'Finished Goods'}</th>
                <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'الكمية المنتجة' : 'Yield Qty'}</th>
                <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'تاريخ التشغيل' : 'Production Date'}</th>
                <th className="py-2.5 px-3 text-right">{locale === 'ar' ? 'ملاحظات' : 'Notes'}</th>
                <th className="py-2.5 px-3 text-center">{locale === 'ar' ? 'بواسطة' : 'Operator'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#21262d] font-mono text-xs">
              {operations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[var(--text-muted)] italic font-sans">
                    {locale === 'ar' ? 'لا توجد حركات تصنيع مرحلة بعد.' : 'No manufacturing runs posted.'}
                  </td>
                </tr>
              ) : (
                operations.map((op) => (
                  <tr key={op.id} className="hover:bg-[var(--bg-surface)]/30 transition-all">
                    <td className="p-3 text-right font-bold text-teal-400">MFG-{op.id}</td>
                    <td className="p-3 text-right font-sans text-[var(--text-bright)]">
                      {locale === 'ar' ? op.formula_name_ar : op.formula_name_en}
                    </td>
                    <td className="p-3 text-right font-sans">
                      <span className="font-semibold block font-mono text-teal-400">{op.product_code}</span>
                      <span className="text-[10px] text-[var(--text-muted)] block">
                        {locale === 'ar' ? op.product_name_ar : op.product_name_en}
                      </span>
                    </td>
                    <td className="p-3 text-center text-emerald-400 font-bold font-mono">
                      {op.quantity_produced} {op.base_unit}
                    </td>
                    <td className="p-3 text-center font-mono">{op.operation_date}</td>
                    <td className="p-3 text-right text-xs font-sans text-[var(--text-muted)] max-w-xs truncate">
                      {op.notes || '-'}
                    </td>
                    <td className="p-3 text-center font-sans text-teal-400 font-medium">{op.created_by}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* FORMULA MODAL */}
      {showFormulaModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto no-print">
          <form onSubmit={handleSaveFormula} className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-2xl w-full shadow-2xl animate-scaleIn flex flex-col my-8">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="text-md font-bold text-[var(--text-bright)] flex items-center gap-2">
                <Layers size={18} className="text-teal-400" />
                <span>
                  {editingFormulaId 
                    ? (locale === 'ar' ? 'تعديل معادلة تصنيع (BOM)' : 'Edit BOM Formula') 
                    : (locale === 'ar' ? 'إنشاء معادلة تصنيع (BOM) جديدة' : 'Create BOM Formula')}
                </span>
              </h3>
              <button 
                type="button"
                onClick={() => setShowFormulaModal(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                    {locale === 'ar' ? 'اسم المعادلة بالعربية' : 'Formula Name (Arabic)'} <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formNameAr}
                    onChange={(e) => setFormNameAr(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                    {locale === 'ar' ? 'اسم المعادلة بالإنجليزية' : 'Formula Name (English)'} <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formNameEn}
                    onChange={(e) => setFormNameEn(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                    {locale === 'ar' ? 'المنتج النهائي المصنع (تام)' : 'Target Finished Product'} <span className="text-red-400">*</span>
                  </label>
                  <select
                    required
                    value={formFinishedProductId}
                    onChange={(e) => setFormFinishedProductId(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                  >
                    <option value="">{locale === 'ar' ? '-- اختر الصنف تام الصنع --' : '-- Choose Finished Product --'}</option>
                    {products.map(p => (
                      <option key={p.id} value={p.id}>{p.code} - {locale === 'ar' ? p.name_ar : p.name_en}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                    {locale === 'ar' ? 'الوجبة المنتجة القياسية (الكمية)' : 'Standard Yield Quantity'} <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={formProductionQty}
                    onChange={(e) => setFormProductionQty(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'وصف أو ملاحظات التركيبة' : 'Recipe/Formula Description'}
                </label>
                <textarea
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                />
              </div>

              <div className="border-t border-[var(--border-base)] pt-4 space-y-3">
                <div className="flex justify-between items-center">
                  <h4 className="text-xs font-bold text-teal-400 uppercase">
                    {locale === 'ar' ? 'المواد الخام والمكونات الأساسية' : 'Raw Materials Ingredients'}
                  </h4>
                  <button
                    type="button"
                    onClick={handleAddIngredient}
                    className="flex items-center gap-1 px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] rounded-lg text-xs text-[var(--text-muted)] hover:text-[var(--text-bright)] cursor-pointer font-semibold"
                  >
                    <Plus size={12} />
                    <span>{locale === 'ar' ? 'إضافة مادة خام' : 'Add Material'}</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {formItems.map((item, idx) => (
                    <div key={idx} className="flex gap-3 items-center">
                      <div className="flex-1">
                        <select
                          required
                          value={item.rawProductId}
                          onChange={(e) => handleIngredientChange(idx, 'rawProductId', e.target.value)}
                          className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none cursor-pointer"
                        >
                          <option value="">{locale === 'ar' ? '-- اختر المادة الخام --' : '-- Choose Raw Material --'}</option>
                          {products.map(p => (
                            <option key={p.id} value={p.id}>{p.code} - {locale === 'ar' ? p.name_ar : p.name_en} (متوفر: {p.current_stock})</option>
                          ))}
                        </select>
                      </div>

                      <div className="w-32">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          placeholder={locale === 'ar' ? 'الكمية' : 'Qty'}
                          value={item.quantity}
                          onChange={(e) => handleIngredientChange(idx, 'quantity', e.target.value)}
                          className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none font-mono text-center"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveIngredient(idx)}
                        disabled={formItems.length <= 1}
                        className="text-red-500 hover:text-red-400 p-1 cursor-pointer disabled:opacity-30"
                      >
                        <Trash size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <button
                type="button"
                onClick={() => setShowFormulaModal(false)}
                className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                {locale === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] rounded-lg font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {loading ? t('loading') : t('save')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
