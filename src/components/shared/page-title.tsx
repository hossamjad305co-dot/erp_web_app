import React from 'react';

interface PageTitleProps {
  title: string;
  description?: string;
  className?: string;
}

export const PageTitle: React.FC<PageTitleProps> = ({
  title,
  description,
  className = ''
}) => {
  return (
    <div className={`space-y-1 text-start ${className}`}>
      <h1 className="text-xl font-extrabold text-[var(--text-bright)] tracking-tight font-sans">
        {title}
      </h1>
      {description && (
        <p className="text-[11px] text-[var(--text-muted)] max-w-2xl font-sans">
          {description}
        </p>
      )}
    </div>
  );
};
