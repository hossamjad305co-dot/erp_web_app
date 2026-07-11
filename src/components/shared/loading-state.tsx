import React from 'react';

interface LoadingStateProps {
  variant?: 'page' | 'card' | 'table';
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  variant = 'page'
}) => {
  if (variant === 'card') {
    return (
      <div className="animate-pulse p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] space-y-4">
        <div className="h-4 w-1/3 bg-[var(--bg-hover)] rounded" />
        <div className="h-8 w-2/3 bg-[var(--bg-hover)] rounded" />
        <div className="h-3 w-1/2 bg-[var(--bg-hover)] rounded" />
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div className="animate-pulse space-y-3">
        <div className="h-10 bg-[var(--bg-hover)] rounded-xl" />
        <div className="h-20 bg-[var(--bg-hover)] rounded-xl" />
        <div className="h-20 bg-[var(--bg-hover)] rounded-xl" />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[300px] gap-3">
      <div className="w-8 h-8 rounded-full border-4 border-[var(--color-primary)]/20 border-t-[var(--color-primary)] animate-spin" />
      <span className="text-xs text-[var(--text-muted)] font-mono animate-pulse">Loading workspace data...</span>
    </div>
  );
};
