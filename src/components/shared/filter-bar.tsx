import React from 'react';

interface FilterBarProps {
  children: React.ReactNode;
  className?: string;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  children,
  className = ''
}) => {
  return (
    <div className={`flex flex-wrap items-center gap-3 p-4 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-xl shadow-sm text-start ${className}`}>
      {children}
    </div>
  );
};
