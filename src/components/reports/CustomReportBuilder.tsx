import React, { useState } from 'react';
import { Play, Plus, Save, Trash } from 'lucide-react';

interface CustomReportBuilderProps {
  locale: string;
  onRun: (config: any) => void;
  onSave: (name: string, config: any) => void;
}

const TABLES_SCHEMA: Record<string, string[]> = {
  products: ['code', 'barcode', 'name_ar', 'name_en', 'category', 'purchase_price', 'retail_price', 'current_stock'],
  sales_invoices: ['invoice_no', 'invoice_date', 'payment_type', 'currency', 'grand_total', 'paid_amount', 'remaining_amount', 'created_by'],
  purchase_invoices: ['invoice_no', 'invoice_date', 'payment_type', 'currency', 'grand_total', 'paid_amount', 'remaining_amount', 'created_by'],
  customers: ['code', 'name', 'phone', 'address', 'current_balance', 'credit_limit'],
  suppliers: ['code', 'name', 'phone', 'address', 'current_balance'],
  cashbox_transactions: ['ref_no', 'transaction_date', 'party_type', 'amount', 'transaction_type', 'currency']
};

export default function CustomReportBuilder({
  locale,
  onRun,
  onSave
}: CustomReportBuilderProps) {
  const [reportName, setReportName] = useState('');
  const [selectedTable, setSelectedTable] = useState('products');
  const [selectedFields, setSelectedFields] = useState<string[]>([]);
  const [filterClause, setFilterClause] = useState('');
  const [joins, setJoins] = useState<{ table: string; on: string }[]>([]);

  const handleFieldToggle = (field: string) => {
    if (selectedFields.includes(field)) {
      setSelectedFields(selectedFields.filter(f => f !== field));
    } else {
      setSelectedFields([...selectedFields, field]);
    }
  };

  const handleAddJoin = () => {
    setJoins([...joins, { table: '', on: '' }]);
  };

  const handleRemoveJoin = (idx: number) => {
    setJoins(joins.filter((_, i) => i !== idx));
  };

  const handleUpdateJoin = (idx: number, key: 'table' | 'on', val: string) => {
    const updated = joins.map((j, i) => {
      if (i === idx) {
        return { ...j, [key]: val };
      }
      return j;
    });
    setJoins(updated);
  };

  const executeBuilder = () => {
    if (selectedFields.length === 0) return;
    
    // Construct dynamic query configuration object
    const config = {
      baseTable: selectedTable,
      fields: selectedFields,
      joins: joins.filter(j => j.table && j.on),
      where: filterClause || undefined
    };

    onRun(config);
  };

  const saveReport = () => {
    if (!reportName.trim()) return;
    const config = {
      baseTable: selectedTable,
      fields: selectedFields,
      joins: joins.filter(j => j.table && j.on),
      where: filterClause || undefined
    };
    onSave(reportName, config);
  };

  return (
    <div className="bg-surface border border-base p-6 rounded-xl space-y-6 text-start font-sans">
      <div className="flex justify-between items-center border-b border-base pb-3">
        <h3 className="text-sm font-bold text-bright uppercase tracking-wider">
          {locale === 'ar' ? 'منشئ التقارير المخصصة المرئي' : 'No-Code Visual Custom Report Builder'}
        </h3>
        <div className="flex items-center gap-2">
          <input
            type="text"
            placeholder={locale === 'ar' ? 'اسم التقرير المخصص...' : 'Custom report name...'}
            value={reportName}
            onChange={(e) => setReportName(e.target.value)}
            className="bg-[var(--bg-base)] border border-base text-bright text-xs px-3 py-1.5 rounded-lg focus:outline-none focus:border-primary"
          />
          <button
            onClick={saveReport}
            disabled={!reportName}
            className="flex items-center gap-1.5 bg-primary hover:bg-[#0d9488] text-[#0d1117] text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Save size={14} />
            <span>{locale === 'ar' ? 'حفظ' : 'Save'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Step 1: Base table selection */}
        <div className="space-y-4">
          <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
            {locale === 'ar' ? '1. حدد الجدول الأساسي' : '1. Select Base Table'}
          </h4>
          <select
            value={selectedTable}
            onChange={(e) => {
              setSelectedTable(e.target.value);
              setSelectedFields([]);
            }}
            className="w-full bg-[var(--bg-base)] border border-base text-bright text-xs px-2.5 py-2 rounded-lg focus:outline-none focus:border-primary"
          >
            {Object.keys(TABLES_SCHEMA).map(t => (
              <option key={t} value={t}>{t.toUpperCase()}</option>
            ))}
          </select>
        </div>

        {/* Step 2: Columns Selection */}
        <div className="space-y-4">
          <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
            {locale === 'ar' ? '2. اختر حقول البيانات' : '2. Select Fields'}
          </h4>
          <div className="bg-[var(--bg-base)]/30 border border-base rounded-lg p-3 max-h-[220px] overflow-y-auto space-y-2">
            {TABLES_SCHEMA[selectedTable]?.map(field => {
              const isChecked = selectedFields.includes(field);
              return (
                <label key={field} className="flex items-center gap-2 text-xs text-bright cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => handleFieldToggle(field)}
                    className="accent-primary"
                  />
                  <span>{field}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Step 3: Joins & Custom filter */}
        <div className="space-y-4">
          <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
            {locale === 'ar' ? '3. العلاقات والتصفية' : '3. Joins & Filters'}
          </h4>
          
          <div className="space-y-3">
            <div>
              <label className="text-[10px] text-muted block mb-1">{locale === 'ar' ? 'شرط التصفية WHERE (صيغة SQL آمنة):' : 'WHERE Filter clause (Safe SQL):'}</label>
              <input
                type="text"
                placeholder="e.g. current_stock > 10"
                value={filterClause}
                onChange={(e) => setFilterClause(e.target.value)}
                className="w-full bg-[var(--bg-base)] border border-base text-bright text-xs px-2.5 py-2 rounded-lg focus:outline-none"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-[10px] text-muted block">{locale === 'ar' ? 'ربط الجداول (JOIN):' : 'Table Joins:'}</span>
                <button
                  type="button"
                  onClick={handleAddJoin}
                  className="text-[9px] text-primary hover:underline cursor-pointer"
                >
                  + Add Join
                </button>
              </div>

              <div className="space-y-2 max-h-[120px] overflow-y-auto">
                {joins.map((join, idx) => (
                  <div key={idx} className="flex items-center gap-1 bg-[var(--bg-base)] p-1.5 rounded border border-base">
                    <select
                      value={join.table}
                      onChange={(e) => handleUpdateJoin(idx, 'table', e.target.value)}
                      className="bg-surface text-bright text-[10px] p-1 rounded"
                    >
                      <option value="">Table</option>
                      {Object.keys(TABLES_SCHEMA).map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <input
                      type="text"
                      placeholder="on condition"
                      value={join.on}
                      onChange={(e) => handleUpdateJoin(idx, 'on', e.target.value)}
                      className="bg-surface border border-base text-bright text-[10px] p-1 rounded flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveJoin(idx)}
                      className="text-red-400 p-0.5 hover:bg-hover rounded cursor-pointer"
                    >
                      <Trash size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end pt-3 border-t border-base">
        <button
          onClick={executeBuilder}
          disabled={selectedFields.length === 0}
          className="flex items-center gap-1.5 bg-[var(--bg-base)] hover:bg-[var(--bg-surface)] text-bright border border-base text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
        >
          <Play size={14} className="text-primary animate-pulse" />
          <span>{locale === 'ar' ? 'تشغيل وتوليد التقرير' : 'Compile & Execute'}</span>
        </button>
      </div>
    </div>
  );
}
