import React from 'react';
import { Breadcrumbs } from './breadcrumbs';
import { PageTitle } from './page-title';

interface WorkspaceHeaderProps {
  locale: string;
  category: string;
  label: string;
  description?: string;
  className?: string;
}

export const WorkspaceHeader: React.FC<WorkspaceHeaderProps> = ({
  locale,
  category,
  label,
  description,
  className = ''
}) => {
  return (
    <div className={`mb-6 border-b border-[var(--border-base)] pb-5 no-print ${className}`}>
      <Breadcrumbs locale={locale} category={category} label={label} />
      <PageTitle title={label} description={description} />
    </div>
  );
};
