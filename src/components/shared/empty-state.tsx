import React from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  action
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-center border border-dashed border-[var(--border-base)] rounded-xl bg-[var(--bg-surface)]/50 max-w-md mx-auto space-y-4">
      {icon && (
        <div className="w-12 h-12 rounded-full bg-[var(--bg-hover)] flex items-center justify-center text-[var(--text-muted)]">
          {icon}
        </div>
      )}
      <div className="space-y-1">
        <h4 className="text-sm font-bold text-[var(--text-bright)] font-sans">{title}</h4>
        <p className="text-xs text-[var(--text-muted)] font-sans">{description}</p>
      </div>
      {action && <div>{action}</div>}
    </div>
  );
};
