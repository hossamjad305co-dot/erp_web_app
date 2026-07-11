import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverable?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  hoverable = false,
  className = '',
  ...props
}) => {
  return (
    <div
      className={`p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg transition-all ${
        hoverable ? 'hover:border-[var(--color-primary)]/40 hover:shadow-xl' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
