import React, { useState } from 'react';
import { 
  LogOut, LayoutDashboard, FolderTree, BookOpen, FileSpreadsheet, Plus, 
  Package, Users, Receipt, Wallet, Database, Settings, Trash2, CreditCard, Building2,
  Calendar, History as HistoryIcon, Printer as PrinterIcon, Library
} from 'lucide-react';
import { useSidebarFavorites } from './sidebar/use-sidebar-favorites';
import { useActiveIndicator } from './sidebar/use-active-indicator';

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
  AlrazzaqLogo: React.FC<React.SVGProps<SVGSVGElement>>;
  t: (key: string) => string;
  activeTab: string;
  handleLinkClick: (tab: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  user,
  locale,
  sidebarCollapsed,
  showMobileSidebar,
  setShowMobileSidebar,
  handleLogout,
  AlrazzaqLogo,
  t,
  activeTab,
  handleLinkClick
}) => {
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const { pinnedTabs, recentTabs, togglePinTab, addRecentTab } = useSidebarFavorites();
  
  const {
    desktopIndicatorStyle,
    mobileIndicatorStyle,
    desktopContainerRef,
    mobileContainerRef
  } = useActiveIndicator(activeTab, sidebarCollapsed, collapsedCategories, pinnedTabs, recentTabs, showMobileSidebar);

  const handleLinkClickInner = (tab: string, onItemClick?: () => void) => {
    handleLinkClick(tab);
    addRecentTab(tab);
    if (onItemClick) {
      onItemClick();
    }
  };

  // Calculate visible tabs based on user permission roles
  const getVisibleTabs = () => {
    const visibleTabs: string[] = ['dashboard'];
    
    if (user.role === 'Administrator' || user.role === 'Accountant' || user.role === 'Owner') {
      visibleTabs.push('accounts', 'opening-balances', 'journals', 'reports', 'assets', 'vouchers');
    }
    
    if (user.role === 'Administrator' || user.role === 'Data Entry' || user.role === 'Sales' || user.role === 'Warehouse' || user.role === 'Cashier' || user.role === 'Accountant' || user.role === 'Owner' || user.role === 'Waiter') {
      if (user.role === 'Administrator' || user.role === 'Cashier' || user.role === 'Sales' || user.role === 'Accountant') {
        visibleTabs.push('cashier');
      }
      if (user.role === 'Administrator' || user.role === 'Cashier' || user.role === 'Sales' || user.role === 'Waiter' || user.role === 'Accountant' || user.role === 'Owner') {
        visibleTabs.push('tables');
      }
      if (user.role === 'Administrator' || user.role === 'Warehouse' || user.role === 'Accountant' || user.role === 'Owner') {
        visibleTabs.push('manufacturing');
      }
      if (user.role === 'Administrator' || user.role === 'Cashier' || user.role === 'Accountant' || user.role === 'Owner') {
        visibleTabs.push('treasurer');
      }
      visibleTabs.push('products');
      if (user.role === 'Administrator' || user.role === 'Warehouse') {
        visibleTabs.push('waste');
      }
      visibleTabs.push('partners_customers', 'partners_suppliers', 'sales_register', 'purchase_register', 'invoices_sales', 'invoices_purchase');
    }
    
    if (user.role === 'Administrator' || user.role === 'Accountant' || user.role === 'Owner' || user.role === 'Data Entry') {
      visibleTabs.push('employees', 'attendance-payroll', 'payroll');
    }
    
    if (user.role === 'Administrator' || user.role === 'Accountant' || user.role === 'Owner' || user.role === 'Warehouse') {
      visibleTabs.push('warehouses');
    }
    if (user.role === 'Administrator') {
      visibleTabs.push('settings_general', 'settings_users', 'settings_backups', 'settings_recycle_bin', 'settings_audit_logs', 'settings_print_logs');
    }
    return visibleTabs;
  };

  const visibleTabs = getVisibleTabs();

  const getTabInfo = (tab: string) => {
    switch (tab) {
      case 'dashboard': return { icon: <LayoutDashboard size={18} />, label: t('dashboard') };
      case 'accounts': return { icon: <FolderTree size={18} />, label: t('chartOfAccounts') };
      case 'opening-balances': return { icon: <FileSpreadsheet size={18} />, label: locale === 'ar' ? 'الأرصدة الافتتاحية' : 'Opening Balances' };
      case 'journals': return { icon: <BookOpen size={18} />, label: t('journalEntries') };
      case 'reports': return { icon: <FileSpreadsheet size={18} />, label: t('reports') };
      case 'assets': return { icon: <Building2 size={18} />, label: locale === 'ar' ? 'الأصول الثابتة' : 'Fixed Assets' };
      case 'vouchers': return { icon: <Library size={18} />, label: locale === 'ar' ? 'سندات الصرف والقبض' : 'Receipt & Payment Vouchers' };
      case 'cashier': return { icon: <Plus size={18} />, label: locale === 'ar' ? 'كاشير نقطة البيع POS' : 'POS Cashier' };
      case 'tables': return { icon: <FileSpreadsheet size={18} />, label: locale === 'ar' ? 'صالات وطاولات الطعام' : 'Dining Tables' };
      case 'manufacturing': return { icon: <Plus size={18} />, label: locale === 'ar' ? 'أوامر التصنيع والإنتاج' : 'Manufacturing Orders' };
      case 'treasurer': return { icon: <Wallet size={18} />, label: locale === 'ar' ? 'أمين الصندوق' : 'Treasurer Cashbox' };
      case 'products': return { icon: <Package size={18} />, label: t('products') };
      case 'waste': return { icon: <Trash2 size={18} />, label: locale === 'ar' ? 'التوالف وفواقد المخزون' : 'Waste & Damage Logs' };
      case 'partners_customers': return { icon: <Users size={18} />, label: locale === 'ar' ? 'دليل العملاء' : 'Customers Directory' };
      case 'partners_suppliers': return { icon: <Users size={18} />, label: locale === 'ar' ? 'دليل الموردين' : 'Suppliers Directory' };
      case 'sales_register': return { icon: <FileSpreadsheet size={18} />, label: locale === 'ar' ? 'سجل المبيعات' : 'Sales Register' };
      case 'purchase_register': return { icon: <FileSpreadsheet size={18} />, label: locale === 'ar' ? 'سجل المشتريات' : 'Purchase Register' };
      case 'invoices_sales': return { icon: <Receipt size={18} />, label: locale === 'ar' ? 'فواتير المبيعات' : 'Sales Invoices' };
      case 'invoices_purchase': return { icon: <Receipt size={18} />, label: locale === 'ar' ? 'فواتير المشتريات' : 'Purchase Invoices' };
      case 'employees': return { icon: <Users size={18} />, label: locale === 'ar' ? 'إدارة الموظفين والسلف' : 'Employees & Advances' };
      case 'attendance-payroll': return { icon: <Calendar size={18} />, label: locale === 'ar' ? 'استيراد البصمة واحتساب الرواتب' : 'Attendance & Payroll' };
      case 'payroll': return { icon: <CreditCard size={18} />, label: locale === 'ar' ? 'مسيرات وجداول الرواتب' : 'Payroll Runs' };
      case 'warehouses': return { icon: <Building2 size={18} />, label: locale === 'ar' ? 'المستودعات والفروع' : 'Warehouses & Branches' };
      case 'settings_general': return { icon: <Settings size={18} />, label: locale === 'ar' ? 'الإعدادات العامة' : 'General Settings' };
      case 'settings_users': return { icon: <Users size={18} />, label: locale === 'ar' ? 'المستخدمين والصلاحيات' : 'Users & Permissions' };
      case 'settings_backups': return { icon: <Database size={18} />, label: locale === 'ar' ? 'نسخ احتياطي واستعادة' : 'Backups & Restore' };
      case 'settings_recycle_bin': return { icon: <Trash2 size={18} />, label: locale === 'ar' ? 'سلة المحذوفات' : 'Recycle Bin' };
      case 'settings_audit_logs': return { icon: <HistoryIcon size={18} />, label: locale === 'ar' ? 'سجل العمليات' : 'Audit Logs' };
      case 'settings_print_logs': return { icon: <PrinterIcon size={18} />, label: locale === 'ar' ? 'سجل الطباعة' : 'Print Logs' };
      default: return null;
    }
  };

  const renderNavLink = (tab: string, icon: React.ReactNode, label: string, showPinIcon = true, onItemClick?: () => void) => {
    const isActive = activeTab === tab;
    const isPinned = pinnedTabs.includes(tab);

    return (
      <a
        key={tab}
        href={`/?tab=${tab}`}
        title={sidebarCollapsed && !onItemClick ? label : undefined}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || (e.button && e.button === 1)) {
            return;
          }
          e.preventDefault();
          handleLinkClickInner(tab, onItemClick);
        }}
        className={`group sidebar-link w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-all cursor-pointer text-start z-10 font-sans focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-primary)] ${
          isActive ? 'text-[var(--color-primary)] font-semibold bg-[var(--color-primary-light)] border-l-2 border-[var(--color-primary)] active-link' : 'text-[var(--text-muted)] hover:text-[var(--text-bright)] hover:bg-[var(--bg-hover)]/40'
        }`}
      >
        <div className="flex items-center gap-3 truncate">
          {icon}
          {(!sidebarCollapsed || onItemClick) && <span className="truncate">{label}</span>}
        </div>
        
        {(!sidebarCollapsed || onItemClick) && showPinIcon && (
          <button
            type="button"
            onClick={(e) => togglePinTab(e, tab)}
            className={`p-1 rounded hover:bg-[var(--bg-hover)] text-xs transition-all focus:outline-none ${
              isPinned ? 'text-teal-400 opacity-100' : 'text-gray-600 opacity-0 group-hover:opacity-100 hover:text-teal-400'
            }`}
            style={{ opacity: isPinned ? 1 : undefined }}
            title={isPinned ? (locale === 'ar' ? 'إزالة من المفضلة' : 'Unpin tab') : (locale === 'ar' ? 'إضافة للمفضلة' : 'Pin tab')}
          >
            <svg className="w-3.5 h-3.5" fill={isPinned ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.907c.961 0 1.36 1.24.588 1.81l-3.97 2.883a1 1 0 00-.364 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.971-2.883a1 1 0 00-1.18 0l-3.97 2.883c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.364-1.118L2.98 10.1c-.773-.57-.375-1.81.588-1.81h4.908a1 1 0 00.95-.69l1.519-4.674z" />
            </svg>
          </button>
        )}
      </a>
    );
  };

  const renderCategoryHeader = (catId: string, labelAr: string, labelEn: string, catTabs: string[], onItemClick?: () => void) => {
    if (sidebarCollapsed && !onItemClick) return null;
    const hasVisibleTabs = catTabs.some(t => visibleTabs.includes(t));
    if (!hasVisibleTabs) return null;
    const isCollapsed = !!collapsedCategories[catId];
    const label = locale === 'ar' ? labelAr : labelEn;
    return (
      <button
        type="button"
        onClick={() => setCollapsedCategories(prev => ({ ...prev, [catId]: !prev[catId] }))}
        className="w-full flex items-center justify-between px-3 py-1.5 text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider text-start hover:text-[var(--text-bright)] transition-colors focus:outline-none mb-1 mt-3.5 select-none"
      >
        <span>{label}</span>
        <svg className={`w-2.5 h-2.5 transition-transform duration-200 ${isCollapsed ? (locale === 'ar' ? 'rotate-90' : '-rotate-90') : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
    );
  };

  const isCategoryVisible = (catId: string) => {
    return !collapsedCategories[catId] || sidebarCollapsed;
  };

  const renderSidebarLinksContent = (onItemClick?: () => void) => {
    const isMobile = !!onItemClick;
    return (
      <div className="sidebar-links-container relative space-y-4 text-start">
        {/* Active Glide Indicator */}
        <div className="active-indicator-glide" style={isMobile ? mobileIndicatorStyle : desktopIndicatorStyle} />

        {/* Pinned Links Section */}
        {pinnedTabs.length > 0 && visibleTabs.some(t => pinnedTabs.includes(t)) && (
          <div className="space-y-1 relative z-10">
            {(!sidebarCollapsed || isMobile) && (
              <span className="block text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider px-3 mb-1 text-start select-none">
                {locale === 'ar' ? 'المفضلة' : 'Pinned'}
              </span>
            )}
            {pinnedTabs.map(tab => {
              if (!visibleTabs.includes(tab)) return null;
              const info = getTabInfo(tab);
              if (!info) return null;
              return renderNavLink(tab, info.icon, info.label, true, onItemClick);
            })}
          </div>
        )}

        {/* Recent Links Section */}
        {recentTabs.length > 0 && (!sidebarCollapsed || isMobile) && (
          <div className="space-y-1 relative z-10">
            <span className="block text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider px-3 mb-1 text-start select-none">
              {locale === 'ar' ? 'الأخيرة' : 'Recent'}
            </span>
            {recentTabs.map(tab => {
              if (!visibleTabs.includes(tab)) return null;
              const info = getTabInfo(tab);
              if (!info) return null;
              return renderNavLink(tab, info.icon, info.label, false, onItemClick);
            })}
          </div>
        )}

        {/* Divider */}
        {(!sidebarCollapsed || isMobile) && <div className="border-t border-[var(--border-base)] opacity-30 my-2" />}

        {/* Main Navigation Tab Groups */}
        <div className="space-y-1.5 relative z-10">
          
          {/* Dashboard */}
          {renderCategoryHeader('overview', 'لوحة التحكم', 'Dashboard', ['dashboard'], onItemClick)}
          {(isCategoryVisible('overview') || isMobile) && (
            <div className="space-y-0.5">
              {renderNavLink('dashboard', <LayoutDashboard size={18} />, t('dashboard'), true, onItemClick)}
            </div>
          )}

          {/* Sales & Receivables */}
          {renderCategoryHeader('sales', 'المبيعات والعملاء', 'Sales & Receivables', ['invoices_sales', 'sales_register', 'partners_customers'], onItemClick)}
          {(isCategoryVisible('sales') || isMobile) && (
            <div className="space-y-0.5">
              {renderNavLink('invoices_sales', <Receipt size={18} />, locale === 'ar' ? 'فواتير المبيعات' : 'Sales Invoices', true, onItemClick)}
              {renderNavLink('sales_register', <FileSpreadsheet size={18} />, locale === 'ar' ? 'سجل المبيعات' : 'Sales Register', true, onItemClick)}
              {renderNavLink('partners_customers', <Users size={18} />, locale === 'ar' ? 'دليل العملاء' : 'Customers Ledger', true, onItemClick)}
            </div>
          )}

          {/* Purchases & Payables */}
          {renderCategoryHeader('purchases', 'المشتريات والموردين', 'Purchases & Payables', ['invoices_purchase', 'purchase_register', 'partners_suppliers'], onItemClick)}
          {(isCategoryVisible('purchases') || isMobile) && (
            <div className="space-y-0.5">
              {renderNavLink('invoices_purchase', <Receipt size={18} />, locale === 'ar' ? 'فواتير المشتريات' : 'Purchase Invoices', true, onItemClick)}
              {renderNavLink('purchase_register', <FileSpreadsheet size={18} />, locale === 'ar' ? 'سجل المشتريات' : 'Purchase Register', true, onItemClick)}
              {renderNavLink('partners_suppliers', <Users size={18} />, locale === 'ar' ? 'دليل الموردين' : 'Suppliers Ledger', true, onItemClick)}
            </div>
          )}

          {/* Accounting & Finance */}
          {renderCategoryHeader('accounting', 'المحاسبة والمالية', 'Accounting & Finance', ['accounts', 'opening-balances', 'journals', 'assets', 'reports', 'vouchers'], onItemClick)}
          {(isCategoryVisible('accounting') || isMobile) && (
            <div className="space-y-0.5">
              {renderNavLink('accounts', <FolderTree size={18} />, t('chartOfAccounts'), true, onItemClick)}
              {renderNavLink('opening-balances', <FileSpreadsheet size={18} />, locale === 'ar' ? 'الأرصدة الافتتاحية' : 'Opening Balances', true, onItemClick)}
              {renderNavLink('journals', <BookOpen size={18} />, t('journalEntries'), true, onItemClick)}
              {renderNavLink('reports', <FileSpreadsheet size={18} />, t('reports'), true, onItemClick)}
              {renderNavLink('assets', <Building2 size={18} />, locale === 'ar' ? 'الأصول الثابتة' : 'Fixed Assets', true, onItemClick)}
              {renderNavLink('vouchers', <Library size={18} />, locale === 'ar' ? 'سندات الصرف والقبض' : 'Receipt & Payment Vouchers', true, onItemClick)}
            </div>
          )}

          {/* POS & Restaurant Operations */}
          {renderCategoryHeader('operations', 'نقاط البيع والتشغيل', 'POS & Operations', ['cashier', 'tables', 'manufacturing', 'treasurer'], onItemClick)}
          {(isCategoryVisible('operations') || isMobile) && (
            <div className="space-y-0.5">
              {visibleTabs.includes('cashier') && renderNavLink('cashier', <Plus size={18} />, locale === 'ar' ? 'كاشير نقطة البيع POS' : 'POS Cashier', true, onItemClick)}
              {visibleTabs.includes('tables') && renderNavLink('tables', <FileSpreadsheet size={18} />, locale === 'ar' ? 'صالات وطاولات الطعام' : 'Dining Tables', true, onItemClick)}
              {visibleTabs.includes('manufacturing') && renderNavLink('manufacturing', <Plus size={18} />, locale === 'ar' ? 'أوامر التصنيع والإنتاج' : 'Manufacturing Orders', true, onItemClick)}
              {visibleTabs.includes('treasurer') && renderNavLink('treasurer', <Wallet size={18} />, locale === 'ar' ? 'أمين الصندوق' : 'Treasurer Cashbox', true, onItemClick)}
            </div>
          )}

          {/* Inventory & Logistics */}
          {renderCategoryHeader('inventory', 'المخازن والخدمات', 'Inventory & Logistics', ['products', 'waste', 'warehouses'], onItemClick)}
          {(isCategoryVisible('inventory') || isMobile) && (
            <div className="space-y-0.5">
              {renderNavLink('products', <Package size={18} />, t('products'), true, onItemClick)}
              {visibleTabs.includes('waste') && renderNavLink('waste', <Trash2 size={18} />, locale === 'ar' ? 'التوالف وفواقد المخزون' : 'Waste & Damage Logs', true, onItemClick)}
              {visibleTabs.includes('warehouses') && renderNavLink('warehouses', <Building2 size={18} />, locale === 'ar' ? 'المستودعات والفروع' : 'Warehouses & Branches', true, onItemClick)}
            </div>
          )}

          {/* Human Resources & Payroll */}
          {renderCategoryHeader('hr', 'الموارد البشرية والرواتب', 'HR & Payroll', ['employees', 'attendance-payroll', 'payroll'], onItemClick)}
          {(isCategoryVisible('hr') || isMobile) && (
            <div className="space-y-0.5">
              {renderNavLink('employees', <Users size={18} />, locale === 'ar' ? 'إدارة الموظفين والسلف' : 'Employees & Advances', true, onItemClick)}
              {renderNavLink('attendance-payroll', <Calendar size={18} />, locale === 'ar' ? 'استيراد البصمة واحتساب الرواتب' : 'Attendance & Payroll', true, onItemClick)}
              {renderNavLink('payroll', <CreditCard size={18} />, locale === 'ar' ? 'مسيرات وجداول الرواتب' : 'Payroll Runs', true, onItemClick)}
            </div>
          )}

          {/* Administration Control Panel */}
          {renderCategoryHeader('settings', 'إعدادات النظام والرقابة', 'System Admin Controls', ['settings_general', 'settings_users', 'settings_backups', 'settings_recycle_bin', 'settings_audit_logs', 'settings_print_logs'], onItemClick)}
          {(isCategoryVisible('settings') || isMobile) && (
            <div className="space-y-0.5">
              {renderNavLink('settings_general', <Settings size={18} />, locale === 'ar' ? 'الإعدادات العامة' : 'General Settings', true, onItemClick)}
              {renderNavLink('settings_users', <Users size={18} />, locale === 'ar' ? 'المستخدمين والصلاحيات' : 'Users & Permissions', true, onItemClick)}
              {renderNavLink('settings_backups', <Database size={18} />, locale === 'ar' ? 'نسخ احتياطي واستعادة' : 'Backups & Restore', true, onItemClick)}
              {renderNavLink('settings_recycle_bin', <Trash2 size={18} />, locale === 'ar' ? 'سلة المحذوفات' : 'Recycle Bin', true, onItemClick)}
              {renderNavLink('settings_audit_logs', <HistoryIcon size={18} />, locale === 'ar' ? 'سجل العمليات' : 'Audit Logs', true, onItemClick)}
              {renderNavLink('settings_print_logs', <PrinterIcon size={18} />, locale === 'ar' ? 'سجل الطباعة' : 'Print Logs', true, onItemClick)}
            </div>
          )}

        </div>
      </div>
    );
  };

  // Mobile Sidebar Drawer
  const mobileSidebar = showMobileSidebar && (
    <div className="fixed inset-0 z-50 flex no-print md:hidden">
      <div 
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={() => setShowMobileSidebar(false)}
      />
      <aside className="relative w-80 max-w-[80vw] h-full bg-[var(--bg-surface)] border-r border-[var(--border-base)] flex flex-col z-50 animate-drawer">
        <div className="p-6 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)] shrink-0">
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

        <nav ref={mobileContainerRef} className="flex-1 p-4 space-y-1 overflow-y-auto relative">
          {renderSidebarLinksContent(() => setShowMobileSidebar(false))}
        </nav>

        <div className="p-4 border-t border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)] shrink-0">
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

        <div className="px-4 py-3 text-center text-[10px] text-[var(--text-muted)] border-t border-[var(--border-base)] bg-[var(--bg-base)]/50 select-none space-y-0.5 shrink-0">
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

        <nav ref={desktopContainerRef} className="flex-1 p-4 space-y-1 overflow-y-auto scrollbar-thin relative">
          {renderSidebarLinksContent()}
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
