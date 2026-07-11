import React from 'react';

interface TableProps extends React.TableHTMLAttributes<HTMLTableElement> {
  headers: React.ReactNode[];
  stickyHeader?: boolean;
}

export const Table: React.FC<TableProps> = ({
  children,
  headers,
  stickyHeader = false,
  className = '',
  ...props
}) => {
  return (
    <div className="w-full overflow-x-auto rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] scrollbar">
      <table className={`w-full text-xs text-start border-collapse ${className}`} {...props}>
        <thead>
          <tr className="border-b border-[var(--border-base)] bg-[var(--bg-base)]">
            {headers.map((h, i) => (
              <th
                key={i}
                className={`p-3 font-semibold text-[var(--text-bright)] text-start select-none ${
                  stickyHeader ? 'sticky top-0 z-10' : ''
                }`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-base)]">
          {children}
        </tbody>
      </table>
    </div>
  );
};
