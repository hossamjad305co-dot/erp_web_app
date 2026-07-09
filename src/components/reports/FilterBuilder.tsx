import React, { useState } from 'react';
import { Plus, Trash2, ShieldAlert } from 'lucide-react';
import { AdvancedFilterCondition } from '@/services/reports/types';

interface FilterBuilderProps {
  columns: { key: string; labelAr: string; labelEn: string }[];
  conditions: AdvancedFilterCondition[];
  onChange: (conditions: AdvancedFilterCondition[]) => void;
  locale: string;
}

const OPERATORS = [
  { value: 'Equals', label: '=' },
  { value: 'Not Equals', label: '!=' },
  { value: 'Contains', label: 'Contains' },
  { value: 'Starts With', label: 'Starts' },
  { value: 'Ends With', label: 'Ends' },
  { value: 'Greater Than', label: '>' },
  { value: 'Less Than', label: '<' },
  { value: 'Between', label: 'Between' },
  { value: 'IN', label: 'IN' },
  { value: 'NULL', label: 'IS NULL' },
  { value: 'NOT NULL', label: 'IS NOT NULL' }
];

export default function FilterBuilder({
  columns,
  conditions,
  onChange,
  locale
}: FilterBuilderProps) {
  const addCondition = () => {
    if (columns.length === 0) return;
    onChange([
      ...conditions,
      { field: columns[0].key, operator: 'Equals', value: '' }
    ]);
  };

  const removeCondition = (idx: number) => {
    onChange(conditions.filter((_, i) => i !== idx));
  };

  const updateCondition = (idx: number, key: keyof AdvancedFilterCondition, val: any) => {
    const updated = conditions.map((cond, i) => {
      if (i === idx) {
        return { ...cond, [key]: val };
      }
      return cond;
    });
    onChange(updated);
  };

  return (
    <div className="bg-surface border border-base p-4 rounded-xl space-y-4 text-start font-sans">
      <div className="flex justify-between items-center">
        <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
          {locale === 'ar' ? 'منشئ التصفية المتقدمة' : 'Advanced Filter Builder'}
        </h4>
        <button
          type="button"
          onClick={addCondition}
          className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-base bg-hover text-bright hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          <Plus size={14} className="text-primary" />
          <span>{locale === 'ar' ? 'إضافة شرط' : 'Add Condition'}</span>
        </button>
      </div>

      {conditions.length === 0 ? (
        <div className="text-center text-xs text-muted py-2 italic">
          {locale === 'ar' ? 'لا توجد شروط متقدمة نشطة.' : 'No active advanced logical filters.'}
        </div>
      ) : (
        <div className="space-y-3">
          {conditions.map((cond, idx) => (
            <div key={idx} className="flex flex-wrap items-center gap-2 bg-[var(--bg-base)]/50 p-2.5 rounded-lg border border-base">
              {/* Column Select */}
              <select
                value={cond.field}
                onChange={(e) => updateCondition(idx, 'field', e.target.value)}
                className="bg-surface border border-base text-bright text-xs px-2 py-1.5 rounded-md focus:outline-none focus:border-primary"
              >
                {columns.map(col => (
                  <option key={col.key} value={col.key}>
                    {locale === 'ar' ? col.labelAr : col.labelEn}
                  </option>
                ))}
              </select>

              {/* Operator Select */}
              <select
                value={cond.operator}
                onChange={(e) => updateCondition(idx, 'operator', e.target.value as any)}
                className="bg-surface border border-base text-bright text-xs px-2 py-1.5 rounded-md focus:outline-none focus:border-primary font-mono"
              >
                {OPERATORS.map(op => (
                  <option key={op.value} value={op.value}>{op.label}</option>
                ))}
              </select>

              {/* Value Input */}
              {cond.operator !== 'NULL' && cond.operator !== 'NOT NULL' && (
                <input
                  type="text"
                  placeholder={locale === 'ar' ? 'القيمة...' : 'Value...'}
                  value={cond.value || ''}
                  onChange={(e) => updateCondition(idx, 'value', e.target.value)}
                  className="flex-1 bg-surface border border-base text-bright text-xs px-3 py-1.5 rounded-md focus:outline-none focus:border-primary min-w-[120px]"
                />
              )}

              {/* Remove Button */}
              <button
                type="button"
                onClick={() => removeCondition(idx)}
                className="text-red-400 hover:text-red-300 p-1.5 rounded-md hover:bg-hover cursor-pointer"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
