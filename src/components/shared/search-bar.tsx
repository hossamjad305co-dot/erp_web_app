import React from 'react';
import { Search, X } from 'lucide-react';

interface SearchBarProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  placeholder = 'Search...',
  className = ''
}) => {
  return (
    <div className={`relative max-w-md w-full text-start ${className}`}>
      <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
        <Search size={16} />
      </span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-9 pr-8 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-xl text-xs placeholder-[var(--text-muted)] text-[var(--text-base)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)] transition-all shadow-sm font-sans"
      />
      {value && (
        <button
          onClick={() => onChange('')}
          className="absolute inset-y-0 right-0 pr-3 flex items-center text-[var(--text-muted)] hover:text-[var(--text-base)] bg-transparent border-none"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
};
