import React from 'react';

interface FormSectionProps {
  title?: string;
  description?: string;
  columns?: 1 | 2 | 3 | 4;
  children: React.ReactNode;
  className?: string;
}

export const FormSection: React.FC<FormSectionProps> = ({
  title,
  description,
  columns = 2,
  children,
  className = ''
}) => {
  const gridCols = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 md:grid-cols-2',
    3: 'grid-cols-1 md:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-4'
  };

  return (
    <div className={`space-y-4 text-start ${className}`}>
      {(title || description) && (
        <div className="border-b border-[var(--border-base)] pb-2">
          {title && <h3 className="text-sm font-bold text-[var(--text-bright)] font-sans">{title}</h3>}
          {description && <p className="text-[10px] text-[var(--text-muted)] font-sans mt-0.5">{description}</p>}
        </div>
      )}
      <div className={`grid gap-4 ${gridCols[columns]}`}>
        {children}
      </div>
    </div>
  );
};
