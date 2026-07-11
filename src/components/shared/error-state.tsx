import React from 'react';
import { AlertCircle } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'System Alert',
  message,
  onRetry
}) => {
  return (
    <div className="p-6 rounded-xl border border-red-500/20 bg-red-500/5 text-red-400 space-y-4 max-w-lg mx-auto text-start flex gap-4">
      <AlertCircle className="w-8 h-8 flex-shrink-0 text-red-400 mt-0.5" />
      <div className="space-y-3 flex-1">
        <div className="space-y-1">
          <h4 className="text-sm font-bold text-red-300 font-sans">{title}</h4>
          <p className="text-xs font-sans text-red-400/90 leading-relaxed">{message}</p>
        </div>
        {onRetry && (
          <button
            onClick={onRetry}
            className="px-3 py-1.5 rounded-lg bg-red-500/25 hover:bg-red-500/35 border border-red-500/35 text-red-300 text-xs font-semibold transition-all cursor-pointer focus:outline-none"
          >
            Retry Request
          </button>
        )}
      </div>
    </div>
  );
};
