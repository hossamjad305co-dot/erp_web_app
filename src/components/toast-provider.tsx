'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

interface Toast {
  id: string;
  message: string;
  type: ToastType;
  isExiting?: boolean;
}

interface ToastContextType {
  showToast: (message: string, type: ToastType) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);

    // Trigger exit animation 300ms before automatic removal
    setTimeout(() => {
      setToasts((prev) => prev.map((t) => t.id === id ? { ...t, isExiting: true } : t));
    }, 3700);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.map((t) => t.id === id ? { ...t, isExiting: true } : t));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 250);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {/* Toast Container */}
      <div className="fixed bottom-20 md:bottom-5 right-5 left-5 md:left-auto md:w-96 z-50 flex flex-col gap-2 pointer-events-none no-print">
        {toasts.map((toast) => {
          let bgColor = 'bg-[var(--bg-surface)]/95 border-[var(--border-base)]';
          let textColor = 'text-[var(--text-bright)]';
          let symbol = 'i';
          let symbolBg = 'bg-blue-500/10 text-blue-400 border border-blue-500/20';
          let accentColor = 'var(--color-primary)';

          if (toast.type === 'success') {
            bgColor = 'bg-[#0f1b15]/95 border-emerald-500/30';
            textColor = 'text-emerald-300';
            symbol = '✓';
            symbolBg = 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
            accentColor = '#10b981';
          } else if (toast.type === 'error') {
            bgColor = 'bg-[#241212]/95 border-rose-500/30';
            textColor = 'text-rose-300';
            symbol = '!';
            symbolBg = 'bg-rose-500/10 text-rose-400 border border-rose-500/20';
            accentColor = '#ef4444';
          } else if (toast.type === 'warning') {
            bgColor = 'bg-[#241c12]/95 border-amber-500/30';
            textColor = 'text-amber-300';
            symbol = '⚠';
            symbolBg = 'bg-amber-500/10 text-amber-400 border border-amber-500/20';
            accentColor = '#f59e0b';
          }

          const isRTL = typeof document !== 'undefined' && document.dir === 'rtl';

          return (
            <div
              key={toast.id}
              className={`relative flex items-start gap-3 p-4 rounded-xl border shadow-2xl backdrop-blur-md pointer-events-auto transition-all duration-300 overflow-hidden ${
                toast.isExiting ? 'opacity-0 scale-95 translate-y-2' : 'animate-slideIn'
              } ${bgColor} ${textColor}`}
              style={{
                borderLeftWidth: isRTL ? '1px' : '4px',
                borderRightWidth: isRTL ? '4px' : '1px',
                borderLeftColor: isRTL ? undefined : accentColor,
                borderRightColor: isRTL ? accentColor : undefined,
                '--toast-accent': accentColor,
              } as React.CSSProperties}
              role="alert"
            >
              <span className={`w-5 h-5 shrink-0 rounded-full flex items-center justify-center text-xs font-bold font-mono ${symbolBg}`}>
                {symbol}
              </span>
              <div className="flex-1 text-xs font-semibold select-none leading-relaxed text-start pr-3 pl-3">
                {toast.message}
              </div>
              <button
                onClick={() => removeToast(toast.id)}
                className="text-inherit opacity-60 hover:opacity-100 transition-opacity p-0.5 rounded text-lg font-bold leading-none cursor-pointer absolute top-3 right-3"
                aria-label="Close notification"
              >
                &times;
              </button>

              {/* Auto-dismiss progress bar */}
              <div 
                className="absolute bottom-0 left-0 right-0 h-1 bg-[var(--toast-accent)] opacity-40 animate-toastProgress"
                style={{ 
                  animationDuration: '4000ms',
                }}
              />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
