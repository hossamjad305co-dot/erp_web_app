import React from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  size = 'md'
}) => {
  if (!isOpen) return null;

  const sizeClasses = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl'
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />
      {/* Modal Dialog */}
      <div className={`relative w-full bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-2xl shadow-2xl flex flex-col z-50 max-h-[90vh] overflow-hidden animate-scaleIn ${sizeClasses[size]}`}>
        <div className="p-5 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
          <h3 className="text-sm font-bold text-[var(--text-bright)] text-start font-sans">{title}</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg border border-[var(--border-base)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-bright)] transition-all cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-6 overflow-y-auto scrollbar">
          {children}
        </div>
      </div>
    </div>
  );
};
