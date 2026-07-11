import React from 'react';
import { LogOut } from 'lucide-react';

interface SidebarProps {
  user: {
    fullname?: string;
    role?: string;
    companyName?: string;
  };
  locale: string;
  sidebarCollapsed: boolean;
  showMobileSidebar: boolean;
  setShowMobileSidebar: (show: boolean) => void;
  handleLogout: () => void;
  renderNavLinks: (onItemClick?: () => void) => React.ReactNode;
  AlrazzaqLogo: React.FC<React.SVGProps<SVGSVGElement>>;
  t: (key: string) => string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  user,
  locale,
  sidebarCollapsed,
  showMobileSidebar,
  setShowMobileSidebar,
  handleLogout,
  renderNavLinks,
  AlrazzaqLogo,
  t
}) => {
  // Mobile Sidebar Drawer
  const mobileSidebar = showMobileSidebar && (
    <div className="fixed inset-0 z-50 flex no-print md:hidden">
      <div 
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={() => setShowMobileSidebar(false)}
      />
      <aside className="relative w-80 max-w-[80vw] h-full bg-[var(--bg-surface)] border-r border-[var(--border-base)] flex flex-col z-50 animate-drawer">
        <div className="p-6 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
          <div className="flex items-center gap-3">
            <AlrazzaqLogo className="w-8 h-8" />
            <div className="text-start">
              <h1 className="text-sm font-bold text-[var(--text-bright)]">نظام البركة ERP</h1>
              <p className="text-[10px] text-[var(--color-primary)] font-bold">{user.companyName}</p>
            </div>
          </div>
          <button
            onClick={() => setShowMobileSidebar(false)}
            className="p-1.5 rounded-lg border border-[var(--border-base)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-bright)] transition-all cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {renderNavLinks(() => setShowMobileSidebar(false))}
        </nav>

        <div className="p-4 border-t border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
          <div className="text-start">
            <p className="text-xs font-semibold text-[var(--text-bright)]">{user.fullname}</p>
            <p className="text-[10px] text-[var(--text-muted)]">{user.role}</p>
          </div>
          <button
            onClick={() => {
              setShowMobileSidebar(false);
              handleLogout();
            }}
            className="p-1.5 rounded-lg border border-[var(--border-base)] hover:bg-red-500/10 hover:text-red-400 text-[var(--text-muted)] transition-all cursor-pointer"
            title={t('logout')}
          >
            <LogOut size={16} />
          </button>
        </div>

        <div className="px-4 py-3 text-center text-[10px] text-[var(--text-muted)] border-t border-[var(--border-base)] bg-[var(--bg-base)]/50 select-none space-y-0.5">
          <p>{locale === 'ar' ? '© جميع الحقوق محفوظة' : '© All Rights Reserved'}</p>
          <p className="font-bold text-[var(--text-bright)]">{locale === 'ar' ? 'نظام البركة المحاسبي' : 'Al-Barakah Accounting System'}</p>
          <p className="text-[9px] text-[var(--text-muted)] opacity-60">{locale === 'ar' ? 'تطوير: شركة الرزاق الاستثمارية' : 'Developed by: Al-Razzaq Investment Company'}</p>
        </div>
      </aside>
    </div>
  );

  return (
    <>
      {mobileSidebar}

      {/* Desktop Sidebar Navigation */}
      <aside className={`hidden md:flex flex-col no-print shrink-0 bg-[var(--bg-surface)] border-r border-[var(--border-base)] transition-all duration-300 ${sidebarCollapsed ? 'w-16' : 'w-64'}`}>
        <div className="p-6 border-b border-[var(--border-base)] flex items-center gap-3 bg-[var(--bg-base)] h-16 shrink-0 overflow-hidden">
          <AlrazzaqLogo className="w-8 h-8 shrink-0" />
          {!sidebarCollapsed && (
            <div className="text-start truncate">
              <h1 className="text-sm font-bold text-[var(--text-bright)] truncate">{locale === 'ar' ? 'نظام البركة ERP' : 'Al-Barakah ERP'}</h1>
              <p className="text-[9px] text-[var(--color-primary)] font-bold truncate">{user.companyName}</p>
            </div>
          )}
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto scrollbar-thin">
          {renderNavLinks()}
        </nav>

        <div className="p-3.5 border-t border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)] h-14 shrink-0 overflow-hidden">
          <div className="text-start truncate">
            {!sidebarCollapsed && (
              <>
                <p className="text-xs font-semibold text-[var(--text-bright)] truncate">{user.fullname}</p>
                <p className="text-[9px] text-[var(--text-muted)] truncate">{user.role}</p>
              </>
            )}
            {sidebarCollapsed && (
              <div className="w-6 h-6 rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)] flex items-center justify-center font-bold text-[10px]">
                {user.fullname ? user.fullname[0].toUpperCase() : 'U'}
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              onClick={handleLogout}
              className="p-1.5 rounded-lg border border-[var(--border-base)] hover:bg-red-500/10 hover:text-red-400 text-[var(--text-muted)] transition-all cursor-pointer focus:outline-none"
              title={t('logout')}
            >
              <LogOut size={14} />
            </button>
          )}
        </div>

        {!sidebarCollapsed && (
          <div className="px-4 py-3.5 text-center text-[9px] text-[var(--text-muted)] border-t border-[var(--border-base)] bg-[var(--bg-base)]/50 select-none space-y-0.5 shrink-0 overflow-hidden">
            <p>{locale === 'ar' ? '© جميع الحقوق محفوظة' : '© All Rights Reserved'}</p>
            <p className="font-bold text-[var(--text-bright)]">{locale === 'ar' ? 'نظام البركة المحاسبي' : 'Al-Barakah Accounting System'}</p>
            <p className="text-[8px] text-[var(--text-muted)] opacity-60">{locale === 'ar' ? 'تطوير: شركة الرزاق الاستثمارية' : 'Developed by: Al-Razzaq Investment Company'}</p>
          </div>
        )}
      </aside>
    </>
  );
};
