import React from 'react';
import { Menu, Globe } from 'lucide-react';
import { Sidebar } from './sidebar';
import { Header } from './header';

interface NotificationItem {
  id: string;
  severity: string;
  is_read: boolean;
  title_ar: string;
  title_en: string;
  message_ar: string;
  message_en: string;
  created_at: string;
}

interface AppShellProps {
  children: React.ReactNode;
  user: {
    fullname?: string;
    role?: string;
    companyName?: string;
  };
  locale: string;
  theme: string;
  sidebarCollapsed: boolean;
  globalSearchVal: string;
  notifications: NotificationItem[];
  showMobileSidebar: boolean;
  showUserProfileDropdown: boolean;
  showNotificationDropdown: boolean;
  showQuickActionsDropdown: boolean;
  showGlobalSearchDropdown: boolean;
  setLocale: (loc: any) => void;
  setTheme: (theme: any) => void;
  setGlobalSearchVal: (val: string) => void;
  setShowMobileSidebar: (show: boolean) => void;
  setShowUserProfileDropdown: (show: boolean) => void;
  setShowNotificationDropdown: (show: boolean) => void;
  setShowQuickActionsDropdown: (show: boolean) => void;
  setShowGlobalSearchDropdown: (show: boolean) => void;
  toggleSidebarCollapse: () => void;
  handleLogout: () => void;
  handleLinkClick: (tab: string) => void;
  setInvoiceInitialType: (type: 'Sales' | 'Purchase') => void;
  getSearchSuggestions: () => any[];
  handleSelectSuggestion: (sug: any) => void;
  handleNotificationClick: (item: any) => void;
  renderNavLinks: (onItemClick?: () => void) => React.ReactNode;
  AlrazzaqLogo: React.FC<React.SVGProps<SVGSVGElement>>;
  t: (key: string) => string;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  user,
  locale,
  theme,
  sidebarCollapsed,
  globalSearchVal,
  notifications,
  showMobileSidebar,
  showUserProfileDropdown,
  showNotificationDropdown,
  showQuickActionsDropdown,
  showGlobalSearchDropdown,
  setLocale,
  setTheme,
  setGlobalSearchVal,
  setShowMobileSidebar,
  setShowUserProfileDropdown,
  setShowNotificationDropdown,
  setShowQuickActionsDropdown,
  setShowGlobalSearchDropdown,
  toggleSidebarCollapse,
  handleLogout,
  handleLinkClick,
  setInvoiceInitialType,
  getSearchSuggestions,
  handleSelectSuggestion,
  handleNotificationClick,
  renderNavLinks,
  AlrazzaqLogo,
  t
}) => {
  return (
    <div className="min-h-full flex flex-col md:flex-row bg-[var(--bg-base)] text-[var(--text-base)]">
      {/* Mobile Top Header */}
      <header className="flex md:hidden h-16 border-b border-[var(--border-base)] bg-[var(--bg-surface)] px-4 items-center justify-between no-print shrink-0 w-full">
        <button
          onClick={() => setShowMobileSidebar(true)}
          className="p-1.5 rounded-lg border border-[var(--border-base)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-bright)] transition-all cursor-pointer"
        >
          <Menu size={20} />
        </button>
        <div className="text-sm font-bold text-[var(--color-primary)] flex items-center gap-2">
          <span>{user.companyName}</span>
        </div>
        <button
          onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--border-base)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-muted)] transition-all cursor-pointer"
        >
          <Globe size={14} />
          <span>{locale === 'ar' ? 'English' : 'عربي'}</span>
        </button>
      </header>

      {/* Shared Sidebar Component */}
      <Sidebar
        user={user}
        locale={locale}
        sidebarCollapsed={sidebarCollapsed}
        showMobileSidebar={showMobileSidebar}
        setShowMobileSidebar={setShowMobileSidebar}
        handleLogout={handleLogout}
        renderNavLinks={renderNavLinks}
        AlrazzaqLogo={AlrazzaqLogo}
        t={t}
      />

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        {/* Shared Header Component */}
        <Header
          user={user}
          locale={locale}
          theme={theme}
          sidebarCollapsed={sidebarCollapsed}
          globalSearchVal={globalSearchVal}
          notifications={notifications}
          showUserProfileDropdown={showUserProfileDropdown}
          showNotificationDropdown={showNotificationDropdown}
          showQuickActionsDropdown={showQuickActionsDropdown}
          showGlobalSearchDropdown={showGlobalSearchDropdown}
          setLocale={setLocale}
          setTheme={setTheme}
          setGlobalSearchVal={setGlobalSearchVal}
          setShowUserProfileDropdown={setShowUserProfileDropdown}
          setShowNotificationDropdown={setShowNotificationDropdown}
          setShowQuickActionsDropdown={setShowQuickActionsDropdown}
          setShowGlobalSearchDropdown={setShowGlobalSearchDropdown}
          toggleSidebarCollapse={toggleSidebarCollapse}
          handleLogout={handleLogout}
          handleLinkClick={handleLinkClick}
          setInvoiceInitialType={setInvoiceInitialType}
          getSearchSuggestions={getSearchSuggestions}
          handleSelectSuggestion={handleSelectSuggestion}
          handleNotificationClick={handleNotificationClick}
        />

        {/* Content canvas container */}
        {children}
      </main>
    </div>
  );
};
