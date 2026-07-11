import React from 'react';
import { X } from 'lucide-react';

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  side?: 'left' | 'right';
  widthClass?: string;
}

export const Drawer: React.FC<DrawerProps> = ({
  isOpen,
  onClose,
  title,
  children,
  side = 'right',
  widthClass = 'w-80 max-w-[80vw]'
}) => {
  if (!isOpen) return null;

  const placementClasses = {
    left: 'left-0',
    right: 'right-0'
  };

  return (
    <div className="fixed inset-0 z-50 flex no-print">
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />
      {/* Drawer Panel */}
      <aside className={`fixed top-0 bottom-0 h-full bg-[var(--bg-surface)] border-l border-[var(--border-base)] flex flex-col z-50 shadow-2xl animate-drawer ${placementClasses[side]} ${widthClass}`}>
        <div className="p-6 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
          <h2 className="text-sm font-bold text-[var(--text-bright)] text-start font-sans">{title}</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg border border-[var(--border-base)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-bright)] transition-all cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto scrollbar p-6">
          {children}
        </div>
      </aside>
    </div>
  );
};
