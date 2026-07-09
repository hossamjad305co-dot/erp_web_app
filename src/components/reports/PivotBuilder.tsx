import React, { useState } from 'react';
import { BIFormulaEngine } from '@/services/reports/formula-engine';

interface PivotBuilderProps {
  columns: { key: string; labelAr: string; labelEn: string; type?: string }[];
  rows: any[];
  locale: string;
}

export default function PivotBuilder({
  columns,
  rows,
  locale
}: PivotBuilderProps) {
  const [rowField, setRowField] = useState('');
  const [colField, setColField] = useState('');
  const [valueField, setValueField] = useState('');
  const [aggType, setAggType] = useState<'SUM' | 'AVG' | 'COUNT' | 'MIN' | 'MAX'>('SUM');

  // Compute unique rows and cols
  const uniqueRowValues = rowField ? Array.from(new Set(rows.map(r => String(r[rowField] ?? '-')))) : [];
  const uniqueColValues = colField ? Array.from(new Set(rows.map(r => String(r[colField] ?? '-')))) : [];

  // Compute matrix cells
  const getPivotValue = (rowVal: string, colVal: string): number => {
    if (!rowField || !valueField) return 0;

    const filteredRows = rows.filter(r => 
      String(r[rowField] ?? '-') === rowVal && 
      (!colField || String(r[colField] ?? '-') === colVal)
    );

    const numericVals = filteredRows
      .map(r => Number(r[valueField] || 0))
      .filter(v => !isNaN(v));

    if (numericVals.length === 0) return 0;

    switch (aggType) {
      case 'SUM':
        return numericVals.reduce((sum, v) => sum + v, 0);
      case 'AVG':
        return numericVals.reduce((sum, v) => sum + v, 0) / numericVals.length;
      case 'COUNT':
        return numericVals.length;
      case 'MIN':
        return Math.min(...numericVals);
      case 'MAX':
        return Math.max(...numericVals);
      default:
        return 0;
    }
  };

  return (
    <div className="bg-surface border border-base p-6 rounded-xl space-y-6 text-start font-sans">
      <h3 className="text-sm font-bold text-bright uppercase tracking-wider">
        {locale === 'ar' ? 'منشئ التقارير المحورية (Pivot)' : 'Dynamic Pivot Builder'}
      </h3>

      {/* Control panel */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-[var(--bg-base)]/50 p-4 rounded-xl border border-base">
        {/* Row field select */}
        <div className="space-y-1">
          <label className="text-xs text-muted block">{locale === 'ar' ? 'أعمدة الصفوف (Row):' : 'Row Dimension:'}</label>
          <select
            value={rowField}
            onChange={(e) => setRowField(e.target.value)}
            className="w-full bg-surface border border-base text-bright text-xs px-2.5 py-2 rounded-lg focus:outline-none focus:border-primary"
          >
            <option value="">{locale === 'ar' ? '-- اختر البعد --' : '-- Choose Row --'}</option>
            {columns.map(c => <option key={c.key} value={c.key}>{locale === 'ar' ? c.labelAr : c.labelEn}</option>)}
          </select>
        </div>

        {/* Col field select */}
        <div className="space-y-1">
          <label className="text-xs text-muted block">{locale === 'ar' ? 'أعمدة الأعمدة (Column):' : 'Column Dimension:'}</label>
          <select
            value={colField}
            onChange={(e) => setColField(e.target.value)}
            className="w-full bg-surface border border-base text-bright text-xs px-2.5 py-2 rounded-lg focus:outline-none focus:border-primary"
          >
            <option value="">{locale === 'ar' ? '-- اختر البعد (اختياري) --' : '-- Choose Column (Optional) --'}</option>
            {columns.map(c => <option key={c.key} value={c.key}>{locale === 'ar' ? c.labelAr : c.labelEn}</option>)}
          </select>
        </div>

        {/* Value field select */}
        <div className="space-y-1">
          <label className="text-xs text-muted block">{locale === 'ar' ? 'حقل القيمة (Value):' : 'Value Field:'}</label>
          <select
            value={valueField}
            onChange={(e) => setValueField(e.target.value)}
            className="w-full bg-surface border border-base text-bright text-xs px-2.5 py-2 rounded-lg focus:outline-none focus:border-primary"
          >
            <option value="">{locale === 'ar' ? '-- اختر الحقل الحسابي --' : '-- Choose Value --'}</option>
            {columns.filter(c => c.type === 'number' || c.type === 'currency').map(c => (
              <option key={c.key} value={c.key}>{locale === 'ar' ? c.labelAr : c.labelEn}</option>
            ))}
          </select>
        </div>

        {/* Aggregation type */}
        <div className="space-y-1">
          <label className="text-xs text-muted block">{locale === 'ar' ? 'طريقة الحساب (Aggregation):' : 'Aggregate function:'}</label>
          <select
            value={aggType}
            onChange={(e) => setAggType(e.target.value as any)}
            className="w-full bg-surface border border-base text-bright text-xs px-2.5 py-2 rounded-lg focus:outline-none focus:border-primary"
          >
            <option value="SUM">SUM / إجمالي</option>
            <option value="AVG">AVG / متوسط</option>
            <option value="COUNT">COUNT / عدد</option>
            <option value="MIN">MIN / أدنى</option>
            <option value="MAX">MAX / أقصى</option>
          </select>
        </div>
      </div>

      {/* Render pivot table output */}
      {!rowField || !valueField ? (
        <div className="text-center text-xs text-muted italic py-8 border border-dashed border-base rounded-xl">
          {locale === 'ar' ? 'حدد حقول الصفوف والقيمة لبناء الجدول المحوري.' : 'Select Row and Value parameters to generate the pivot summary.'}
        </div>
      ) : (
        <div className="border border-base rounded-xl overflow-hidden bg-surface">
          <table className="w-full border-collapse text-xs font-mono">
            <thead className="bg-[var(--bg-base)] text-[var(--text-muted)] border-b border-base">
              <tr>
                <th className="py-2 px-3 text-start font-sans">{rowField}</th>
                {uniqueColValues.length > 0 ? (
                  uniqueColValues.map(cv => <th key={cv} className="py-2 px-3 text-right">{cv}</th>)
                ) : (
                  <th className="py-2 px-3 text-right">{locale === 'ar' ? 'الإجمالي' : 'Total'}</th>
                )}
                {uniqueColValues.length > 0 && <th className="py-2 px-3 text-right font-sans">{locale === 'ar' ? 'إجمالي الصف' : 'Row Grand Total'}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#21262d]">
              {uniqueRowValues.map(rv => {
                let rowSum = 0;
                return (
                  <tr key={rv} className="hover:bg-hover/30 transition-colors">
                    <td className="py-2.5 px-3 text-start font-bold text-bright">{rv}</td>
                    {uniqueColValues.length > 0 ? (
                      uniqueColValues.map(cv => {
                        const val = getPivotValue(rv, cv);
                        rowSum += val;
                        return <td key={cv} className="py-2.5 px-3 text-right text-teal-400 font-semibold">{val.toFixed(2)}</td>;
                      })
                    ) : (
                      <td className="py-2.5 px-3 text-right text-teal-400 font-bold">
                        {getPivotValue(rv, '').toFixed(2)}
                      </td>
                    )}
                    {uniqueColValues.length > 0 && (
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-400">
                        {rowSum.toFixed(2)}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
