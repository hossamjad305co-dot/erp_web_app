'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/components/rtl-provider';
import { useTheme } from '@/components/theme-provider';
import { useToast, ToastProvider } from '@/components/toast-provider';
import { useLoading } from '@/components/loading-provider';
import LoadingOverlay from '@/components/loading-overlay';
import { DirectorySkeleton } from '@/components/skeletons';
import { 
  LayoutDashboard, FolderTree, BookOpen, FileSpreadsheet, Plus, 
  Package, Users, Receipt, Wallet, Database, Settings, LogOut, Globe, Search,
  Trash2, CreditCard, Building2, X, Menu, UtensilsCrossed, Layers, Calendar,
  History as HistoryIcon, Printer as PrinterIcon
} from 'lucide-react';

// --- Skeleton loader shown while a lazy component is loading ---
const TabSkeleton = () => (
  <div className="flex items-center justify-center h-64 w-full">
    <div className="animate-pulse flex flex-col items-center gap-3">
      <div className="h-8 w-8 rounded-full bg-[var(--bg-hover)]"></div>
      <div className="h-3 w-32 rounded bg-[var(--bg-hover)]"></div>
    </div>
  </div>
);

// --- Lazy-loaded subcomponents (loaded on first use, then cached) ---
const DashboardKPIs        = dynamic(() => import('@/components/dashboard-kpis'),        { loading: TabSkeleton });
const AccountsTree         = dynamic(() => import('@/components/accounts-tree'),         { loading: TabSkeleton });
const JournalEntry         = dynamic(() => import('@/components/journal-entry'),         { loading: TabSkeleton });
const InvoiceForm          = dynamic(() => import('@/components/invoice-form'),          { loading: TabSkeleton });
const ReportsCenter        = dynamic(() => import('@/components/reports-center'),        { loading: TabSkeleton });
const CashVouchers         = dynamic(() => import('@/components/cash-vouchers'),         { loading: TabSkeleton });
const BackupsManager       = dynamic(() => import('@/components/backups-manager'),       { loading: TabSkeleton });
const SettingsPanel        = dynamic(() => import('@/components/settings-panel'),        { loading: TabSkeleton });
const OpeningBalancesSetup = dynamic(() => import('@/components/opening-balances'),      { loading: TabSkeleton });
const UserManagement       = dynamic(() => import('@/components/user-management'),       { loading: TabSkeleton });
const EmployeesManager     = dynamic(() => import('@/components/employees-manager'),     { loading: TabSkeleton });
const PayrollManager       = dynamic(() => import('@/components/payroll-manager'),       { loading: TabSkeleton });
const WasteManager         = dynamic(() => import('@/components/waste-manager'),         { loading: TabSkeleton });
const AssetsManager        = dynamic(() => import('@/components/assets-manager'),        { loading: TabSkeleton });
const BarcodeScanner       = dynamic(() => import('@/components/barcode-scanner'),       { loading: TabSkeleton });
const SalesRegister        = dynamic(() => import('@/components/sales-register'),        { loading: TabSkeleton });
const InvoiceDetailsModal  = dynamic(() => import('@/components/invoice-details-modal'), { loading: TabSkeleton });
const ReturnForm           = dynamic(() => import('@/components/return-form'),           { loading: TabSkeleton });
const EventListeners       = dynamic(() => import('@/components/event-listeners'),       { ssr: false });
const CashierDashboard     = dynamic(() => import('@/components/cashier-dashboard'),     { loading: TabSkeleton });
const TreasurerDashboard   = dynamic(() => import('@/components/treasurer-dashboard'),   { loading: TabSkeleton });
const ManufacturingManager = dynamic(() => import('@/components/manufacturing-manager'), { loading: TabSkeleton });
const TablesManager        = dynamic(() => import('@/components/tables-manager'),        { loading: TabSkeleton });
const AttendancePayroll    = dynamic(() => import('@/components/attendance-payroll'),    { loading: TabSkeleton });
const WarehousesManager    = dynamic(() => import('@/components/warehouses-manager'),    { loading: TabSkeleton });


// Rebranded Vector SVG logo for Alrazzaq Investment Company
function AlrazzaqLogo({ className = "w-8 h-8", wrapperClassName = "animate-logo-rebrand" }: { className?: string; wrapperClassName?: string }) {
  return (
    <div className={`${wrapperClassName} shrink-0`}>
      <svg 
        version="1.0" 
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 1254 1254"
        preserveAspectRatio="xMidYMid meet"
        className={`${className} transition-colors duration-500`}
        style={{ color: "var(--color-primary)" }}
      >
        <g transform="translate(0,1254) scale(0.1,-0.1)" fill="currentColor" stroke="none">
          <path d="M6264 10045 c-48 -132 -104 -244 -177 -353 l-54 -81 45 -53 c60 -70 115 -156 159 -247 l35 -73 38 80 c43 91 106 187 163 249 l39 43 -55 82 c-63 95 -117 198 -158 301 -22 57 -29 68 -35 52z"/>
          <path d="M5735 9673 c-524 -44 -1073 -273 -1530 -638 -131 -104 -381 -354 -482 -482 -400 -504 -634 -1059 -708 -1679 -20 -163 -23 -512 -6 -679 28 -269 102 -582 196 -821 107 -271 286 -580 470 -809 114 -142 299 -330 450 -457 431 -362 987 -615 1490 -677 125 -16 288 -21 305 -11 12 8 9 10 -11 10 -14 0 -97 18 -185 39 -855 211 -1566 684 -2016 1341 -206 301 -363 645 -448 980 -114 449 -115 958 -3 1425 140 584 448 1127 875 1541 436 423 977 713 1631 874 88 22 163 42 165 45 6 5 -124 4 -193 -2z"/>
          <path d="M6620 9668 c0 -5 8 -8 18 -8 10 0 81 -16 159 -35 853 -209 1565 -685 2012 -1345 468 -692 647 -1466 520 -2260 -113 -713 -534 -1424 -1120 -1890 -416 -332 -942 -573 -1494 -685 l-110 -22 60 -7 c193 -23 622 63 922 185 421 171 744 388 1063 715 168 172 242 265 379 469 277 416 443 880 501 1405 17 147 14 517 -4 680 -64 572 -284 1115 -648 1605 -140 189 -413 465 -598 605 -490 371 -1036 578 -1563 592 -53 2 -97 0 -97 -4z"/>
          <path d="M5705 9290 c-138 -12 -334 -53 -476 -100 -623 -209 -1148 -661 -1489 -1283 -23 -43 -40 -80 -38 -83 3 -2 26 31 52 75 61 103 203 293 307 411 438 493 1154 864 1843 956 122 16 145 24 69 24 -27 0 -77 2 -109 4 -32 2 -104 1 -159 -4z"/>
          <path d="M6605 9290 c-101 -6 -113 -2 110 -37 670 -103 1372 -486 1795 -978 100 -117 217 -275 277 -374 26 -44 49 -78 51 -77 10 11 -122 236 -226 385 -476 686 -1287 1122 -2007 1081z"/>
          <path d="M6223 8437 c-28 -40 -102 -133 -163 -207 -364 -437 -457 -580 -535 -813 -18 -56 -38 -136 -44 -177 l-11 -75 44 -87 44 -88 7 37 c12 66 66 216 107 298 84 166 182 302 437 607 l164 196 57 -71 c32 -40 113 -137 180 -217 264 -314 425 -589 464 -792 6 -32 14 -58 18 -58 5 0 8 5 8 10 0 6 16 45 36 87 l37 77 -11 76 c-25 173 -111 372 -245 567 -39 58 -154 205 -255 326 -100 122 -207 256 -236 299 l-53 77 -50 -72z"/>
          <path d="M4414 7654 c16 -43 17 -215 2 -351 -31 -274 -16 -496 45 -658 17 -47 25 -55 57 -66 20 -6 76 -31 125 -55 48 -25 87 -43 87 -41 0 1 -13 41 -29 87 -58 168 -66 229 -66 522 1 147 3 270 6 273 10 10 262 -85 384 -144 179 -88 309 -187 451 -344 52 -58 52 -56 2 76 -83 216 -284 413 -557 544 -86 41 -393 149 -480 168 -30 6 -33 5 -27 -11z"/>
          <path d="M7955 7621 c-336 -107 -502 -193 -657 -339 -122 -115 -194 -223 -248 -370 l-29 -80 117 117 c150 149 278 235 472 316 81 33 292 106 297 102 2 -2 4 -120 5 -263 2 -286 -10 -375 -71 -544 l-29 -78 82 38 c44 21 102 47 128 58 44 19 48 23 67 86 57 185 71 392 41 616 -15 120 -19 261 -7 338 6 40 5 52 -5 51 -7 0 -80 -22 -163 -48z"/>
          <path d="M6253 7638 c-11 -24 -102 -147 -325 -438 -277 -363 -403 -597 -481 -890 -29 -108 -30 -126 -31 -305 0 -174 2 -198 26 -286 36 -134 78 -230 147 -336 111 -171 267 -312 449 -407 96 -49 222 -100 222 -90 0 4 -29 37 -65 75 -264 280 -412 638 -416 1004 l-1 110 -14 -55 c-54 -221 -27 -493 74 -730 l41 -95 -59 63 c-91 98 -172 271 -199 426 -16 87 -13 270 4 372 34 194 144 451 290 679 75 117 344 484 356 485 7 0 275 -358 336 -450 120 -183 197 -336 256 -511 54 -157 71 -256 71 -399 0 -212 -44 -365 -155 -529 -50 -75 -109 -145 -109 -129 0 3 15 38 34 79 62 134 106 341 106 494 0 74 -26 250 -40 273 -8 13 -9 7 -5 -25 8 -55 -11 -258 -35 -358 -58 -248 -179 -479 -354 -674 -33 -36 -69 -76 -80 -89 l-20 -22 58 20 c369 127 665 438 761 800 80 301 42 597 -119 935 -79 166 -174 315 -340 533 -72 96 -171 226 -219 290 -49 65 -100 136 -114 160 -28 48 -36 51 -50 20z"/>
          <path d="M3416 6626 c18 -57 271 -554 329 -646 222 -352 477 -618 783 -818 255 -167 503 -266 792 -316 189 -33 500 -31 660 5 l55 13 -65 14 c-255 53 -516 143 -765 261 -507 241 -918 599 -1280 1116 l-77 110 59 3 c32 2 107 -2 167 -8 390 -43 688 -170 907 -389 97 -98 156 -181 254 -361 117 -214 193 -314 319 -416 104 -85 105 -85 44 -13 -114 136 -167 229 -263 464 -65 161 -113 252 -191 362 -185 259 -501 456 -869 541 -140 33 -292 51 -510 62 -110 5 -235 16 -278 24 -77 13 -77 13 -71 -8z"/>
          <path d="M9055 6634 c-38 -7 -160 -18 -270 -24 -318 -17 -477 -42 -674 -106 -325 -106 -569 -284 -739 -538 -68 -101 -98 -162 -168 -333 -87 -216 -139 -306 -263 -452 -61 -73 -55 -71 45 10 125 101 202 201 319 414 100 181 150 255 234 346 196 212 517 358 889 405 119 14 262 19 262 8 0 -12 -174 -255 -258 -360 -118 -147 -354 -388 -482 -491 -348 -281 -842 -516 -1296 -617 -158 -35 -158 -35 -19 -57 104 -17 445 -17 550 -1 192 31 446 112 608 194 208 104 425 265 612 453 198 198 348 401 485 655 74 138 251 511 242 509 -4 -1 -38 -8 -77 -15z"/>
          <path d="M4350 5123 c-8 -3 -94 -36 -190 -73 -96 -37 -197 -73 -225 -80 -27 -7 -54 -16 -58 -20 -12 -11 198 -142 344 -214 465 -231 1003 -269 1487 -107 87 29 325 131 320 137 -2 1 -53 -6 -113 -17 -147 -26 -439 -36 -583 -19 -201 23 -434 94 -617 188 -49 26 -145 84 -213 129 -68 46 -126 83 -130 82 -4 0 -14 -3 -22 -6z"/>
          <path d="M8095 5084 c-116 -88 -292 -185 -450 -247 -109 -42 -309 -93 -425 -107 -180 -22 -470 -8 -648 30 -29 7 -55 10 -58 7 -7 -7 244 -113 347 -146 546 -173 1123 -98 1639 212 100 60 155 99 158 111 2 5 -41 23 -95 41 -54 18 -162 58 -241 89 -78 31 -148 56 -155 56 -7 0 -39 -21 -72 -46z"/>
          <path d="M8300 4489 c-106 -88 -253 -188 -392 -268 -330 -190 -833 -355 -1218 -400 -165 -20 -176 -25 -75 -31 112 -8 344 5 447 25 453 86 874 310 1248 664 47 44 83 80 80 80 -3 0 -43 -32 -90 -70z"/>
          <path d="M4236 4478 c402 -376 850 -603 1327 -672 115 -17 447 -22 447 -7 0 4 -36 11 -81 15 -241 20 -623 117 -924 233 -250 97 -583 290 -762 442 -39 34 -75 61 -78 61 -4 0 28 -33 71 -72z"/>
          <path d="M6233 3857 c-44 -92 -96 -172 -160 -250 l-40 -48 65 -97 c55 -81 136 -236 167 -317 l7 -20 9 20 c55 131 78 179 119 249 26 44 62 98 79 120 17 21 31 42 31 46 0 3 -11 17 -25 30 -53 50 -184 265 -207 339 -2 8 -23 -25 -45 -72z"/>
        </g>
      </svg>
    </div>
  );
}

interface UserProfile {
  userId: number;
  companyId: number;
  username: string;
  fullname: string;
  role: string;
  companyName: string;
  permissions?: any[];
}

function DashboardPageContent() {
  const router = useRouter();
  const { locale, setLocale, t } = useTranslation();
  const { theme, setTheme, refreshTheme } = useTheme();
  const { showToast } = useToast();
  const { registerLoadingTask, startTransition, isLoading, variant } = useLoading();
  const initialLoadRef = useRef<(() => void) | null>(null);
  
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [settingsSubTab, setSettingsSubTab] = useState<string>('general');
  const [isMounted, setIsMounted] = useState(false);
  const [ledgerAccountCode, setLedgerAccountCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotificationDropdown, setShowNotificationDropdown] = useState(false);
  const [showMobileSidebar, setShowMobileSidebar] = useState(false);
  const [desktopIndicatorStyle, setDesktopIndicatorStyle] = useState<React.CSSProperties>({ opacity: 0 });
  const [mobileIndicatorStyle, setMobileIndicatorStyle] = useState<React.CSSProperties>({ opacity: 0 });
  const desktopRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const mobileRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [hoveredTab, setHoveredTab] = useState<string | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [pinnedTabs, setPinnedTabs] = useState<string[]>(['dashboard']);
  const [recentTabs, setRecentTabs] = useState<string[]>([]);
  const [globalSearchVal, setGlobalSearchVal] = useState('');
  const [showGlobalSearchDropdown, setShowGlobalSearchDropdown] = useState(false);
  const [showUserProfileDropdown, setShowUserProfileDropdown] = useState(false);
  const [showQuickActionsDropdown, setShowQuickActionsDropdown] = useState(false);

  // Load persisted states
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedCollapsed = localStorage.getItem('alrazzaq-sidebar-collapsed');
      if (savedCollapsed) setSidebarCollapsed(savedCollapsed === 'true');
      
      const savedPinned = localStorage.getItem('alrazzaq-pinned-tabs');
      if (savedPinned) {
        try {
          setPinnedTabs(JSON.parse(savedPinned));
        } catch(e) {}
      }

      const savedRecent = localStorage.getItem('alrazzaq-recent-tabs');
      if (savedRecent) {
        try {
          setRecentTabs(JSON.parse(savedRecent));
        } catch(e) {}
      }
    }
  }, []);

  const toggleSidebarCollapse = () => {
    const nextCollapsed = !sidebarCollapsed;
    setSidebarCollapsed(nextCollapsed);
    localStorage.setItem('alrazzaq-sidebar-collapsed', String(nextCollapsed));
  };

  const togglePinTab = (e: React.MouseEvent, tab: string) => {
    e.stopPropagation();
    e.preventDefault();
    let nextPinned = [...pinnedTabs];
    if (nextPinned.includes(tab)) {
      if (tab === 'dashboard') return;
      nextPinned = nextPinned.filter(t => t !== tab);
    } else {
      nextPinned.push(tab);
    }
    setPinnedTabs(nextPinned);
    localStorage.setItem('alrazzaq-pinned-tabs', JSON.stringify(nextPinned));
  };

  const addRecentTab = (tab: string) => {
    if (tab === 'dashboard') return;
    let nextRecent = [tab, ...recentTabs.filter(t => t !== tab)];
    if (nextRecent.length > 4) nextRecent = nextRecent.slice(0, 4);
    setRecentTabs(nextRecent);
    localStorage.setItem('alrazzaq-recent-tabs', JSON.stringify(nextRecent));
  };

  // Click outside to close dropdowns
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.relative')) {
        setShowNotificationDropdown(false);
        setShowUserProfileDropdown(false);
        setShowQuickActionsDropdown(false);
        setShowGlobalSearchDropdown(false);
      }
    };
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, []);

  // Ctrl + K keyboard shortcut to focus search input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        const searchInput = document.querySelector('input[type="text"][placeholder*="Ctrl + K"]') as HTMLInputElement;
        if (searchInput) searchInput.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const getSearchSuggestions = () => {
    if (!globalSearchVal.trim()) return [];
    const query = globalSearchVal.toLowerCase().trim();
    const suggestions: any[] = [];

    const modules = [
      { id: 'dashboard', type: 'module', nameAr: 'لوحة التحكم', nameEn: 'Dashboard' },
      { id: 'accounts', type: 'module', nameAr: 'دليل الحسابات', nameEn: 'Chart of Accounts' },
      { id: 'opening-balances', type: 'module', nameAr: 'الأرصدة الافتتاحية', nameEn: 'Opening Balances' },
      { id: 'journals', type: 'module', nameAr: 'سندات القيد اليومية', nameEn: 'Journal Entries' },
      { id: 'reports', type: 'module', nameAr: 'التقارير المالية', nameEn: 'Financial Reports' },
      { id: 'assets', type: 'module', nameAr: 'الأصول الثابتة', nameEn: 'Fixed Assets' },
      { id: 'vouchers', type: 'module', nameAr: 'سندات القبض والصرف', nameEn: 'Receipt & Payment Vouchers' },
      { id: 'cashier', type: 'module', nameAr: 'واجهة الكاشير', nameEn: 'Cashier Interface' },
      { id: 'products', type: 'module', nameAr: 'إدارة الأصناف والمستودع', nameEn: 'Products Directory' },
      { id: 'partners', type: 'module', nameAr: 'دليل الشركاء والعملاء', nameEn: 'Partners & Customers Directory' },
      { id: 'settings', type: 'module', nameAr: 'إعدادات النظام والنسخ الاحتياطي', nameEn: 'System Settings' }
    ];

    modules.forEach(m => {
      if (m.nameAr.toLowerCase().includes(query) || m.nameEn.toLowerCase().includes(query)) {
        suggestions.push({
          type: 'module',
          id: m.id,
          title: locale === 'ar' ? m.nameAr : m.nameEn,
          subtitle: locale === 'ar' ? 'قسم في النظام' : 'System Module'
        });
      }
    });

    itemsList.forEach(p => {
      const name = locale === 'ar' ? p.name_ar : p.name_en;
      if (p.code.toLowerCase().includes(query) || name.toLowerCase().includes(query)) {
        suggestions.push({
          type: 'product',
          id: p.id,
          title: name,
          subtitle: `${locale === 'ar' ? 'صنف مخزني' : 'Product'} - ${p.code} (₪${Number(p.retail_price).toFixed(2)})`
        });
      }
    });

    partnersList.forEach(pt => {
      if (pt.code.toLowerCase().includes(query) || pt.name.toLowerCase().includes(query)) {
        suggestions.push({
          type: 'partner',
          id: pt.id,
          title: pt.name,
          subtitle: `${locale === 'ar' ? 'شريك' : 'Partner'} - ${pt.code} (${pt.type === 'customer' ? (locale === 'ar' ? 'عميل' : 'Customer') : (locale === 'ar' ? 'مورد' : 'Supplier')})`
        });
      }
    });

    return suggestions.slice(0, 8);
  };

  const handleSelectSuggestion = (sug: any) => {
    setGlobalSearchVal('');
    setShowGlobalSearchDropdown(false);
    if (sug.type === 'module') {
      const handleLinkClickInner = (tab: string) => {
        startTransition(() => {
          setActiveTab(tab);
        });
        addRecentTab(tab);
      };
      handleLinkClickInner(sug.id);
    } else if (sug.type === 'product') {
      const handleLinkClickInner = (tab: string) => {
        startTransition(() => {
          setActiveTab(tab);
        });
        addRecentTab(tab);
      };
      handleLinkClickInner('products');
      setSearchQuery(sug.title);
    } else if (sug.type === 'partner') {
      const handleLinkClickInner = (tab: string) => {
        startTransition(() => {
          setActiveTab(tab);
        });
        addRecentTab(tab);
      };
      handleLinkClickInner('partners');
      setSearchQuery(sug.title);
    }
  };

  const [loadingProducts, setLoadingProducts] = useState(false);
  const [loadingPartners, setLoadingPartners] = useState(false);
  const [hasLoadedProducts, setHasLoadedProducts] = useState(false);
  const [hasLoadedPartners, setHasLoadedPartners] = useState<{customer: boolean; supplier: boolean}>({ customer: false, supplier: false });

  // Inlined Directory States (Products, Customers/Suppliers)
  const [itemsList, setItemsList] = useState<any[]>([]);
  const [partnersList, setPartnersList] = useState<any[]>([]);
  const [partnerTypeFilter, setPartnerTypeFilter] = useState<'customer' | 'supplier'>('customer');
  const [searchQuery, setSearchQuery] = useState('');

  // Pagination States
  const [productPage, setProductPage] = useState(1);
  const [productTotal, setProductTotal] = useState(0);
  const productPageSize = 25;

  const [partnerPage, setPartnerPage] = useState(1);
  const [partnerTotal, setPartnerTotal] = useState(0);
  const partnerPageSize = 25;

  // Reset page when search or tab filters change
  useEffect(() => {
    setProductPage(1);
  }, [searchQuery]);

  useEffect(() => {
    setPartnerPage(1);
  }, [partnerTypeFilter, searchQuery]);

  // Modals for inline creation
  const [showProductModal, setShowProductModal] = useState(false);
  const [showPartnerModal, setShowPartnerModal] = useState(false);
  
  // Product Form State
  const [prodCode, setProdCode] = useState('');
  const [prodBarcode, setProdBarcode] = useState('');
  const [prodNameAr, setProdNameAr] = useState('');
  const [prodNameEn, setProdNameEn] = useState('');
  const [prodBaseUnit, setProdBaseUnit] = useState('حبة / Pcs');
  const [prodCost, setProdCost] = useState('0');
  const [prodRetail, setProdRetail] = useState('0');
  const [prodWholesale, setProdWholesale] = useState('0');
  const [prodOpeningStock, setProdOpeningStock] = useState('0');
  const [prodPurchaseUnit, setProdPurchaseUnit] = useState('كرتونة / Carton');
  const [prodSalesUnit, setProdSalesUnit] = useState('حبة / Pcs');
  const [prodConversionFactor, setProdConversionFactor] = useState('24');
  const [prodPurchaseCartonPrice, setProdPurchaseCartonPrice] = useState('0');
  const [prodSaleCartonPrice, setProdSaleCartonPrice] = useState('0');
  const [prodDefaultPurchaseUnit, setProdDefaultPurchaseUnit] = useState('piece');
  const [prodDefaultSaleUnit, setProdDefaultSaleUnit] = useState('piece');

  // Edit Product Modal State
  const [showEditProductModal, setShowEditProductModal] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);

  // Partner Form State
  const [partCode, setPartCode] = useState('');
  const [partName, setPartName] = useState('');
  const [partPhone, setPartPhone] = useState('');
  const [partAddress, setPartAddress] = useState('');
  const [partLimit, setPartLimit] = useState('100000');

  // Edit Partner Modal State
  const [showEditPartnerModal, setShowEditPartnerModal] = useState(false);
  const [editingPartnerId, setEditingPartnerId] = useState<number | null>(null);

  // Product Traceability / Stock Card States
  const [showMovementModal, setShowMovementModal] = useState(false);
  const [traceProductId, setTraceProductId] = useState<number | null>(null);
  const [traceData, setTraceData] = useState<any>(null);
  const [loadingTrace, setLoadingTrace] = useState(false);

  const [filterType, setFilterType] = useState<string>('All');
  const [filterStartDate, setFilterStartDate] = useState<string>('');
  const [filterEndDate, setFilterEndDate] = useState<string>('');
  const [filterPartner, setFilterPartner] = useState<string>('');
  
  const [selectedMovementDoc, setSelectedMovementDoc] = useState<any>(null);
  const [showDocModal, setShowDocModal] = useState(false);
  const [docType, setDocType] = useState<string | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);

  // Invoice Details Modal States
  const [selectedInvoiceNo, setSelectedInvoiceNo] = useState<string | null>(null);
  const [selectedInvoiceType, setSelectedInvoiceType] = useState<'Sales' | 'Purchase' | null>(null);
  const [showInvoiceDetailsModal, setShowInvoiceDetailsModal] = useState(false);

  // Edit Invoice States
  const [editInvoiceNo, setEditInvoiceNo] = useState<string | undefined>(undefined);
  const [editInvoiceType, setEditInvoiceType] = useState<'Sales' | 'Purchase' | undefined>(undefined);
  const [invoiceInitialType, setInvoiceInitialType] = useState<'Sales' | 'Purchase'>('Sales');

  // Journal Prefilled State
  const [selectedJournalId, setSelectedJournalId] = useState<string | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);

  const handleOpenTraceability = async (productId: number) => {
    setTraceProductId(productId);
    setTraceData(null);
    setShowMovementModal(true);
    setLoadingTrace(true);

    try {
      const res = await fetch(`/api/products/movements?productId=${productId}`);
      if (res.ok) {
        const data = await res.json();
        setTraceData(data);
      } else {
        showToast(locale === 'ar' ? 'فشل تحميل سجل حركة الصنف' : 'Failed to load stock movements.', 'error');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingTrace(false);
    }
  };

  const handleOpenSourceDoc = async (refNo: string, movementType: string) => {
    setSelectedMovementDoc(null);
    setDocType(null);
    setLoadingDoc(true);
    setShowDocModal(true);

    try {
      if (movementType === 'Sale') {
        setDocType('Sale');
        const res = await fetch(`/api/invoices/sales?invoiceNo=${refNo}`);
        if (res.ok) {
          const data = await res.json();
          setSelectedMovementDoc(data);
        }
      } else if (movementType === 'Purchase') {
        setDocType('Purchase');
        const res = await fetch(`/api/invoices/purchase?invoiceNo=${refNo}`);
        if (res.ok) {
          const data = await res.json();
          setSelectedMovementDoc(data);
        }
      } else if (movementType === 'Inventory Loss' || movementType.includes('Loss') || refNo.startsWith('WST-')) {
        setDocType('Waste');
        const wasteId = refNo.replace('WST-', '');
        const res = await fetch(`/api/waste?id=${wasteId}`);
        if (res.ok) {
          const data = await res.json();
          setSelectedMovementDoc(data.wasteTransaction);
        }
      } else {
        setDocType('Other');
        setSelectedMovementDoc({ refNo, movementType });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingDoc(false);
    }
  };

  const handleEditInvoice = (invoiceNo: string, type: 'Sales' | 'Purchase') => {
    setEditInvoiceNo(invoiceNo);
    setEditInvoiceType(type);
    startTransition(() => {
      setActiveTab('invoices');
    });
    setShowInvoiceDetailsModal(false);
  };

  const handleCancelEditInvoice = () => {
    setEditInvoiceNo(undefined);
    setEditInvoiceType(undefined);
    startTransition(() => {
      setActiveTab('sales_register');
    });
  };

  // Run once at mount: check session and sync theme
  useEffect(() => {
    initialLoadRef.current = registerLoadingTask('initial-load');
    checkSession();
    refreshTheme();

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowProductModal(false);
        setShowEditProductModal(false);
        setShowPartnerModal(false);
        setShowEditPartnerModal(false);
        setShowMovementModal(false);
        setShowDocModal(false);
        setShowInvoiceDetailsModal(false);
        setShowNotificationDropdown(false);
        setShowMobileSidebar(false);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync active tab and traceability modal to URL query params
  useEffect(() => {
    if (!isMounted) return; // Prevent overwriting URL query parameters on initial mount

    const params = new URLSearchParams(window.location.search);
    let changed = false;

    if (params.get('tab') !== activeTab) {
      params.set('tab', activeTab);
      changed = true;
    }

    if (showMovementModal && traceProductId) {
      if (params.get('productId') !== String(traceProductId)) {
        params.set('productId', String(traceProductId));
        changed = true;
      }
    } else {
      if (params.has('productId')) {
        params.delete('productId');
        changed = true;
      }
    }

    if (changed) {
      const newUrl = `?${params.toString()}`;
      window.history.pushState({ tab: activeTab }, '', newUrl);
    }
  }, [activeTab, showMovementModal, traceProductId, isMounted]);

  const fetchTraceData = async (productId: number) => {
    setLoadingTrace(true);
    try {
      const res = await fetch(`/api/products/movements?productId=${productId}`);
      if (res.ok) {
        const data = await res.json();
        setTraceData(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingTrace(false);
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab') || 'dashboard';
      startTransition(() => {
        setActiveTab(tab);
        if (tab.startsWith('settings_')) {
          setSettingsSubTab(tab.replace('settings_', ''));
        }
      });

      const prodId = params.get('productId');
      if (prodId) {
        setTraceProductId(Number(prodId));
        setShowMovementModal(true);
        fetchTraceData(Number(prodId));
      } else {
        setShowMovementModal(false);
        setTraceProductId(null);
        setTraceData(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    
    // Initial parse on load
    const params = new URLSearchParams(window.location.search);
    const initialTab = params.get('tab');
    if (initialTab) {
      setActiveTab(initialTab);
      if (initialTab.startsWith('settings_')) {
        setSettingsSubTab(initialTab.replace('settings_', ''));
      }
    }
    const prodId = params.get('productId');
    if (prodId) {
      setTraceProductId(Number(prodId));
      setShowMovementModal(true);
      fetchTraceData(Number(prodId));
    }

    setIsMounted(true);

    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  useEffect(() => {
    const activeEl = desktopRefs.current[activeTab];
    if (activeEl) {
      const container = activeEl.closest('.sidebar-links-container');
      if (container) {
        let top = 0;
        let el: HTMLElement | null = activeEl;
        while (el && el !== container) {
          top += el.offsetTop;
          el = el.offsetParent as HTMLElement | null;
        }
        setDesktopIndicatorStyle({
          transform: `translateY(${top}px)`,
          height: `${activeEl.offsetHeight}px`,
          opacity: 1,
        });
      }
    } else {
      setDesktopIndicatorStyle({ opacity: 0 });
    }
  }, [activeTab, isMounted]);

  useEffect(() => {
    if (showMobileSidebar) {
      const timer = setTimeout(() => {
        const activeEl = mobileRefs.current[activeTab];
        if (activeEl) {
          const container = activeEl.closest('.sidebar-links-container');
          if (container) {
            let top = 0;
            let el: HTMLElement | null = activeEl;
            while (el && el !== container) {
              top += el.offsetTop;
              el = el.offsetParent as HTMLElement | null;
            }
            setMobileIndicatorStyle({
              transform: `translateY(${top}px)`,
              height: `${activeEl.offsetHeight}px`,
              opacity: 1,
            });
          }
        }
      }, 100);
      return () => clearTimeout(timer);
    } else {
      setMobileIndicatorStyle({ opacity: 0 });
    }
  }, [activeTab, showMobileSidebar]);

  useEffect(() => {
    if (activeTab === 'products') fetchProducts(true);
  }, [activeTab, productPage, searchQuery]);

  useEffect(() => {
    if (activeTab === 'partners' || activeTab === 'partners_customers' || activeTab === 'partners_suppliers') fetchPartners(true);
  }, [activeTab, partnerTypeFilter, partnerPage, searchQuery]);

  const fetchNotifications = async () => {
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
      }
    } catch (err) {
      console.error('Error fetching notifications:', err);
    }
  };

  const handleNotificationClick = async (notif: any) => {
    try {
      await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'read', id: notif.id })
      });
      fetchNotifications();
    } catch (err) {
      console.error('Error marking notification as read:', err);
    }

    setShowNotificationDropdown(false);

    const module = notif.target_module;
    const targetId = notif.target_id;
    const url = notif.target_url;

    if (module === 'products') {
      startTransition(() => {
        setActiveTab('products');
      });
      if (targetId) {
        handleOpenTraceability(Number(targetId));
      }
    } else if (module === 'invoices') {
      const params = new URLSearchParams(url.includes('?') ? url.substring(url.indexOf('?')) : '');
      const type = params.get('type') || 'Sales';
      const invNo = params.get('invoiceNo') || targetId;

      setSelectedInvoiceNo(invNo);
      setSelectedInvoiceType(type as 'Sales' | 'Purchase');
      setShowInvoiceDetailsModal(true);
    } else if (module === 'partners') {
      startTransition(() => {
        setActiveTab('partners');
      });
      const params = new URLSearchParams(url.includes('?') ? url.substring(url.indexOf('?')) : '');
      const partnerType = params.get('type') || 'customer';
      setPartnerTypeFilter(partnerType as 'customer' | 'supplier');
      if (targetId) {
        setSearchQuery(targetId);
      }
    } else if (module === 'settings' || notif.type === 'Backup Warning' || notif.type === 'Deleted Record') {
      startTransition(() => {
        setActiveTab('settings');
      });
      let subTab = 'general';
      if (url.includes('tab=backups') || notif.type === 'Backup Warning') subTab = 'backups';
      if (url.includes('tab=recycle-bin') || notif.type === 'Deleted Record') subTab = 'recycle-bin';
      
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('switch-settings-subtab', { detail: { subTab } }));
      }, 100);
    } else if (module === 'journals') {
      startTransition(() => {
        setActiveTab('journals');
      });
      if (targetId) {
        setSelectedJournalId(targetId);
      }
    } else if (module === 'waste') {
      startTransition(() => {
        setActiveTab('waste');
      });
    }
  };

  const checkSession = async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (!res.ok) {
        throw new Error('Unauthorized');
      }
      const data = await res.json();
      setUser(data.user);
      fetchNotifications();
    } catch {
      router.push('/login');
    } finally {
      setLoading(false);
      if (initialLoadRef.current) {
        initialLoadRef.current();
        initialLoadRef.current = null;
      }
    }
  };

  // Fetch notifications once when the user object is first set (after login),
  // then every 5 minutes in the background. NOT on every tab switch.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fetchNotificationsCallback = useCallback(() => {
    fetchNotifications();
  }, []);
  useEffect(() => {
    if (!user) return;
    fetchNotificationsCallback();
    const interval = setInterval(fetchNotificationsCallback, 5 * 60 * 1000); // every 5 minutes
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const hasPermission = (moduleName: string, action: 'view' | 'add' | 'edit' | 'delete' | 'print' | 'export'): boolean => {
    if (!user) return false;
    if (user.role === 'Administrator') return true;
    if (!user.permissions) return false;

    const colMap = {
      view: 'can_view',
      add: 'can_add',
      edit: 'can_edit',
      delete: 'can_delete',
      print: 'can_print',
      export: 'can_export',
    };
    const colName = colMap[action];
    
    // Check specific module
    const match = user.permissions.find(p => p.module_name === moduleName);
    if (match && match[colName] === 'Yes') return true;

    // Check wildcard
    const wildcard = user.permissions.find(p => p.module_name === '*');
    if (wildcard && wildcard[colName] === 'Yes') return true;

    return false;
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
    } catch (err) {
      console.error(err);
    }
  };

  const handleBarcodeScan = (barcode: string) => {
    const prod = itemsList.find(p => p.barcode === barcode);
    if (prod) {
      handleStartEditProduct(prod);
    } else {
      const confirmCreate = confirm(locale === 'ar' 
        ? `المنتج بالباركود ${barcode} غير مسجل. هل تريد إضافة منتج جديد بهذا الباركود؟` 
        : `Product with barcode ${barcode} not found. Create new product?`);
      if (confirmCreate) {
        setProdBarcode(barcode);
        setProdCode('P' + Math.floor(Math.random() * 9000 + 1000));
        setShowProductModal(true);
      }
    }
  };

  const fetchProducts = async (force = false) => {
    const resolve = registerLoadingTask('products');
    setLoadingProducts(true);
    try {
      const offset = (productPage - 1) * productPageSize;
      const res = await fetch(`/api/products?limit=${productPageSize}&offset=${offset}&search=${encodeURIComponent(searchQuery)}`);
      const data = await res.json();
      if (res.ok) {
        setItemsList(data.products || []);
        setProductTotal(data.totalCount || data.products?.length || 0);
        setHasLoadedProducts(true);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingProducts(false);
      resolve();
    }
  };

  const fetchPartners = async (force = false) => {
    const resolve = registerLoadingTask('partners');
    setLoadingPartners(true);
    try {
      const offset = (partnerPage - 1) * partnerPageSize;
      const endpoint = partnerTypeFilter === 'customer' ? '/api/partners/customers' : '/api/partners/suppliers';
      const res = await fetch(`${endpoint}?limit=${partnerPageSize}&offset=${offset}&search=${encodeURIComponent(searchQuery)}`);
      const data = await res.json();
      if (res.ok) {
        setPartnersList(partnerTypeFilter === 'customer' ? data.customers : data.suppliers);
        const count = data.totalCount || (partnerTypeFilter === 'customer' ? data.customers?.length : data.suppliers?.length) || 0;
        setPartnerTotal(count);
        setHasLoadedPartners(prev => ({ ...prev, [partnerTypeFilter]: true }));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingPartners(false);
      resolve();
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formSubmitting) return;
    setFormSubmitting(true);
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: prodCode,
          barcode: prodBarcode,
          nameAr: prodNameAr,
          nameEn: prodNameEn,
          baseUnit: prodBaseUnit,
          purchaseUnit: prodPurchaseUnit,
          salesUnit: prodSalesUnit,
          conversionFactor: Number(prodConversionFactor) || 1,
          purchasePrice: Number(prodCost),
          retailPrice: Number(prodRetail),
          wholesalePrice: Number(prodWholesale),
          openingStock: Number(prodOpeningStock),
          purchaseCartonPrice: Number(prodPurchaseCartonPrice),
          saleCartonPrice: Number(prodSaleCartonPrice),
          defaultPurchaseUnit: prodDefaultPurchaseUnit,
          defaultSaleUnit: prodDefaultSaleUnit
        })
      });
      if (res.ok) {
        // Reset and Reload
        setShowProductModal(false);
        setProdCode('');
        setProdBarcode('');
        setProdNameAr('');
        setProdNameEn('');
        setProdBaseUnit('حبة / Pcs');
        setProdPurchaseUnit('كرتونة / Carton');
        setProdSalesUnit('حبة / Pcs');
        setProdConversionFactor('24');
        setProdCost('0');
        setProdRetail('0');
        setProdWholesale('0');
        setProdOpeningStock('0');
        setProdPurchaseCartonPrice('0');
        setProdSaleCartonPrice('0');
        setProdDefaultPurchaseUnit('piece');
        setProdDefaultSaleUnit('piece');
        showToast(locale === 'ar' ? 'تمت إضافة المنتج بنجاح' : 'Product created successfully', 'success');
        await fetchProducts(true);
      } else {
        const d = await res.json();
        showToast(d.message || (locale === 'ar' ? 'حدث خطأ أثناء إضافة المنتج' : 'Error creating product'), 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error occurred', 'error');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleStartEditProduct = (p: any) => {
    setEditingProductId(p.id);
    setProdCode(p.code);
    setProdBarcode(p.barcode || '');
    setProdNameAr(p.name_ar);
    setProdNameEn(p.name_en);
    setProdCost(String(p.purchase_price));
    setProdRetail(String(p.retail_price));
    setProdWholesale(String(p.wholesale_price || 0));
    setProdOpeningStock(String(p.current_stock));
    setProdBaseUnit(p.base_unit || 'حبة / Pcs');
    setProdPurchaseUnit(p.purchase_unit || 'كرتونة / Carton');
    setProdSalesUnit(p.sales_unit || 'حبة / Pcs');
    setProdConversionFactor(String(p.conversion_factor || 1));
    setProdPurchaseCartonPrice(String(p.purchase_carton_price || 0));
    setProdSaleCartonPrice(String(p.sale_carton_price || 0));
    setProdDefaultPurchaseUnit(p.default_purchase_unit || 'piece');
    setProdDefaultSaleUnit(p.default_sale_unit || 'piece');
    setShowEditProductModal(true);
  };

  const handleEditProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProductId) return;
    if (formSubmitting) return;
    setFormSubmitting(true);
    try {
      const res = await fetch('/api/products', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingProductId,
          code: prodCode,
          barcode: prodBarcode,
          nameAr: prodNameAr,
          nameEn: prodNameEn,
          baseUnit: prodBaseUnit,
          purchaseUnit: prodPurchaseUnit,
          salesUnit: prodSalesUnit,
          conversionFactor: Number(prodConversionFactor) || 1,
          purchasePrice: Number(prodCost),
          retailPrice: Number(prodRetail),
          wholesalePrice: Number(prodWholesale),
          currentStock: Number(prodOpeningStock),
          purchaseCartonPrice: Number(prodPurchaseCartonPrice),
          saleCartonPrice: Number(prodSaleCartonPrice),
          defaultPurchaseUnit: prodDefaultPurchaseUnit,
          defaultSaleUnit: prodDefaultSaleUnit
        })
      });
      if (res.ok) {
        setShowEditProductModal(false);
        setEditingProductId(null);
        setProdCode('');
        setProdBarcode('');
        setProdNameAr('');
        setProdNameEn('');
        setProdBaseUnit('حبة / Pcs');
        setProdPurchaseUnit('كرتونة / Carton');
        setProdSalesUnit('حبة / Pcs');
        setProdConversionFactor('24');
        setProdCost('0');
        setProdRetail('0');
        setProdWholesale('0');
        setProdOpeningStock('0');
        setProdPurchaseCartonPrice('0');
        setProdSaleCartonPrice('0');
        setProdDefaultPurchaseUnit('piece');
        setProdDefaultSaleUnit('piece');
        showToast(locale === 'ar' ? 'تم تعديل المنتج بنجاح' : 'Product updated successfully', 'success');
        await fetchProducts(true);
      } else {
        const d = await res.json();
        showToast(d.message || (locale === 'ar' ? 'حدث خطأ أثناء تعديل المنتج' : 'Error updating product'), 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error occurred', 'error');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDeleteProduct = async (id: number) => {
    const confirmMsg = locale === 'ar' ? 'هل أنت متأكد من حذف هذا المنتج؟' : 'Are you sure you want to delete this product?';
    if (!confirm(confirmMsg)) return;
    if (formSubmitting) return;
    setFormSubmitting(true);
    try {
      const res = await fetch(`/api/products?id=${id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        showToast(locale === 'ar' ? 'تم حذف المنتج بنجاح' : 'Product deleted successfully', 'success');
        await fetchProducts(true);
      } else {
        const d = await res.json();
        showToast(d.message || (locale === 'ar' ? 'حدث خطأ أثناء حذف المنتج' : 'Error deleting product'), 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error occurred', 'error');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formSubmitting) return;
    setFormSubmitting(true);
    try {
      const endpoint = partnerTypeFilter === 'customer' ? '/api/partners/customers' : '/api/partners/suppliers';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: partCode,
          name: partName,
          phone: partPhone,
          address: partAddress,
          creditLimit: Number(partLimit)
        })
      });
      if (res.ok) {
        setShowPartnerModal(false);
        setPartCode('');
        setPartName('');
        setPartPhone('');
        setPartAddress('');
        showToast(
          partnerTypeFilter === 'customer'
            ? (locale === 'ar' ? 'تمت إضافة العميل بنجاح' : 'Customer created successfully')
            : (locale === 'ar' ? 'تمت إضافة المورد بنجاح' : 'Supplier created successfully'),
          'success'
        );
        await fetchPartners(true);
      } else {
        const d = await res.json();
        showToast(d.message || (locale === 'ar' ? 'حدث خطأ أثناء إضافة الحساب' : 'Error creating profile'), 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error occurred', 'error');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleStartEditPartner = (p: any) => {
    setEditingPartnerId(p.id);
    setPartCode(p.code);
    setPartName(p.name);
    setPartPhone(p.phone || '');
    setPartAddress(p.address || '');
    setPartLimit(String(p.credit_limit || 0));
    setShowEditPartnerModal(true);
  };

  const handleEditPartnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPartnerId) return;
    if (formSubmitting) return;
    setFormSubmitting(true);
    try {
      const endpoint = partnerTypeFilter === 'customer' ? '/api/partners/customers' : '/api/partners/suppliers';
      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingPartnerId,
          code: partCode,
          name: partName,
          phone: partPhone,
          address: partAddress,
          creditLimit: Number(partLimit)
        })
      });
      if (res.ok) {
        setShowEditPartnerModal(false);
        setEditingPartnerId(null);
        setPartCode('');
        setPartName('');
        setPartPhone('');
        setPartAddress('');
        setPartLimit('100000');
        showToast(
          partnerTypeFilter === 'customer'
            ? (locale === 'ar' ? 'تم تعديل بيانات العميل بنجاح' : 'Customer updated successfully')
            : (locale === 'ar' ? 'تم تعديل بيانات المورد بنجاح' : 'Supplier updated successfully'),
          'success'
        );
        await fetchPartners(true);
      } else {
        const d = await res.json();
        showToast(d.message || (locale === 'ar' ? 'حدث خطأ أثناء التعديل' : 'Error updating profile'), 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error occurred', 'error');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDeletePartner = async (id: number) => {
    const confirmMsg = locale === 'ar' ? 'هل أنت متأكد من حذف هذا الشريك التجاري؟' : 'Are you sure you want to delete this partner?';
    if (!confirm(confirmMsg)) return;
    if (formSubmitting) return;
    setFormSubmitting(true);
    try {
      const endpoint = partnerTypeFilter === 'customer' ? `/api/partners/customers?id=${id}` : `/api/partners/suppliers?id=${id}`;
      const res = await fetch(endpoint, {
        method: 'DELETE'
      });
      if (res.ok) {
        showToast(locale === 'ar' ? 'تم الحذف بنجاح' : 'Deleted successfully', 'success');
        await fetchPartners(true);
      } else {
        const d = await res.json();
        showToast(d.message || (locale === 'ar' ? 'حدث خطأ أثناء الحذف' : 'Error deleting profile'), 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error occurred', 'error');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleLinkClick = (tab: string) => {
    let targetTab = tab;
    if (tab === 'invoices_sales') {
      targetTab = 'invoices';
      setInvoiceInitialType('Sales');
    } else if (tab === 'invoices_purchase') {
      targetTab = 'invoices';
      setInvoiceInitialType('Purchase');
    } else if (tab === 'partners_customers') {
      targetTab = 'partners';
      setPartnerTypeFilter('customer');
    } else if (tab === 'partners_suppliers') {
      targetTab = 'partners';
      setPartnerTypeFilter('supplier');
    } else if (tab.startsWith('settings_')) {
      targetTab = 'settings';
      const sub = tab.replace('settings_', '');
      setSettingsSubTab(sub);
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('switch-settings-subtab', { detail: { subTab: sub } }));
      }, 50);
    }
    
    startTransition(() => {
      setActiveTab(tab);
    });
    addRecentTab(tab);
  };

  if (loading) {
    return null;
  }

  if (!user) return null;

  const getBreadcrumbCategory = (tab: string) => {
    if (tab === 'dashboard') return locale === 'ar' ? 'الرئيسية' : 'Overview';
    if (['invoices_sales', 'sales_register', 'partners_customers'].includes(tab)) return locale === 'ar' ? 'المبيعات' : 'Sales & Receivables';
    if (['invoices_purchase', 'purchase_register', 'partners_suppliers'].includes(tab)) return locale === 'ar' ? 'المشتريات' : 'Purchases & Payables';
    if (['accounts', 'opening-balances', 'journals', 'assets', 'reports'].includes(tab)) return locale === 'ar' ? 'المحاسبة والمالية' : 'Accounting & Finance';
    if (['treasurer', 'vouchers'].includes(tab)) return locale === 'ar' ? 'النقدية والبنوك' : 'Cash & Banking';
    if (['products', 'warehouses', 'waste'].includes(tab)) return locale === 'ar' ? 'المخازن والمستودعات' : 'Inventory & Warehouses';
    if (tab === 'manufacturing') return locale === 'ar' ? 'التصنيع والإنتاج' : 'Manufacturing';
    if (['cashier', 'tables'].includes(tab)) return locale === 'ar' ? 'نقاط البيع والمطعم' : 'POS & Restaurant';
    if (['employees', 'attendance-payroll', 'payroll'].includes(tab)) return locale === 'ar' ? 'الموظفون والرواتب' : 'Employees & Payroll';
    if (tab.startsWith('settings_') || tab === 'settings') return locale === 'ar' ? 'إدارة النظام' : 'Administration';
    return locale === 'ar' ? 'النظام' : 'System';
  };

  const getTabLabel = (tab: string) => {
    switch (tab) {
      case 'dashboard': return locale === 'ar' ? 'لوحة التحكم' : 'Dashboard';
      case 'accounts': return locale === 'ar' ? 'شجرة الحسابات' : 'Chart of Accounts';
      case 'opening-balances': return locale === 'ar' ? 'الأرصدة الافتتاحية' : 'Opening Balances';
      case 'journals': return locale === 'ar' ? 'القيود اليومية' : 'Journal Entries';
      case 'reports': return locale === 'ar' ? 'التقارير المالية' : 'Financial Reports';
      case 'assets': return locale === 'ar' ? 'الأصول الثابتة' : 'Fixed Assets';
      case 'vouchers': return locale === 'ar' ? 'سندات القبض والصرف' : 'Vouchers';
      case 'cashier': return locale === 'ar' ? 'واجهة الكاشير' : 'Cashier Interface';
      case 'tables': return locale === 'ar' ? 'طاولة الصالة' : 'Restaurant Tables';
      case 'manufacturing': return locale === 'ar' ? 'التصنيع والإنتاج' : 'Manufacturing';
      case 'treasurer': return locale === 'ar' ? 'حساب أمين الصندوق' : 'Treasurer Cashbox';
      case 'products': return locale === 'ar' ? 'المنتجات والمخزون' : 'Products & Stock';
      case 'waste': return locale === 'ar' ? 'التوالف والفاقد' : 'Waste & Damage Logs';
      case 'partners_customers': return locale === 'ar' ? 'دليل العملاء' : 'Customers Ledger';
      case 'partners_suppliers': return locale === 'ar' ? 'دليل الموردين' : 'Suppliers Ledger';
      case 'sales_register': return locale === 'ar' ? 'سجل المبيعات' : 'Sales Register';
      case 'purchase_register': return locale === 'ar' ? 'سجل المشتريات' : 'Purchase Register';
      case 'invoices_sales': return locale === 'ar' ? 'فاتورة مبيعات جديدة' : 'New Sales Invoice';
      case 'invoices_purchase': return locale === 'ar' ? 'فاتورة مشتريات جديدة' : 'New Purchase Invoice';
      case 'employees': return locale === 'ar' ? 'دليل الموظفين والسلف' : 'Employees & Advances';
      case 'attendance-payroll': return locale === 'ar' ? 'استيراد البصمة واحتساب الرواتب' : 'Attendance & Payroll';
      case 'payroll': return locale === 'ar' ? 'مسيرات الرواتب' : 'Payroll Runs';
      case 'warehouses': return locale === 'ar' ? 'المستودعات والفروع' : 'Warehouses & Branches';
      case 'settings_general': return locale === 'ar' ? 'الإعدادات العامة' : 'General Settings';
      case 'settings_users': return locale === 'ar' ? 'المستخدمين والصلاحيات' : 'Users & Permissions';
      case 'settings_backups': return locale === 'ar' ? 'أرشفة البيانات والنسخ الاحتياطي' : 'Backups & Restore';
      case 'settings_recycle_bin': return locale === 'ar' ? 'سلة المحذوفات' : 'Recycle Bin';
      case 'settings_audit_logs': return locale === 'ar' ? 'سجل العمليات والرقابة' : 'Audit Logs';
      case 'settings_print_logs': return locale === 'ar' ? 'سجل الطباعة والرقابة' : 'Print Logs';
      default: return tab;
    }
  };

  const getTabDescription = (tab: string) => {
    switch (tab) {
      case 'dashboard': return locale === 'ar' ? 'نظرة عامة على مؤشرات الأداء والتحليلات المالية للمؤسسة' : 'Overview of critical business performance indicators and financials';
      case 'accounts': return locale === 'ar' ? 'شجرة الحسابات ودليل الحسابات العام والأرصدة' : 'General ledger accounts tree and balances structure';
      case 'opening-balances': return locale === 'ar' ? 'تهيئة وإدخال الأرصدة الافتتاحية للحسابات' : 'Configure and post initial opening balances';
      case 'journals': return locale === 'ar' ? 'تسجيل القيود اليومية اليدوية وتدقيقها في الدفاتر' : 'Record and audit manual journal entries';
      case 'reports': return locale === 'ar' ? 'استعراض وعرض التقارير الختامية والميزانية العمومية' : 'Financial statements, trials balances, and business insights';
      case 'assets': return locale === 'ar' ? 'إدارة الأصول الثابتة وحساب إهلاك الأصول وجداول الاستهلاك' : 'Manage fixed assets, depreciations schedules, and asset transactions';
      case 'vouchers': return locale === 'ar' ? 'سندات القبض المالي وسندات الصرف والمدفوعات' : 'Receipt and payment vouchers for cash transactions';
      case 'cashier': return locale === 'ar' ? 'شاشة البيع المباشر ونقاط البيع السريعة' : 'Point of sale interface for checkout operations';
      case 'tables': return locale === 'ar' ? 'توزيع وإدارة طاولات صالة الطعام وتتبع الطلبات المفتوحة' : 'Restaurant tables layout design and orders tracking';
      case 'manufacturing': return locale === 'ar' ? 'إعداد فواتير التصنيع وتركيب المنتجات والمواد الخام' : 'Bills of materials (BOM) and production runs execution';
      case 'treasurer': return locale === 'ar' ? 'تتبع رصيد حركة أمين الصندوق المالي والخزائن' : 'Treasurer cash drawer balances and shift tracking';
      case 'products': return locale === 'ar' ? 'دليل الأصناف والمنتجات والأسعار وحركة المخازن' : 'Products catalog, prices, and stock movements history';
      case 'waste': return locale === 'ar' ? 'تسجيل التوالف وفواقد المخزون وتصفيات العجز' : 'Record expired or damaged inventory and waste logs';
      case 'partners_customers': return locale === 'ar' ? 'دليل إدارة العملاء وأرصدة الديون وحدود الائتمان' : 'Manage customers database, outstanding debts, and credit limits';
      case 'partners_suppliers': return locale === 'ar' ? 'دليل إدارة الموردين والمستحقات والالتزامات المالية' : 'Manage suppliers database, payables balance, and contact logs';
      case 'sales_register': return locale === 'ar' ? 'سجل تتبع فواتير المبيعات وحالة الدفع والتحصيل' : 'Audit list of sales invoices, payment status, and creators';
      case 'purchase_register': return locale === 'ar' ? 'سجل تتبع فواتير المشتريات والمدفوعات والمستوردات' : 'Audit list of purchase invoices and vendor balances';
      case 'invoices_sales': return locale === 'ar' ? 'تحرير فاتورة مبيعات جديدة للعملاء مع احتساب الضريبة' : 'Issue sales invoices, tax details, and print options';
      case 'invoices_purchase': return locale === 'ar' ? 'تحرير فاتورة مشتريات جديدة من الموردين وتسجيل المستودعات' : 'Record purchase invoices, stock receipts, and payment logs';
      case 'employees': return locale === 'ar' ? 'إدارة الموظفين والعهد والسلف الشخصية وتراكماتها' : 'Manage employees profile and advances balances';
      case 'attendance-payroll': return locale === 'ar' ? 'استيراد سجلات الحضور واحتساب الاستقطاعات والرواتب' : 'Import attendance logs and calculate monthly salaries';
      case 'payroll': return locale === 'ar' ? 'إصدار مسيرات الرواتب ودفع المستحقات الشهرية للموظفين' : 'Review payroll runs history and salaries payments';
      case 'warehouses': return locale === 'ar' ? 'إدارة الفروع والمستودعات وتوزيع كميات المخزون بينها' : 'Manage warehouses, branches, and stock distributions';
      case 'settings_general': return locale === 'ar' ? 'تهيئة إعدادات النظام وشعار الشركة والعملة والبادئات' : 'Configure system general options, logo, currency, and prefixes';
      case 'settings_users': return locale === 'ar' ? 'إدارة حسابات المستخدمين وصلاحياتهم الفردية' : 'Manage system users profiles and roles permissions';
      case 'settings_backups': return locale === 'ar' ? 'أرشفة البيانات والنسخ الاحتياطي اليدوي والتلقائي واستعادتها' : 'Execute database backups and restore procedures';
      case 'settings_recycle_bin': return locale === 'ar' ? 'استعراض السجلات المحذوفة واستعادتها أو إتلافها نهائياً' : 'Restore deleted transactions and audit soft deletes';
      case 'settings_audit_logs': return locale === 'ar' ? 'سجل الحركات والأحداث الأمنية والعمليات لمستخدمي النظام' : 'Security audit trail of user actions and operations';
      case 'settings_print_logs': return locale === 'ar' ? 'سجل تتبع عمليات طباعة الفواتير والمستندات والتقارير' : 'Audit logs of printed invoices and financial reports';
      default: return '';
    }
  };

  const renderNavLinks = (onItemClick?: () => void) => {
    const handleLinkClickInner = (tab: string) => {
      handleLinkClick(tab);
      if (onItemClick) onItemClick();
    };

    // Calculate flat array of visible tabs based on user role to determine logical neighbor positioning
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

    const hoveredIndex = hoveredTab ? visibleTabs.indexOf(hoveredTab) : -1;
    const neighborBefore = hoveredIndex > 0 ? visibleTabs[hoveredIndex - 1] : null;
    const neighborAfter = hoveredIndex >= 0 && hoveredIndex < visibleTabs.length - 1 ? visibleTabs[hoveredIndex + 1] : null;

    const getTabInfo = (tab: string) => {
      switch (tab) {
        case 'dashboard': return { icon: <LayoutDashboard size={18} />, label: t('dashboard') };
        case 'accounts': return { icon: <FolderTree size={18} />, label: t('chartOfAccounts') };
        case 'opening-balances': return { icon: <FileSpreadsheet size={18} />, label: locale === 'ar' ? 'الأرصدة الافتتاحية' : 'Opening Balances' };
        case 'journals': return { icon: <BookOpen size={18} />, label: t('journalEntries') };
        case 'reports': return { icon: <FileSpreadsheet size={18} />, label: locale === 'ar' ? 'التقارير المالية والتحليل' : 'Reports & Analytics' };
        case 'assets': return { icon: <Building2 size={18} />, label: locale === 'ar' ? 'الأصول الثابتة والاستهلاكات' : 'Fixed Assets' };
        case 'vouchers': return { icon: <Wallet size={18} />, label: locale === 'ar' ? 'سندات القبض والصرف' : 'Vouchers (Receipt/Payment)' };
        case 'cashier': return { icon: <CreditCard size={18} />, label: locale === 'ar' ? 'واجهة الكاشير' : 'Cashier Interface' };
        case 'tables': return { icon: <UtensilsCrossed size={18} className="text-amber-400" />, label: locale === 'ar' ? 'طاولات المطعم' : 'Restaurant Tables' };
        case 'manufacturing': return { icon: <Layers size={18} className="text-teal-400" />, label: locale === 'ar' ? 'التصنيع والإنتاج (BOM)' : 'Manufacturing (BOM)' };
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

    const renderNavLink = (tab: string, icon: React.ReactNode, label: string, showPinIcon = true) => {
      const isActive = activeTab === tab;
      const refs = onItemClick ? mobileRefs : desktopRefs;
      
      const isHovered = hoveredTab === tab;
      const isNeighborBefore = neighborBefore === tab;
      const isNeighborAfter = neighborAfter === tab;
      const isDimmed = hoveredTab !== null && !isHovered && !isNeighborBefore && !isNeighborAfter;

      let motionClass = '';
      if (hoveredTab !== null) {
        if (isHovered) motionClass = 'dock-hovered';
        else if (isNeighborBefore) motionClass = 'dock-neighbor-before';
        else if (isNeighborAfter) motionClass = 'dock-neighbor-after';
        else if (isDimmed) motionClass = 'dock-dimmed';
      }

      const isPinned = pinnedTabs.includes(tab);

      return (
        <a
          key={tab}
          href={`/?tab=${tab}`}
          ref={(el) => { refs.current[tab] = el; }}
          onMouseEnter={() => !onItemClick && setHoveredTab(tab)}
          onMouseLeave={() => !onItemClick && setHoveredTab(null)}
          title={sidebarCollapsed && !onItemClick ? label : undefined}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || (e.button && e.button === 1)) {
              return;
            }
            e.preventDefault();
            handleLinkClickInner(tab);
          }}
          className={`group sidebar-link w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-all cursor-pointer text-start z-10 font-sans focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-primary)] ${
            isActive ? 'text-[var(--color-primary)] font-semibold bg-[var(--color-primary-light)] border-l-2 border-[var(--color-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-bright)] hover:bg-[var(--bg-hover)]/40'
          }`}
        >
          <div className="flex items-center gap-3 truncate">
            {icon}
            {(!sidebarCollapsed || onItemClick) && <span className="truncate">{label}</span>}
          </div>
          
          {/* Small Favorite/Pin Icon */}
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

    const renderCategoryHeader = (catId: string, labelAr: string, labelEn: string, catTabs: string[]) => {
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
      return !collapsedCategories[catId] || sidebarCollapsed || !!onItemClick;
    };

    return (
      <div className="sidebar-links-container relative space-y-4">
        
        {/* Pinned Links Section */}
        {pinnedTabs.length > 0 && visibleTabs.some(t => pinnedTabs.includes(t)) && (
          <div className="space-y-1">
            {(!sidebarCollapsed || onItemClick) && (
              <span className="block text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider px-3 mb-1 text-start">
                {locale === 'ar' ? 'المفضلة' : 'Pinned'}
              </span>
            )}
            {pinnedTabs.map(tab => {
              if (!visibleTabs.includes(tab)) return null;
              const info = getTabInfo(tab);
              if (!info) return null;
              return renderNavLink(tab, info.icon, info.label, true);
            })}
          </div>
        )}

        {/* Recent Links Section */}
        {recentTabs.length > 0 && !sidebarCollapsed && (
          <div className="space-y-1">
            <span className="block text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider px-3 mb-1 text-start">
              {locale === 'ar' ? 'الأخيرة' : 'Recent'}
            </span>
            {recentTabs.map(tab => {
              if (!visibleTabs.includes(tab)) return null;
              const info = getTabInfo(tab);
              if (!info) return null;
              return renderNavLink(tab, info.icon, info.label, false);
            })}
          </div>
        )}

        {/* Divider */}
        {!sidebarCollapsed && <div className="border-t border-[var(--border-base)] opacity-30 my-2" />}

        {/* Main Navigation Tab Groups */}
        <div className="space-y-1.5">
          
          {/* Dashboard */}
          {renderCategoryHeader('overview', 'لوحة التحكم', 'Dashboard', ['dashboard'])}
          {isCategoryVisible('overview') && (
            <div className="space-y-0.5">
              {renderNavLink('dashboard', <LayoutDashboard size={18} />, t('dashboard'))}
            </div>
          )}

          {/* Sales & Receivables */}
          {renderCategoryHeader('sales', 'المبيعات والعملاء', 'Sales & Receivables', ['invoices_sales', 'sales_register', 'partners_customers'])}
          {isCategoryVisible('sales') && (
            <div className="space-y-0.5">
              {renderNavLink('invoices_sales', <Receipt size={18} />, locale === 'ar' ? 'فواتير المبيعات' : 'Sales Invoices')}
              {renderNavLink('sales_register', <FileSpreadsheet size={18} />, locale === 'ar' ? 'سجل المبيعات' : 'Sales Register')}
              {renderNavLink('partners_customers', <Users size={18} />, locale === 'ar' ? 'دليل العملاء' : 'Customers Ledger')}
            </div>
          )}

          {/* Purchases & Payables */}
          {renderCategoryHeader('purchases', 'المشتريات والموردين', 'Purchases & Payables', ['invoices_purchase', 'purchase_register', 'partners_suppliers'])}
          {isCategoryVisible('purchases') && (
            <div className="space-y-0.5">
              {renderNavLink('invoices_purchase', <Receipt size={18} />, locale === 'ar' ? 'فواتير المشتريات' : 'Purchase Invoices')}
              {renderNavLink('purchase_register', <FileSpreadsheet size={18} />, locale === 'ar' ? 'سجل المشتريات' : 'Purchase Register')}
              {renderNavLink('partners_suppliers', <Users size={18} />, locale === 'ar' ? 'دليل الموردين' : 'Suppliers Ledger')}
            </div>
          )}

          {/* Accounting & Finance */}
          {renderCategoryHeader('accounting', 'المحاسبة والمالية', 'Accounting & Finance', ['accounts', 'opening-balances', 'journals', 'assets', 'reports'])}
          {isCategoryVisible('accounting') && (
            <div className="space-y-0.5">
              {(user.role === 'Administrator' || user.role === 'Accountant' || user.role === 'Owner') && (
                <>
                  {renderNavLink('accounts', <FolderTree size={18} />, t('chartOfAccounts'))}
                  {renderNavLink('opening-balances', <FileSpreadsheet size={18} />, locale === 'ar' ? 'الأرصدة الافتتاحية' : 'Opening Balances')}
                  {renderNavLink('journals', <BookOpen size={18} />, t('journalEntries'))}
                  {renderNavLink('assets', <Building2 size={18} />, locale === 'ar' ? 'الأصول الثابتة' : 'Fixed Assets')}
                  {renderNavLink('reports', <FileSpreadsheet size={18} />, locale === 'ar' ? 'التقارير المالية' : 'Financial Reports')}
                </>
              )}
            </div>
          )}

          {/* Cash & Banking */}
          {renderCategoryHeader('banking', 'النقدية والبنوك', 'Cash & Banking', ['treasurer', 'vouchers'])}
          {isCategoryVisible('banking') && (
            <div className="space-y-0.5">
              {(user.role === 'Administrator' || user.role === 'Cashier' || user.role === 'Accountant' || user.role === 'Owner') && 
                renderNavLink('treasurer', <Wallet size={18} />, locale === 'ar' ? 'أمين الصندوق' : 'Treasurer Cashbox')
              }
              {(user.role === 'Administrator' || user.role === 'Accountant' || user.role === 'Owner') && 
                renderNavLink('vouchers', <Wallet size={18} />, locale === 'ar' ? 'سندات القبض والصرف' : 'Vouchers (Receipt/Payment)')
              }
            </div>
          )}

          {/* Inventory & Warehouses */}
          {renderCategoryHeader('inventory', 'المخازن والمستودعات', 'Inventory & Warehouses', ['products', 'warehouses', 'waste'])}
          {isCategoryVisible('inventory') && (
            <div className="space-y-0.5">
              {renderNavLink('products', <Package size={18} />, locale === 'ar' ? 'المنتجات والمخزون' : 'Products & Stock')}
              {(user.role === 'Administrator' || user.role === 'Accountant' || user.role === 'Owner' || user.role === 'Warehouse') && 
                renderNavLink('warehouses', <Building2 size={18} />, locale === 'ar' ? 'المستودعات والفروع' : 'Warehouses & Branches')
              }
              {(user.role === 'Administrator' || user.role === 'Warehouse') && 
                renderNavLink('waste', <Trash2 size={18} />, locale === 'ar' ? 'التوالف والفاقد' : 'Waste & Damage Logs')
              }
            </div>
          )}

          {/* Manufacturing */}
          {renderCategoryHeader('manufacturing', 'التصنيع والإنتاج', 'Manufacturing', ['manufacturing'])}
          {isCategoryVisible('manufacturing') && (
            <div className="space-y-0.5">
              {(user.role === 'Administrator' || user.role === 'Warehouse' || user.role === 'Accountant' || user.role === 'Owner') && 
                renderNavLink('manufacturing', <Layers size={18} className="text-teal-400" />, locale === 'ar' ? 'التصنيع والإنتاج (BOM)' : 'Manufacturing (BOM)')
              }
            </div>
          )}

          {/* POS & Restaurant */}
          {renderCategoryHeader('pos', 'نقاط البيع والمطعم', 'POS & Restaurant', ['cashier', 'tables'])}
          {isCategoryVisible('pos') && (
            <div className="space-y-0.5">
              {(user.role === 'Administrator' || user.role === 'Cashier' || user.role === 'Sales' || user.role === 'Accountant') && 
                renderNavLink('cashier', <CreditCard size={18} />, locale === 'ar' ? 'واجهة الكاشير' : 'Cashier Interface')
              }
              {(user.role === 'Administrator' || user.role === 'Cashier' || user.role === 'Sales' || user.role === 'Waiter' || user.role === 'Accountant' || user.role === 'Owner') && 
                renderNavLink('tables', <UtensilsCrossed size={18} className="text-amber-400" />, locale === 'ar' ? 'طاولات المطعم' : 'Restaurant Tables')
              }
            </div>
          )}

          {/* Employees & Payroll */}
          {renderCategoryHeader('hr', 'الموظفون والرواتب', 'Employees & Payroll', ['employees', 'attendance-payroll', 'payroll'])}
          {isCategoryVisible('hr') && (
            <div className="space-y-0.5">
              {(user.role === 'Administrator' || user.role === 'Accountant' || user.role === 'Owner' || user.role === 'Data Entry') && (
                <>
                  {renderNavLink('employees', <Users size={18} />, locale === 'ar' ? 'الموظفين والسلف' : 'Employees & Advances')}
                  {renderNavLink('attendance-payroll', <Calendar size={18} />, locale === 'ar' ? 'استيراد البصمة واحتساب الرواتب' : 'Attendance & Payroll')}
                  {renderNavLink('payroll', <CreditCard size={18} />, locale === 'ar' ? 'مسيرات الرواتب' : 'Payroll Runs')}
                </>
              )}
            </div>
          )}

          {/* Administration */}
          {renderCategoryHeader('admin', 'إدارة النظام', 'Administration', ['settings_users', 'settings_backups', 'settings_recycle_bin', 'settings_audit_logs', 'settings_print_logs'])}
          {isCategoryVisible('admin') && (
            <div className="space-y-0.5">
              {user.role === 'Administrator' && (
                <>
                  {renderNavLink('settings_users', <Users size={18} />, locale === 'ar' ? 'المستخدمين والصلاحيات' : 'Users & Permissions')}
                  {renderNavLink('settings_backups', <Database size={18} />, locale === 'ar' ? 'نسخ احتياطي واستعادة' : 'Backups & Restore')}
                  {renderNavLink('settings_recycle_bin', <Trash2 size={18} />, locale === 'ar' ? 'سلة المحذوفات' : 'Recycle Bin')}
                  {renderNavLink('settings_audit_logs', <HistoryIcon size={18} />, locale === 'ar' ? 'سجل العمليات' : 'Audit Logs')}
                  {renderNavLink('settings_print_logs', <PrinterIcon size={18} />, locale === 'ar' ? 'سجل الطباعة' : 'Print Logs')}
                </>
              )}
            </div>
          )}

          {/* Settings */}
          {renderCategoryHeader('settings_group', 'الإعدادات العامة', 'Settings', ['settings_general'])}
          {isCategoryVisible('settings_group') && (
            <div className="space-y-0.5">
              {user.role === 'Administrator' && renderNavLink('settings_general', <Settings size={18} />, locale === 'ar' ? 'الإعدادات العامة' : 'General Settings')}
            </div>
          )}

        </div>
      </div>
    );
  };

  // Filter lists based on search (now done server-side)
  const filteredProducts = itemsList;
  const filteredPartners = partnersList;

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

      {/* Mobile Sidebar Overlay Drawer */}
      {showMobileSidebar && (
        <div className="fixed inset-0 z-50 flex no-print md:hidden">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
            onClick={() => setShowMobileSidebar(false)}
          />
          {/* Drawer Content */}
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
                <X size={18} />
              </button>
            </div>

            {/* Navigation links */}
            <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
              {renderNavLinks(() => setShowMobileSidebar(false))}
            </nav>

            {/* Profile footer in drawer */}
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

            {/* Copyright Footer */}
            <div className="px-4 py-3 text-center text-[10px] text-[var(--text-muted)] border-t border-[var(--border-base)] bg-[var(--bg-base)]/50 select-none space-y-0.5">
              <p>{locale === 'ar' ? '© جميع الحقوق محفوظة' : '© All Rights Reserved'}</p>
              <p className="font-bold text-[var(--text-bright)]">{locale === 'ar' ? 'نظام البركة المحاسبي' : 'Al-Barakah Accounting System'}</p>
              <p className="text-[9px] text-[var(--text-muted)] opacity-60">{locale === 'ar' ? 'تطوير: شركة الرزاق الاستثمارية' : 'Developed by: Al-Razzaq Investment Company'}</p>
            </div>
          </aside>
        </div>
      )}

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

        {/* Sidebar Nav links */}
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto scrollbar-thin">
          {renderNavLinks()}
        </nav>

        {/* User Footer Profile */}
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

        {/* Copyright Footer */}
        {!sidebarCollapsed && (
          <div className="px-4 py-3.5 text-center text-[9px] text-[var(--text-muted)] border-t border-[var(--border-base)] bg-[var(--bg-base)]/50 select-none space-y-0.5 shrink-0 overflow-hidden">
            <p>{locale === 'ar' ? '© جميع الحقوق محفوظة' : '© All Rights Reserved'}</p>
            <p className="font-bold text-[var(--text-bright)]">{locale === 'ar' ? 'نظام البركة المحاسبي' : 'Al-Barakah Accounting System'}</p>
            <p className="text-[8px] text-[var(--text-muted)] opacity-60">{locale === 'ar' ? 'تطوير: شركة الرزاق الاستثمارية' : 'Developed by: Al-Razzaq Investment Company'}</p>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        {/* Top Header Bar */}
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

            <span className="text-sm font-bold text-[var(--color-primary)] bg-[var(--color-primary-light)] px-3 py-1 rounded-lg border border-[var(--color-primary)]/10 font-sans shadow-sm select-none">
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
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-[var(--text-muted)] hover:text-[var(--text-base)]"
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
                      <Plus size={14} className="text-emerald-400" />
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
                // Sun Icon (Light Mode switcher)
                <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m12.728 12.728l.707-.707M12 8a4 4 0 100 8 4 4 0 000-8z" />
                </svg>
              ) : (
                // Moon Icon (Dark Mode switcher)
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
                              <p className="text-[9px] text-[var(--text-muted)] opacity-60 mt-1 font-mono">{new Date(item.created_at).toLocaleTimeString()}</p>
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

        {/* Central Workspace Tab Router */}
        <div key={activeTab} className="flex-1 p-6 overflow-y-auto scrollbar animate-pageTransition relative">
          {/* Unified Breadcrumbs & Page Header */}
          <div className="mb-6 border-b border-[var(--border-base)] pb-5 no-print">
            <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)] font-mono uppercase tracking-wider mb-2">
              <span>{locale === 'ar' ? 'الرئيسية' : 'Home'}</span>
              <span className="text-[var(--text-muted)]/50">/</span>
              <span>{getBreadcrumbCategory(activeTab)}</span>
              <span className="text-[var(--text-muted)]/50">/</span>
              <span className="text-[var(--color-primary)] font-semibold">{getTabLabel(activeTab)}</span>
            </div>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-extrabold text-[var(--text-bright)] tracking-tight font-sans">
                  {getTabLabel(activeTab)}
                </h1>
                <p className="text-[11px] text-[var(--text-muted)] mt-1 max-w-2xl font-sans">
                  {getTabDescription(activeTab)}
                </p>
              </div>
            </div>
          </div>
          {isLoading && variant === 'content' && (
            <LoadingOverlay variant="content" isVisible={true} />
          )}
          <div style={{ display: isLoading && variant === 'content' ? 'none' : 'block' }}>
            {activeTab === 'dashboard' && <DashboardKPIs />}
          {activeTab === 'accounts' && <AccountsTree onViewLedger={(code) => { setLedgerAccountCode(code); setActiveTab('reports'); }} />}
          {activeTab === 'journals' && <JournalEntry />}
          {(activeTab === 'invoices' || activeTab === 'invoices_sales' || activeTab === 'invoices_purchase') && (
            <InvoiceForm 
              initialType={activeTab === 'invoices_purchase' ? 'Purchase' : (activeTab === 'invoices_sales' ? 'Sales' : invoiceInitialType)} 
              editInvoiceNo={editInvoiceNo} 
              editInvoiceType={editInvoiceType} 
              onCancelEdit={handleCancelEditInvoice} 
            />
          )}
          {activeTab === 'vouchers' && <CashVouchers />}
          {activeTab === 'reports' && <ReportsCenter prefilledAccountCode={ledgerAccountCode} clearPrefilled={() => setLedgerAccountCode('')} />}
          {activeTab === 'opening-balances' && <OpeningBalancesSetup />}
          {(activeTab === 'settings' || activeTab.startsWith('settings_')) && <SettingsPanel initialSubTab={settingsSubTab} />}
          {activeTab === 'warehouses' && <WarehousesManager />}
          {activeTab === 'employees' && <EmployeesManager />}
          {activeTab === 'payroll' && <PayrollManager />}
          {activeTab === 'waste' && <WasteManager />}
          {activeTab === 'assets' && <AssetsManager />}
          {activeTab === 'cashier' && <CashierDashboard />}
          {activeTab === 'treasurer' && <TreasurerDashboard />}
          {activeTab === 'sales_register' && <SalesRegister initialType="Sales" />}
          {activeTab === 'purchase_register' && <SalesRegister initialType="Purchase" />}
          {activeTab === 'manufacturing' && <ManufacturingManager />}
          {activeTab === 'tables' && <TablesManager />}
          {activeTab === 'attendance-payroll' && <AttendancePayroll />}

          {/* Inlined Product Management directory tab */}
          {activeTab === 'products' && (
            loadingProducts ? (
              <DirectorySkeleton />
            ) : (
              <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start">
              <div className="flex items-center justify-between border-b border-[var(--border-base)] pb-4">
                <div>
                  <h2 className="text-xl font-bold text-[var(--text-bright)]">{locale === 'ar' ? 'دليل إدارة المنتجات والأصناف' : 'Products Stock Directory'}</h2>
                  <p className="text-xs text-[var(--text-muted)] mt-1">{locale === 'ar' ? 'إضافة المنتجات والباركود وتسعير الشراء والبيع والتحقق من الكميات المتوفرة' : 'Manage safety stock limits, barcodes, cost prices, and wholesale levels'}</p>
                </div>
                {hasPermission('Products', 'add') && (
                  <button
                    onClick={() => setShowProductModal(true)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer"
                  >
                    <Plus size={16} />
                    <span>{locale === 'ar' ? 'إضافة منتج جديد' : 'Add New Item'}</span>
                  </button>
                )}
              </div>

              {/* Barcode Scanner */}
              <div className="mb-4">
                <BarcodeScanner onScan={handleBarcodeScan} />
              </div>

              {/* Search */}
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
                  <Search size={18} />
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={locale === 'ar' ? 'البحث برمز المنتج أو اسم الصنف...' : 'Search by code or barcode...'}
                  className="w-full pl-10 pr-4 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                />
              </div>

              {/* List */}
              <div className="border border-[var(--border-base)] rounded-lg overflow-x-auto bg-[var(--bg-base)]">
                <table className="w-full text-sm">
                  <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 px-3 text-start">{locale === 'ar' ? 'رمز المنتج' : 'Code'}</th>
                      <th className="py-2 px-3 text-start">{locale === 'ar' ? 'الباركود' : 'Barcode'}</th>
                      <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم الصنف' : 'Item Name'}</th>
                      <th className="py-2 px-3 text-start w-32">{locale === 'ar' ? 'الوحدة والتحويل' : 'Unit & Conversion'}</th>
                      <th className="py-2 px-3 text-start w-24">{locale === 'ar' ? 'سعر التكلفة' : 'Cost Price'}</th>
                      <th className="py-2 px-3 text-start w-24">{locale === 'ar' ? 'سعر البيع' : 'Retail Price'}</th>
                      <th className="py-2 px-3 text-start w-20">{locale === 'ar' ? 'المخزون' : 'Stock'}</th>
                      <th className="py-2 px-3 text-center w-36">{locale === 'ar' ? 'العمليات' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#21262d]">
                    {filteredProducts.map(p => (
                      <tr key={p.id} className="hover:bg-[var(--bg-surface)]/30 transition-all font-mono text-xs">
                        <td className="p-3 text-start font-bold text-teal-400">
                          <button
                            onClick={() => handleOpenTraceability(p.id)}
                            className="hover:underline text-teal-400 font-bold focus:outline-none cursor-pointer text-start"
                          >
                            {p.code}
                          </button>
                        </td>
                        <td className="p-3 text-start text-[var(--text-muted)]">{p.barcode || '-'}</td>
                        <td className="p-3 text-start text-[var(--text-bright)] font-sans font-medium text-sm text-start">
                          <button
                            onClick={() => handleOpenTraceability(p.id)}
                            className="hover:underline text-[var(--text-bright)] font-semibold focus:outline-none cursor-pointer text-start"
                          >
                            {locale === 'ar' ? p.name_ar : p.name_en}
                          </button>
                        </td>
                        <td className="p-3 text-start text-[var(--text-muted)] font-sans">
                          {p.base_unit} ({p.conversion_factor || 1} {p.purchase_unit})
                        </td>
                        <td className="p-3 text-start">{Number(p.purchase_price).toFixed(2)} ₪</td>
                        <td className="p-3 text-start">{Number(p.retail_price).toFixed(2)} ₪</td>
                        <td className="p-3 text-start font-bold text-teal-400">{p.current_stock}</td>
                        <td className="p-3 text-center flex items-center justify-center gap-2">
                          {hasPermission('Products', 'edit') && (
                            <button
                              onClick={() => handleStartEditProduct(p)}
                              className="px-2.5 py-1 rounded bg-teal-400/10 hover:bg-teal-400/20 text-teal-400 text-xs transition-all cursor-pointer font-sans"
                            >
                              {locale === 'ar' ? 'تعديل' : 'Edit'}
                            </button>
                          )}
                          {hasPermission('Products', 'delete') && (
                            <button
                              onClick={() => handleDeleteProduct(p.id)}
                              className="px-2.5 py-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs transition-all cursor-pointer font-sans"
                            >
                              {locale === 'ar' ? 'حذف' : 'Delete'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              <div className="flex items-center justify-between pt-4 border-t border-[var(--border-base)] text-xs text-[var(--text-muted)]">
                <div>
                  {locale === 'ar' ? (
                    <span>عرض {itemsList.length} من {productTotal} أصناف</span>
                  ) : (
                    <span>Showing {itemsList.length} of {productTotal} items</span>
                  )}
                </div>
                <div className="flex gap-2 font-sans">
                  <button
                    type="button"
                    disabled={productPage === 1 || loadingProducts}
                    onClick={() => setProductPage(p => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded border border-[var(--border-base)] hover:bg-[var(--bg-hover)] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer font-semibold text-[var(--text-base)]"
                  >
                    {locale === 'ar' ? 'السابق' : 'Previous'}
                  </button>
                  <span className="flex items-center px-3 font-mono">
                    {productPage} / {Math.ceil(productTotal / productPageSize) || 1}
                  </span>
                  <button
                    type="button"
                    disabled={productPage >= Math.ceil(productTotal / productPageSize) || loadingProducts}
                    onClick={() => setProductPage(p => p + 1)}
                    className="px-3 py-1.5 rounded border border-[var(--border-base)] hover:bg-[var(--bg-hover)] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer font-semibold text-[var(--text-base)]"
                  >
                    {locale === 'ar' ? 'التالي' : 'Next'}
                  </button>
                </div>
              </div>

              {/* Inline Add Product Modal */}
              {showProductModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                  <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-scaleIn">
                    <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
                      <h3 className="text-md font-bold text-[var(--text-bright)]">
                        {locale === 'ar' ? 'إضافة منتج / صنف جديد للمستودع' : 'Add New Product item'}
                      </h3>
                      <button onClick={() => setShowProductModal(false)} className="text-[var(--text-muted)] text-xl">&times;</button>
                    </div>
                    <form onSubmit={handleCreateProduct} className="p-6 space-y-4 text-start">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'رمز الصنف' : 'Product Code'} <span className="text-rose-500">*</span></label>
                          <input type="text" autoFocus required value={prodCode} onChange={(e) => setProdCode(e.target.value)} placeholder="e.g. P1004" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الباركود' : 'Barcode'}</label>
                          <input type="text" value={prodBarcode} onChange={(e) => setProdBarcode(e.target.value)} placeholder="622..." className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'اسم الصنف (عربي)' : 'Name (Arabic)'} <span className="text-rose-500">*</span></label>
                          <input type="text" required value={prodNameAr} onChange={(e) => setProdNameAr(e.target.value)} placeholder="حلاوة طحينية" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'اسم الصنف (إنجليزي)' : 'Name (English)'} <span className="text-rose-500">*</span></label>
                          <input type="text" required value={prodNameEn} onChange={(e) => setProdNameEn(e.target.value)} placeholder="Halawa" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الوحدة الأساسية (الحبة)' : 'Base Unit (Piece)'}</label>
                          <input type="text" required value={prodBaseUnit} onChange={(e) => setProdBaseUnit(e.target.value)} placeholder="حبة / Pcs" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'وحدة الشراء (الكرتونة)' : 'Purchase Unit (Carton)'}</label>
                          <input type="text" required value={prodPurchaseUnit} onChange={(e) => setProdPurchaseUnit(e.target.value)} placeholder="كرتونة / Carton" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'وحدة البيع الافتراضية' : 'Sales Unit'}</label>
                          <input type="text" required value={prodSalesUnit} onChange={(e) => setProdSalesUnit(e.target.value)} placeholder="حبة / Pcs" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'عدد القطع بالكرتونة' : 'Pieces per Carton'}</label>
                          <input type="number" required value={prodConversionFactor} onChange={(e) => setProdConversionFactor(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'رصيد أول المدة (حبة)' : 'Opening Qty (Pcs)'}</label>
                          <input type="number" required value={prodOpeningStock} onChange={(e) => setProdOpeningStock(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سعر شراء الكرتونة' : 'Purchase Carton Price'}</label>
                          <input type="number" required value={prodPurchaseCartonPrice} onChange={(e) => setProdPurchaseCartonPrice(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سعر بيع الكرتونة' : 'Sale Carton Price'}</label>
                          <input type="number" required value={prodSaleCartonPrice} onChange={(e) => setProdSaleCartonPrice(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono" />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سعر تكلفة القطعة المفردة' : 'Cost per Single Piece'}</label>
                          <input type="number" required value={prodCost} onChange={(e) => setProdCost(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سعر بيع القطعة (تجزئة)' : 'Retail Price per Piece'}</label>
                          <input type="number" required value={prodRetail} onChange={(e) => setProdRetail(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سعر بيع الجملة' : 'Wholesale Price per Piece'}</label>
                          <input type="number" required value={prodWholesale} onChange={(e) => setProdWholesale(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'وحدة الشراء الافتراضية' : 'Default Purchase Unit'}</label>
                          <select value={prodDefaultPurchaseUnit} onChange={(e) => setProdDefaultPurchaseUnit(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                            <option value="piece">{locale === 'ar' ? 'قطعة / Piece' : 'Piece'}</option>
                            <option value="carton">{locale === 'ar' ? 'كرتونة / Carton' : 'Carton'}</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'وحدة البيع الافتراضية' : 'Default Sale Unit'}</label>
                          <select value={prodDefaultSaleUnit} onChange={(e) => setProdDefaultSaleUnit(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                            <option value="piece">{locale === 'ar' ? 'قطعة / Piece' : 'Piece'}</option>
                            <option value="carton">{locale === 'ar' ? 'كرتونة / Carton' : 'Carton'}</option>
                          </select>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-[var(--border-base)] flex justify-end gap-3">
                        <button type="button" disabled={formSubmitting} onClick={() => setShowProductModal(false)} className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-sm text-[var(--text-muted)] disabled:opacity-50">{t('cancel')}</button>
                        <button type="submit" disabled={formSubmitting} className="px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold disabled:opacity-50 flex items-center gap-2">
                          {formSubmitting ? t('loading') : t('save')}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* Inline Edit Product Modal */}
              {showEditProductModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                  <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-scaleIn">
                    <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
                      <h3 className="text-md font-bold text-[var(--text-bright)]">
                        {locale === 'ar' ? 'تعديل المنتج / الصنف' : 'Edit Product item'}
                      </h3>
                      <button onClick={() => { setShowEditProductModal(false); setEditingProductId(null); }} className="text-[var(--text-muted)] text-xl">&times;</button>
                    </div>
                    <form onSubmit={handleEditProductSubmit} className="p-6 space-y-4 text-start">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'رمز الصنف' : 'Product Code'} <span className="text-rose-500">*</span></label>
                          <input type="text" autoFocus required value={prodCode} onChange={(e) => setProdCode(e.target.value)} placeholder="e.g. P1004" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الباركود' : 'Barcode'}</label>
                          <input type="text" value={prodBarcode} onChange={(e) => setProdBarcode(e.target.value)} placeholder="622..." className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'اسم الصنف (عربي)' : 'Name (Arabic)'}</label>
                          <input type="text" required value={prodNameAr} onChange={(e) => setProdNameAr(e.target.value)} placeholder="حلاوة طحينية" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'اسم الصنف (إنجليزي)' : 'Name (English)'}</label>
                          <input type="text" required value={prodNameEn} onChange={(e) => setProdNameEn(e.target.value)} placeholder="Halawa" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الوحدة الأساسية (الحبة)' : 'Base Unit (Piece)'}</label>
                          <input type="text" required value={prodBaseUnit} onChange={(e) => setProdBaseUnit(e.target.value)} placeholder="حبة / Pcs" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'وحدة الشراء (الكرتونة)' : 'Purchase Unit (Carton)'}</label>
                          <input type="text" required value={prodPurchaseUnit} onChange={(e) => setProdPurchaseUnit(e.target.value)} placeholder="كرتونة / Carton" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'وحدة البيع الافتراضية' : 'Sales Unit'}</label>
                          <input type="text" required value={prodSalesUnit} onChange={(e) => setProdSalesUnit(e.target.value)} placeholder="حبة / Pcs" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'عدد القطع بالكرتونة' : 'Pieces per Carton'}</label>
                          <input type="number" required value={prodConversionFactor} onChange={(e) => setProdConversionFactor(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الكمية المتوفرة (حبة)' : 'Current Stock (Pcs)'}</label>
                          <input type="number" required value={prodOpeningStock} onChange={(e) => setProdOpeningStock(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سعر شراء الكرتونة' : 'Purchase Carton Price'}</label>
                          <input type="number" required value={prodPurchaseCartonPrice} onChange={(e) => setProdPurchaseCartonPrice(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سعر بيع الكرتونة' : 'Sale Carton Price'}</label>
                          <input type="number" required value={prodSaleCartonPrice} onChange={(e) => setProdSaleCartonPrice(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono" />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سعر تكلفة القطعة المفردة' : 'Cost per Single Piece'}</label>
                          <input type="number" required value={prodCost} onChange={(e) => setProdCost(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سعر بيع القطعة (تجزئة)' : 'Retail Price per Piece'}</label>
                          <input type="number" required value={prodRetail} onChange={(e) => setProdRetail(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سعر بيع الجملة' : 'Wholesale Price per Piece'}</label>
                          <input type="number" required value={prodWholesale} onChange={(e) => setProdWholesale(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'وحدة الشراء الافتراضية' : 'Default Purchase Unit'}</label>
                          <select value={prodDefaultPurchaseUnit} onChange={(e) => setProdDefaultPurchaseUnit(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                            <option value="piece">{locale === 'ar' ? 'قطعة / Piece' : 'Piece'}</option>
                            <option value="carton">{locale === 'ar' ? 'كرتونة / Carton' : 'Carton'}</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'وحدة البيع الافتراضية' : 'Default Sale Unit'}</label>
                          <select value={prodDefaultSaleUnit} onChange={(e) => setProdDefaultSaleUnit(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                            <option value="piece">{locale === 'ar' ? 'قطعة / Piece' : 'Piece'}</option>
                            <option value="carton">{locale === 'ar' ? 'كرتونة / Carton' : 'Carton'}</option>
                          </select>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-[var(--border-base)] flex justify-end gap-3">
                        <button type="button" disabled={formSubmitting} onClick={() => { setShowEditProductModal(false); setEditingProductId(null); }} className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-sm text-[var(--text-muted)] disabled:opacity-50">{t('cancel')}</button>
                        <button type="submit" disabled={formSubmitting} className="px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold disabled:opacity-50 flex items-center gap-2">
                          {formSubmitting ? t('loading') : t('save')}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* Product Stock Card and Source Document Modals temporarily disabled */}
            </div>
            )
          )}

          {/* Inlined Partners Management directory tab */}
          {(activeTab === 'partners' || activeTab === 'partners_customers' || activeTab === 'partners_suppliers') && (
            loadingPartners ? (
              <DirectorySkeleton />
            ) : (
              <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-[var(--border-base)] pb-4 gap-4">
                <div>
                  <h2 className="text-xl font-bold text-[var(--text-bright)]">
                    {partnerTypeFilter === 'customer' ? (locale === 'ar' ? 'دليل إدارة العملاء' : 'Customers Ledger') : (locale === 'ar' ? 'دليل إدارة الموردين' : 'Suppliers Ledger')}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    {locale === 'ar' ? 'تهيئة وتفصيل بيانات الشركاء التجاريين وحدود الائتمان ومتابعة ديونهم الإجمالية' : 'View credit limit payment terms, details, and totals balances'}
                  </p>
                </div>
                <div className="flex gap-3">
                  <div className="flex rounded-lg border border-[var(--border-base)] p-0.5 bg-[var(--bg-base)]">
                    <button onClick={() => setPartnerTypeFilter('customer')} className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer font-semibold ${partnerTypeFilter === 'customer' ? 'bg-teal-400 text-[#0d1117]' : 'text-[var(--text-muted)]'}`}>
                      {locale === 'ar' ? 'العملاء' : 'Customers'}
                    </button>
                    <button onClick={() => setPartnerTypeFilter('supplier')} className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer font-semibold ${partnerTypeFilter === 'supplier' ? 'bg-teal-400 text-[#0d1117]' : 'text-[var(--text-muted)]'}`}>
                      {locale === 'ar' ? 'الموردين' : 'Suppliers'}
                    </button>
                  </div>
                  {hasPermission('Partners', 'add') && (
                    <button
                      onClick={() => setShowPartnerModal(true)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer"
                    >
                      <Plus size={16} />
                      <span>{locale === 'ar' ? 'إضافة جديد' : 'Add New'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Search */}
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
                  <Search size={18} />
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={locale === 'ar' ? 'البحث برمز الحساب أو اسم الشريك...' : 'Search by code or name...'}
                  className="w-full pl-10 pr-4 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                />
              </div>

              {/* List */}
              <div className="border border-[var(--border-base)] rounded-lg overflow-x-auto bg-[var(--bg-base)]">
                <table className="w-full text-sm">
                  <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 px-3 text-start">{locale === 'ar' ? 'الرمز' : 'Code'}</th>
                      <th className="py-2 px-3 text-start">{locale === 'ar' ? 'الاسم الكامل' : 'Name'}</th>
                      <th className="py-2 px-3 text-start">{locale === 'ar' ? 'الهاتف' : 'Phone'}</th>
                      <th className="py-2 px-3 text-start">{locale === 'ar' ? 'العنوان' : 'Address'}</th>
                      <th className="py-2 px-3 text-start w-32">{locale === 'ar' ? 'الرصيد الحالي' : 'Current Balance'}</th>
                      <th className="py-2 px-3 text-center w-36">{locale === 'ar' ? 'العمليات' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#21262d]">
                    {filteredPartners.map(p => (
                      <tr key={p.id} className="hover:bg-[var(--bg-surface)]/30 transition-all font-mono text-xs">
                        <td className="p-3 text-start font-bold text-teal-400">{p.code}</td>
                        <td className="p-3 text-start text-[var(--text-bright)] font-sans font-medium text-sm">{p.name}</td>
                        <td className="p-3 text-start text-[var(--text-muted)]">{p.phone || '-'}</td>
                        <td className="p-3 text-start text-[var(--text-muted)] font-sans">{p.address || '-'}</td>
                        <td className="p-3 text-start font-bold text-teal-400">{p.current_balance.toLocaleString('en-US', { minimumFractionDigits: 2 })} ₪</td>
                        <td className="p-3 text-center flex items-center justify-center gap-2">
                          {hasPermission('Partners', 'edit') && (
                            <button
                              onClick={() => handleStartEditPartner(p)}
                              className="px-2.5 py-1 rounded bg-teal-400/10 hover:bg-teal-400/20 text-teal-400 text-xs transition-all cursor-pointer font-sans"
                            >
                              {locale === 'ar' ? 'تعديل' : 'Edit'}
                            </button>
                          )}
                          {hasPermission('Partners', 'delete') && (
                            <button
                              onClick={() => handleDeletePartner(p.id)}
                              className="px-2.5 py-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs transition-all cursor-pointer font-sans"
                            >
                              {locale === 'ar' ? 'حذف' : 'Delete'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              <div className="flex items-center justify-between pt-4 border-t border-[var(--border-base)] text-xs text-[var(--text-muted)]">
                <div>
                  {locale === 'ar' ? (
                    <span>عرض {partnersList.length} من {partnerTotal} شركاء</span>
                  ) : (
                    <span>Showing {partnersList.length} of {partnerTotal} partners</span>
                  )}
                </div>
                <div className="flex gap-2 font-sans">
                  <button
                    type="button"
                    disabled={partnerPage === 1 || loadingPartners}
                    onClick={() => setPartnerPage(p => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded border border-[var(--border-base)] hover:bg-[var(--bg-hover)] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer font-semibold text-[var(--text-base)]"
                  >
                    {locale === 'ar' ? 'السابق' : 'Previous'}
                  </button>
                  <span className="flex items-center px-3 font-mono">
                    {partnerPage} / {Math.ceil(partnerTotal / partnerPageSize) || 1}
                  </span>
                  <button
                    type="button"
                    disabled={partnerPage >= Math.ceil(partnerTotal / partnerPageSize) || loadingPartners}
                    onClick={() => setPartnerPage(p => p + 1)}
                    className="px-3 py-1.5 rounded border border-[var(--border-base)] hover:bg-[var(--bg-hover)] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer font-semibold text-[var(--text-base)]"
                  >
                    {locale === 'ar' ? 'التالي' : 'Next'}
                  </button>
                </div>
              </div>

              {/* Partner Modal */}
              {showPartnerModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                  <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-scaleIn">
                    <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
                      <h3 className="text-md font-bold text-[var(--text-bright)]">
                        {partnerTypeFilter === 'customer' 
                          ? (locale === 'ar' ? 'إضافة عميل جديد للدليل' : 'Add New Customer Profile')
                          : (locale === 'ar' ? 'إضافة مورد جديد للدليل' : 'Add New Supplier Profile')}
                      </h3>
                      <button onClick={() => setShowPartnerModal(false)} className="text-[var(--text-muted)] text-xl">&times;</button>
                    </div>
                    <form onSubmit={handleCreatePartner} className="p-6 space-y-4 text-start">
                      <div>
                        <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'رمز الحساب الفرعي' : 'Partner Code'} <span className="text-rose-500">*</span></label>
                        <input type="text" autoFocus required value={partCode} onChange={(e) => setPartCode(e.target.value)} placeholder="e.g. C1002 / S1002" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الاسم الكامل' : 'Full Name'} <span className="text-rose-500">*</span></label>
                        <input type="text" required value={partName} onChange={(e) => setPartName(e.target.value)} placeholder={locale === 'ar' ? 'شركة الاستيراد المميزة' : 'Partner business name'} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'رقم الهاتف' : 'Phone'}</label>
                          <input type="text" value={partPhone} onChange={(e) => setPartPhone(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'العنوان الجغرافي' : 'Address'}</label>
                          <input type="text" value={partAddress} onChange={(e) => setPartAddress(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                      </div>

                      {partnerTypeFilter === 'customer' && (
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سقف الائتمان المدين المسموح' : 'Credit Limit (ILS)'}</label>
                          <input type="number" value={partLimit} onChange={(e) => setPartLimit(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                      )}

                      <div className="pt-4 border-t border-[var(--border-base)] flex justify-end gap-3">
                        <button type="button" disabled={formSubmitting} onClick={() => setShowPartnerModal(false)} className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-sm text-[var(--text-muted)] disabled:opacity-50">{t('cancel')}</button>
                        <button type="submit" disabled={formSubmitting} className="px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold disabled:opacity-50 flex items-center gap-2">
                          {formSubmitting ? t('loading') : t('save')}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* Edit Partner Modal */}
              {showEditPartnerModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                  <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-scaleIn">
                    <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
                      <h3 className="text-md font-bold text-[var(--text-bright)]">
                        {partnerTypeFilter === 'customer' 
                          ? (locale === 'ar' ? 'تعديل العميل' : 'Edit Customer Profile')
                          : (locale === 'ar' ? 'تعديل المورد' : 'Edit Supplier Profile')}
                      </h3>
                      <button onClick={() => { setShowEditPartnerModal(false); setEditingPartnerId(null); }} className="text-[var(--text-muted)] text-xl">&times;</button>
                    </div>
                    <form onSubmit={handleEditPartnerSubmit} className="p-6 space-y-4 text-start">
                      <div>
                        <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'رمز الحساب الفرعي' : 'Partner Code'} <span className="text-rose-500">*</span></label>
                        <input type="text" autoFocus required value={partCode} onChange={(e) => setPartCode(e.target.value)} placeholder="e.g. C1002 / S1002" className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الاسم الكامل' : 'Full Name'} <span className="text-rose-500">*</span></label>
                        <input type="text" required value={partName} onChange={(e) => setPartName(e.target.value)} placeholder={locale === 'ar' ? 'شركة الاستيراد المميزة' : 'Partner business name'} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'رقم الهاتف' : 'Phone'}</label>
                          <input type="text" value={partPhone} onChange={(e) => setPartPhone(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'العنوان الجغرافي' : 'Address'}</label>
                          <input type="text" value={partAddress} onChange={(e) => setPartAddress(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                      </div>

                      {partnerTypeFilter === 'customer' && (
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'سقف الائتمان المدين المسموح' : 'Credit Limit (ILS)'}</label>
                          <input type="number" value={partLimit} onChange={(e) => setPartLimit(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
                        </div>
                      )}

                      <div className="pt-4 border-t border-[var(--border-base)] flex justify-end gap-3">
                        <button type="button" disabled={formSubmitting} onClick={() => { setShowEditPartnerModal(false); setEditingPartnerId(null); }} className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-sm text-[var(--text-muted)] disabled:opacity-50">{t('cancel')}</button>
                        <button type="submit" disabled={formSubmitting} className="px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold disabled:opacity-50 flex items-center gap-2">
                          {formSubmitting ? t('loading') : t('save')}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
            )
          )}
          </div>
        </div>
      </main>
      {/* Mobile Bottom Navigation Bar */}
      <div className="fixed bottom-0 left-0 right-0 h-16 bg-[var(--bg-surface)] border-t border-[var(--border-base)] flex items-center justify-around md:hidden no-print z-40 px-2">
        <button
          onClick={() => startTransition(() => setActiveTab('dashboard'))}
          className={`flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer ${
            activeTab === 'dashboard' ? 'text-teal-400 font-bold' : 'text-[var(--text-muted)] hover:text-[var(--text-bright)]'
          }`}
        >
          <LayoutDashboard size={20} />
          <span className="text-[10px] mt-1">{t('dashboard')}</span>
        </button>
        
        <button
          onClick={() => startTransition(() => setActiveTab('invoices_sales'))}
          className={`flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer ${
            (activeTab === 'invoices' || activeTab.startsWith('invoices_')) ? 'text-teal-400 font-bold' : 'text-[var(--text-muted)] hover:text-[var(--text-bright)]'
          }`}
        >
          <Receipt size={20} />
          <span className="text-[10px] mt-1">{locale === 'ar' ? 'الفواتير' : 'Invoices'}</span>
        </button>

        <button
          onClick={() => startTransition(() => setActiveTab('products'))}
          className={`flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer ${
            activeTab === 'products' ? 'text-teal-400 font-bold' : 'text-[var(--text-muted)] hover:text-[var(--text-bright)]'
          }`}
        >
          <Package size={20} />
          <span className="text-[10px] mt-1">{t('products')}</span>
        </button>

        {user.role === 'Administrator' && (
          <button
            onClick={() => startTransition(() => setActiveTab('settings_general'))}
            className={`flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer ${
              (activeTab === 'settings' || activeTab.startsWith('settings_')) ? 'text-teal-400 font-bold' : 'text-[var(--text-muted)] hover:text-[var(--text-bright)]'
            }`}
          >
            <Settings size={20} />
            <span className="text-[10px] mt-1">{t('settings')}</span>
          </button>
        )}
      </div>

      {/* Dedicated Print View for Product Stock Card */}
      {showMovementModal && traceData && (
        <div className="hidden print:block w-full bg-white text-black p-8 font-sans text-start" style={{ direction: locale === 'ar' ? 'rtl' : 'ltr' }}>
          <div className="text-center space-y-4 pb-6 border-b border-gray-300">
            <h2 className="text-xl font-bold uppercase">{locale === 'ar' ? 'تقرير كارت حركة الصنف' : 'Product Stock Card Report'}</h2>
            <p className="text-xs text-gray-500">
              {locale === 'ar' ? `تاريخ الطباعة: ${new Date().toLocaleString()}` : `Print Date: ${new Date().toLocaleString()}`}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 py-6 text-sm">
            <div>
              <span className="font-semibold block text-gray-500">{locale === 'ar' ? 'رمز الصنف:' : 'Item Code:'}</span>
              <span className="font-bold">{traceData.product.code}</span>
            </div>
            <div>
              <span className="font-semibold block text-gray-500">{locale === 'ar' ? 'اسم الصنف:' : 'Item Name:'}</span>
              <span>{locale === 'ar' ? traceData.product.name_ar : traceData.product.name_en}</span>
            </div>
            <div>
              <span className="font-semibold block text-gray-500">{locale === 'ar' ? 'الرصيد الحالي:' : 'Current Stock:'}</span>
              <span className="font-bold">{traceData.product.current_stock} {traceData.product.base_unit}</span>
            </div>
            <div>
              <span className="font-semibold block text-gray-500">{locale === 'ar' ? 'متوسط التكلفة:' : 'Average Cost:'}</span>
              <span className="font-bold">{Number(traceData.product.average_cost || 0).toFixed(2)} ₪</span>
            </div>
            <div>
              <span className="font-semibold block text-gray-500">{locale === 'ar' ? 'آخر سعر شراء:' : 'Last Purchase Price:'}</span>
              <span>{Number(traceData.product.last_purchase_price || 0).toFixed(2)} ₪</span>
            </div>
            <div>
              <span className="font-semibold block text-gray-500">{locale === 'ar' ? 'آخر سعر بيع:' : 'Last Sale Price:'}</span>
              <span>{Number(traceData.product.last_sale_price || 0).toFixed(2)} ₪</span>
            </div>
            <div>
              <span className="font-semibold block text-gray-500">{locale === 'ar' ? 'قيمة المخزون:' : 'Inventory Value:'}</span>
              <span className="font-bold">{Number(traceData.product.inventory_value || 0).toFixed(2)} ₪</span>
            </div>
          </div>

          <h3 className="text-md font-bold mt-6 mb-3 border-b pb-2">{locale === 'ar' ? 'تفاصيل الحركة التاريخية' : 'Historical Stock Movements'}</h3>
          <table className="w-full text-xs text-left border-collapse border border-gray-300">
            <thead>
              <tr className="bg-gray-100 border-b">
                <th className="p-2 border border-gray-300 text-start">{locale === 'ar' ? 'التاريخ' : 'Date'}</th>
                <th className="p-2 border border-gray-300 text-start">{locale === 'ar' ? 'العملية' : 'Type'}</th>
                <th className="p-2 border border-gray-300 text-start">{locale === 'ar' ? 'رقم الفاتورة/المرجع' : 'Invoice Number'}</th>
                <th className="p-2 border border-gray-300 text-start">{locale === 'ar' ? 'العميل' : 'Customer'}</th>
                <th className="p-2 border border-gray-300 text-start">{locale === 'ar' ? 'المورد' : 'Supplier'}</th>
                <th className="p-2 border border-gray-300 text-right">{locale === 'ar' ? 'الكمية' : 'Quantity'}</th>
                <th className="p-2 border border-gray-300 text-right">{locale === 'ar' ? 'سعر التكلفة' : 'Cost'}</th>
                <th className="p-2 border border-gray-300 text-right">{locale === 'ar' ? 'سعر البيع' : 'Selling Price'}</th>
                <th className="p-2 border border-gray-300 text-start">{locale === 'ar' ? 'المستخدم' : 'User'}</th>
              </tr>
            </thead>
            <tbody>
              {traceData.movements.map((m: any) => {
                const isAddition = ['Purchase', 'Sale Return', 'Adjustment In', 'Opening Stock'].includes(m.movement_type);
                const qtyValue = m.quantity < 0 ? -m.quantity : m.quantity;
                return (
                  <tr key={m.id} className="border-b">
                    <td className="p-2 border border-gray-300 text-start">{m.movement_date.split(' ')[0]}</td>
                    <td className="p-2 border border-gray-300 text-start">{m.movement_type}</td>
                    <td className="p-2 border border-gray-300 text-start font-bold">{m.ref_no}</td>
                    <td className="p-2 border border-gray-300 text-start">{m.movement_type === 'Sale' ? (m.partner_name || '-') : '-'}</td>
                    <td className="p-2 border border-gray-300 text-start">{m.movement_type === 'Purchase' ? (m.partner_name || '-') : '-'}</td>
                    <td className="p-2 border border-gray-300 text-right font-bold">{isAddition ? `+${qtyValue}` : `-${qtyValue}`}</td>
                    <td className="p-2 border border-gray-300 text-right">{Number(m.cost_price || 0).toFixed(2)} ₪</td>
                    <td className="p-2 border border-gray-300 text-right">{Number(m.sales_price || 0).toFixed(2)} ₪</td>
                    <td className="p-2 border border-gray-300 text-start">{m.created_by || '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {showInvoiceDetailsModal && selectedInvoiceNo && selectedInvoiceType && (
        <InvoiceDetailsModal
          invoiceNo={selectedInvoiceNo}
          type={selectedInvoiceType}
          onClose={() => {
            setShowInvoiceDetailsModal(false);
            setSelectedInvoiceNo(null);
            setSelectedInvoiceType(null);
          }}
          onEdit={(invoiceNo, type) => handleEditInvoice(invoiceNo, type)}
        />
      )}
      <EventListeners
        setActiveTab={(val) => startTransition(() => setActiveTab(val))}
        setSelectedInvoiceNo={setSelectedInvoiceNo}
        setSelectedInvoiceType={setSelectedInvoiceType}
        setShowInvoiceDetailsModal={setShowInvoiceDetailsModal}
        setTraceProductId={setTraceProductId}
        setShowMovementModal={setShowMovementModal}
        fetchTraceData={fetchTraceData}
        setPartnerTypeFilter={setPartnerTypeFilter}
        setSelectedJournalId={setSelectedJournalId}
        setInvoiceInitialType={setInvoiceInitialType}
      />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <ToastProvider>
      <DashboardPageContent />
    </ToastProvider>
  );
}
