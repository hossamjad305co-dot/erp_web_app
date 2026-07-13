import React from 'react';
import { Search, X, Globe, Settings, LogOut, Plus } from 'lucide-react';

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

interface HeaderProps {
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
  showUserProfileDropdown: boolean;
  showNotificationDropdown: boolean;
  showQuickActionsDropdown: boolean;
  showGlobalSearchDropdown: boolean;
  setLocale: (loc: any) => void;
  setTheme: (theme: any) => void;
  setGlobalSearchVal: (val: string) => void;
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
}

export const Header: React.FC<HeaderProps> = ({
  user,
  locale,
  theme,
  sidebarCollapsed,
  globalSearchVal,
  notifications,
  showUserProfileDropdown,
  showNotificationDropdown,
  showQuickActionsDropdown,
  showGlobalSearchDropdown,
  setLocale,
  setTheme,
  setGlobalSearchVal,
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
  handleNotificationClick
}) => {
  return (
    <header className="h-16 border-b border-[var(--border-base)] bg-[var(--bg-surface)] px-6 flex items-center justify-between no-print shrink-0 relative z-40">
      
      {/* Left section: Collapse toggle & Company Name */}
      <div className="flex items-center gap-4">
        <button
          onClick={toggleSidebarCollapse}
          className="hidden md:flex p-2 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--text-muted)] hover:text-[var(--text-base)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer focus:outline-none"
          title={sidebarCollapsed ? (locale === 'ar' ? 'توسيع القائمة' : 'Expand Sidebar') : (locale === 'ar' ? 'طي القائمة' : 'Collapse Sidebar')}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            {sidebarCollapsed ? (
              locale === 'ar' ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
              )
            ) : (
              locale === 'ar' ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              )
            )}
          </svg>
        </button>

        <span className="text-sm font-bold text-[var(--color-primary)] bg-[var(--color-primary-light)] px-3 py-1 rounded-lg border border-[var(--color-primary)]/10 font-sans shadow-sm select-none font-semibold">
          {user.companyName}
        </span>
      </div>

      {/* Middle section: Global Command Palette Search */}
      <div className="flex-1 max-w-md mx-6 relative">
        <div className="relative">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-muted)]">
            <Search size={16} />
          </span>
          <input
            type="text"
            value={globalSearchVal}
            onChange={(e) => {
              setGlobalSearchVal(e.target.value);
              setShowGlobalSearchDropdown(true);
            }}
            onFocus={() => setShowGlobalSearchDropdown(true)}
            placeholder={locale === 'ar' ? 'بحث عن الحسابات، الأصناف، العملاء... (Ctrl + K)' : 'Search accounts, products, partners... (Ctrl + K)'}
            className="w-full pl-10 pr-4 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-xl text-xs placeholder-[var(--text-muted)] text-[var(--text-base)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)] transition-all shadow-sm font-sans"
          />
          {globalSearchVal && (
            <button
              onClick={() => { setGlobalSearchVal(''); setShowGlobalSearchDropdown(false); }}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-[var(--text-muted)] hover:text-[var(--text-base)] bg-transparent border-none"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Global Search Suggestions Dropdown */}
        {showGlobalSearchDropdown && globalSearchVal.trim() && (
          <div className={`absolute ${locale === 'ar' ? 'right-0' : 'left-0'} mt-2 w-full rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-2xl z-55 text-xs overflow-hidden`}>
            <div className="p-2 border-b border-[var(--border-base)] bg-[var(--bg-base)] text-[10px] text-[var(--text-muted)] font-bold uppercase tracking-wider text-start">
              {locale === 'ar' ? 'نتائج البحث السريع' : 'Instant Search Results'}
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-base)]">
              {getSearchSuggestions().length === 0 ? (
                <div className="p-6 text-center text-[var(--text-muted)] italic">
                  {locale === 'ar' ? 'لم يتم العثور على نتائج' : 'No records matching search query'}
                </div>
              ) : (
                getSearchSuggestions().map((sug, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleSelectSuggestion(sug)}
                    className="w-full p-3 hover:bg-[var(--bg-hover)] text-[var(--text-base)] transition-all flex flex-col gap-0.5 cursor-pointer border-none text-xs bg-transparent text-start font-sans"
                  >
                    <span className="font-bold text-[var(--text-bright)]">{sug.title}</span>
                    <span className="text-[10px] text-[var(--text-muted)]">{sug.subtitle}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right section: Quick Actions, Theme toggle, Language, Profile */}
      <div className="flex items-center gap-3">
        
        {/* Quick Actions Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowQuickActionsDropdown(!showQuickActionsDropdown)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] hover:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--text-base)] transition-all cursor-pointer focus:outline-none"
          >
            <span>{locale === 'ar' ? 'إجراءات سريعة' : 'Quick Actions'}</span>
            <span className="text-[10px]">▼</span>
          </button>
          
          {showQuickActionsDropdown && (
            <div className={`absolute ${locale === 'ar' ? 'left-0' : 'right-0'} mt-2 w-48 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-2xl z-50 text-xs overflow-hidden`}>
              <div className="py-1">
                <button
                  type="button"
                  onClick={() => { setShowQuickActionsDropdown(false); handleLinkClick('invoices'); setInvoiceInitialType('Sales'); }}
                  className="w-full px-4 py-2 text-start text-[var(--text-base)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer bg-transparent border-none"
                >
                  <Plus size={14} className="text-emerald-400 animate-pulse" />
                  <span>{locale === 'ar' ? 'فاتورة مبيعات جديدة' : 'New Sales Invoice'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setShowQuickActionsDropdown(false); handleLinkClick('invoices'); setInvoiceInitialType('Purchase'); }}
                  className="w-full px-4 py-2 text-start text-[var(--text-base)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer bg-transparent border-none"
                >
                  <Plus size={14} className="text-blue-400" />
                  <span>{locale === 'ar' ? 'فاتورة مشتريات جديدة' : 'New Purchase Invoice'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setShowQuickActionsDropdown(false); handleLinkClick('vouchers'); }}
                  className="w-full px-4 py-2 text-start text-[var(--text-base)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer bg-transparent border-none"
                >
                  <Plus size={14} className="text-purple-400" />
                  <span>{locale === 'ar' ? 'سند قبض أو صرف' : 'New Voucher'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setShowQuickActionsDropdown(false); handleLinkClick('journals'); }}
                  className="w-full px-4 py-2 text-start text-[var(--text-base)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer bg-transparent border-none"
                >
                  <Plus size={14} className="text-amber-400" />
                  <span>{locale === 'ar' ? 'قيد يومية جديد' : 'New Journal Entry'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Quick Theme Switch */}
        <button
          type="button"
          onClick={() => {
            const nextTheme = theme === 'Dark' ? 'Light' : 'Dark';
            setTheme(nextTheme);
          }}
          className="p-2 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--text-muted)] hover:text-[var(--text-base)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer focus:outline-none flex items-center justify-center"
          title={locale === 'ar' ? 'تغيير مظهر الألوان' : 'Switch Color Theme'}
        >
          {theme === 'Dark' ? (
            <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m12.728 12.728l.707-.707M12 8a4 4 0 100 8 4 4 0 000-8z" />
            </svg>
          ) : (
            <svg className="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
            </svg>
          )}
        </button>

        {/* Notification Bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowNotificationDropdown(!showNotificationDropdown)}
            className="p-2 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--text-muted)] hover:text-[var(--text-base)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer focus:outline-none flex items-center justify-center"
          >
            <span className="relative">
              <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              {notifications.filter(n => !n.is_read).length > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[8px] font-bold text-white leading-none shadow-sm animate-pulse">
                  {notifications.filter(n => !n.is_read).length}
                </span>
              )}
            </span>
          </button>

          {showNotificationDropdown && (
            <div className={`absolute ${locale === 'ar' ? 'left-0' : 'right-0'} mt-2 w-80 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-2xl z-50 text-xs overflow-hidden`}>
              <div className="p-3 border-b border-[var(--border-base)] bg-[var(--bg-base)] font-bold text-[var(--text-bright)] flex justify-between items-center">
                <span>{locale === 'ar' ? 'مركز التنبيهات' : 'Notification Center'}</span>
                <span className="text-[10px] bg-teal-400/10 text-teal-400 px-2 py-0.5 rounded font-mono">
                  {notifications.filter(n => !n.is_read).length} {locale === 'ar' ? 'معلقة' : 'active'}
                </span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-base)]">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-[var(--text-muted)] italic">
                    {locale === 'ar' ? 'لا يوجد تنبيهات معلقة حالياً' : 'No alerts active at this moment'}
                  </div>
                ) : (
                  notifications.map((item) => {
                    let dotColor = 'bg-blue-400';
                    if (item.severity === 'Critical') dotColor = 'bg-red-500 animate-pulse';
                    else if (item.severity === 'High') dotColor = 'bg-red-400';
                    else if (item.severity === 'Medium') dotColor = 'bg-amber-400';

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNotificationClick(item)}
                        className={`w-full p-3 hover:bg-[var(--bg-hover)] text-[var(--text-base)] transition-all flex gap-2 cursor-pointer border-none text-xs bg-transparent text-start font-sans ${
                          item.is_read ? 'opacity-50' : ''
                        }`}
                      >
                        <span className={`h-2 w-2 rounded-full mt-1.5 flex-shrink-0 ${dotColor}`} />
                        <div className="text-start flex-1">
                          <p className="font-bold text-[var(--text-bright)]">{locale === 'ar' ? item.title_ar : item.title_en}</p>
                          <p className="text-[var(--text-muted)] mt-0.5">{locale === 'ar' ? item.message_ar : item.message_en}</p>
                          <p className="text-[9px] text-[var(--text-muted)] opacity-60 mt-1 font-mono">{new Date(item.created_at).toLocaleTimeString(undefined, { numberingSystem: 'latn' })}</p>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Language Switch */}
        <button
          type="button"
          onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-muted)] hover:text-[var(--text-base)] transition-all cursor-pointer focus:outline-none"
        >
          <Globe size={14} />
          <span>{locale === 'ar' ? 'English' : 'عربي'}</span>
        </button>

        {/* User Profile Dropdown Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowUserProfileDropdown(!showUserProfileDropdown)}
            className="flex items-center gap-2 p-1 rounded-full border border-[var(--border-base)] bg-[var(--bg-base)] hover:border-[var(--color-primary)]/50 transition-all cursor-pointer focus:outline-none"
          >
            <div className="w-7 h-7 rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)] flex items-center justify-center font-bold text-xs">
              {user.fullname ? user.fullname[0].toUpperCase() : 'U'}
            </div>
          </button>
          
          {showUserProfileDropdown && (
            <div className={`absolute ${locale === 'ar' ? 'left-0' : 'right-0'} mt-2 w-56 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-2xl z-50 text-xs overflow-hidden`}>
              <div className="p-3.5 border-b border-[var(--border-base)] bg-[var(--bg-base)] text-start space-y-1">
                <p className="font-bold text-[var(--text-bright)]">{user.fullname}</p>
                <p className="text-[10px] text-[var(--text-muted)]">{user.role}</p>
              </div>
              <div className="py-1">
                <button
                  type="button"
                  onClick={() => { setShowUserProfileDropdown(false); handleLinkClick('settings'); }}
                  className="w-full px-4 py-2 text-start text-[var(--text-base)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer bg-transparent border-none"
                >
                  <Settings size={14} />
                  <span>{locale === 'ar' ? 'الملف الشخصي والإعدادات' : 'My Profile & Settings'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setShowUserProfileDropdown(false); handleLogout(); }}
                  className="w-full px-4 py-2 text-start text-red-400 hover:bg-red-500/10 flex items-center gap-2 cursor-pointer bg-transparent border-none"
                >
                  <LogOut size={14} />
                  <span>{locale === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

      </div>
    </header>
  );
};
