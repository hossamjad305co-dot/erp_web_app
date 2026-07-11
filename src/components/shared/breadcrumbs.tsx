import React from 'react';

interface BreadcrumbsProps {
  locale: string;
  category: string;
  label: string;
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({
  locale,
  category,
  label
}) => {
  return (
    <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)] font-mono uppercase tracking-wider mb-2 select-none no-print">
      <span>{locale === 'ar' ? 'الرئيسية' : 'Home'}</span>
      <span className="text-[var(--text-muted)]/50">/</span>
      <span>{category}</span>
      <span className="text-[var(--text-muted)]/50">/</span>
      <span className="text-[var(--color-primary)] font-semibold">{label}</span>
    </div>
  );
};
