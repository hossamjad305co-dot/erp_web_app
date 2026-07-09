import React from 'react';
import { Eye, EyeOff, Pin, PinOff, RefreshCw } from 'lucide-react';

interface Column {
  key: string;
  labelAr: string;
  labelEn: string;
}

interface ColumnManagerProps {
  columns: Column[];
  layout: Record<string, { visible: boolean; frozen: boolean; width: number }>;
  onChange: (layout: Record<string, { visible: boolean; frozen: boolean; width: number }>) => void;
  locale: string;
}

export default function ColumnManager({
  columns,
  layout,
  onChange,
  locale
}: ColumnManagerProps) {
  const toggleVisibility = (key: string) => {
    const colLayout = layout[key] || { visible: true, frozen: false, width: 150 };
    onChange({
      ...layout,
      [key]: { ...colLayout, visible: !colLayout.visible }
    });
  };

  const toggleFreeze = (key: string) => {
    const colLayout = layout[key] || { visible: true, frozen: false, width: 150 };
    onChange({
      ...layout,
      [key]: { ...colLayout, frozen: !colLayout.frozen }
    });
  };

  const updateWidth = (key: string, width: number) => {
    const colLayout = layout[key] || { visible: true, frozen: false, width: 150 };
    onChange({
      ...layout,
      [key]: { ...colLayout, width }
    });
  };

  const resetLayout = () => {
    const freshLayout: Record<string, any> = {};
    columns.forEach(col => {
      freshLayout[col.key] = { visible: true, frozen: false, width: 150 };
    });
    onChange(freshLayout);
  };

  return (
    <div className="bg-surface border border-base p-4 rounded-xl space-y-4 text-start font-sans">
      <div className="flex justify-between items-center border-b border-base pb-2">
        <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
          {locale === 'ar' ? 'إدارة الأعمدة والترتيب' : 'Column Layout Manager'}
        </h4>
        <button
          type="button"
          onClick={resetLayout}
          className="flex items-center gap-1 text-[10px] px-2 py-1 rounded bg-[var(--bg-base)] border border-base text-muted hover:text-bright cursor-pointer"
        >
          <RefreshCw size={12} />
          <span>{locale === 'ar' ? 'إعادة تعيين' : 'Reset'}</span>
        </button>
      </div>

      <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1">
        {columns.map(col => {
          const colLayout = layout[col.key] || { visible: true, frozen: false, width: 150 };

          return (
            <div key={col.key} className="flex items-center justify-between bg-[var(--bg-base)]/30 p-2 rounded-lg border border-base text-xs">
              <span className="font-semibold text-bright">
                {locale === 'ar' ? col.labelAr : col.labelEn}
              </span>

              <div className="flex items-center gap-3">
                {/* Width input */}
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-muted">px</span>
                  <input
                    type="number"
                    value={colLayout.width}
                    onChange={(e) => updateWidth(col.key, Number(e.target.value))}
                    className="w-14 bg-[var(--bg-base)] border border-base text-bright text-[10px] px-1 py-0.5 rounded focus:outline-none focus:border-primary text-center font-mono"
                  />
                </div>

                {/* Freeze/Pin Toggle */}
                <button
                  type="button"
                  onClick={() => toggleFreeze(col.key)}
                  className={`p-1.5 rounded-md hover:bg-hover cursor-pointer ${
                    colLayout.frozen ? 'text-primary' : 'text-muted'
                  }`}
                  title={locale === 'ar' ? 'تجميد العمود' : 'Freeze/Pin Column'}
                >
                  {colLayout.frozen ? <Pin size={14} /> : <PinOff size={14} />}
                </button>

                {/* Visibility Toggle */}
                <button
                  type="button"
                  onClick={() => toggleVisibility(col.key)}
                  className={`p-1.5 rounded-md hover:bg-hover cursor-pointer ${
                    colLayout.visible ? 'text-bright' : 'text-muted'
                  }`}
                  title={locale === 'ar' ? 'إظهار / إخفاء' : 'Toggle Visibility'}
                >
                  {colLayout.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
