import React from 'react';

interface ToolbarProps {
  children: React.ReactNode;
  className?: string;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  children,
  className = ''
}) => {
  return (
    <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-xl shadow-sm text-start no-print ${className}`}>
      {children}
    </div>
  );
};
