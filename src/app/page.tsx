'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/components/rtl-provider';
import { useTheme } from '@/components/theme-provider';
import { useToast, ToastProvider } from '@/components/toast-provider';
import { DirectorySkeleton } from '@/components/skeletons';
import { 
  LayoutDashboard, FolderTree, BookOpen, FileSpreadsheet, Plus, 
  Package, Users, Receipt, Wallet, Database, Settings, LogOut, Globe, Search,
  Trash2, CreditCard, Building2, X, Menu, UtensilsCrossed, Layers, Calendar
} from 'lucide-react';

// --- Skeleton loader shown while a lazy component is loading ---
const TabSkeleton = () => (
  <div className="flex items-center justify-center h-64 w-full">
    <div className="animate-pulse flex flex-col items-center gap-3">
      <div className="h-8 w-8 rounded-full bg-[#21262d]"></div>
      <div className="h-3 w-32 rounded bg-[#21262d]"></div>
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


// Rebranded Vector SVG logo for Alrazzaq Investment Company
function AlrazzaqLogo({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <div className="animate-logo-rebrand shrink-0">
      <svg 
        version="1.0" 
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 1254 1254"
        preserveAspectRatio="xMidYMid meet"
        className={`${className} transition-colors duration-500`}
        style={{ color: "var(--color-primary)" }}
      >
        <g transform="translate(0,1254) scale(0.1,-0.1)" fill="currentColor" stroke="none">
          <path d="M6254 9240 c-35 -86 -111 -235 -169 -330 -78 -129 -132 -205 -395 -560 -271 -365 -340 -464 -446 -635 -192 -310 -300 -558 -360 -828 -35 -155 -44 -448 -20 -596 25 -148 60 -261 121 -388 117 -245 276 -427 505 -577 120 -79 134 -86 88 -44 -70 63 -228 250 -289 341 -121 181 -211 401 -243 598 -20 116 -23 333 -6 448 40 291 151 559 373 905 83 130 152 225 453 626 229 304 347 473 380 543 10 20 21 37 24 37 3 0 17 -19 30 -42 50 -90 216 -325 436 -618 367 -489 446 -608 573 -861 188 -374 247 -712 186 -1062 -31 -175 -116 -380 -228 -551 -72 -109 -205 -273 -276 -340 -29 -26 -51 -50 -49 -51 7 -7 192 125 269 192 239 205 404 494 465 813 24 128 25 416 1 546 -38 206 -108 406 -216 623 -135 269 -251 442 -687 1026 -254 340 -395 570 -481 780 l-20 50 -19 -45z"/>
          <path d="M4080 8556 c0 -6 -79 -549 -107 -736 -31 -204 -38 -509 -15 -615 18 -81 59 -205 91 -277 26 -58 29 -60 104 -92 42 -19 77 -31 77 -27 0 3 -11 41 -25 83 -60 188 -86 453 -66 663 11 109 99 695 106 703 5 5 203 -82 309 -135 231 -116 409 -253 543 -416 l31 -39 35 63 36 63 -32 60 c-18 34 -71 101 -120 152 -140 147 -307 255 -602 389 -77 35 -189 86 -249 114 -109 51 -116 54 -116 47z"/>
          <path d="M8380 8524 c-41 -20 -140 -65 -220 -101 -348 -156 -495 -246 -645 -397 -72 -72 -111 -120 -135 -167 l-34 -66 29 -57 c16 -32 32 -59 35 -61 4 -2 33 27 64 66 117 142 309 281 550 398 147 72 267 123 273 117 3 -3 28 -153 79 -486 38 -244 43 -476 14 -643 -11 -70 -34 -171 -50 -225 -16 -53 -28 -97 -27 -98 1 -1 36 14 77 34 60 30 79 45 97 77 35 63 90 242 104 334 19 131 5 406 -31 641 -16 107 -44 302 -62 433 -18 130 -35 237 -38 237 -3 -1 -39 -17 -80 -36z"/>
          <path d="M6245 8042 c-70 -198 -163 -340 -438 -671 -296 -357 -415 -563 -478 -827 -27 -117 -36 -323 -19 -446 37 -272 174 -551 395 -803 85 -98 542 -534 507 -485 -18 25 -97 131 -177 235 -346 454 -471 685 -520 958 -25 142 -17 355 20 487 62 224 156 394 389 704 180 239 262 360 313 461 l35 69 30 -59 c57 -115 129 -223 306 -458 246 -328 344 -503 397 -711 76 -300 44 -566 -103 -861 -75 -150 -164 -284 -395 -590 -107 -143 -194 -262 -191 -264 4 -4 260 243 417 404 266 271 423 535 487 819 46 206 24 492 -54 699 -82 215 -178 363 -449 690 -250 303 -351 459 -417 647 l-27 80 -28 -78z"/>
          <path d="M2884 6929 c95 -249 220 -531 330 -745 287 -559 638 -903 1070 -1049 163 -55 201 -59 606 -60 l375 -1 94 -27 c280 -81 502 -246 709 -525 34 -46 69 -96 79 -113 9 -16 20 -29 23 -29 3 0 20 26 37 58 l32 58 -42 75 c-212 372 -452 570 -806 667 -95 26 -98 26 -476 27 l-380 1 -100 27 c-410 113 -743 442 -1026 1012 -88 178 -211 456 -205 463 7 6 226 -19 366 -43 468 -81 803 -241 1158 -554 101 -91 104 -90 73 21 -21 78 -63 136 -173 245 -119 116 -248 207 -413 288 -305 151 -661 225 -1243 261 l-112 7 24 -64z"/>
          <path d="M9520 6983 c-458 -32 -790 -92 -1040 -188 -269 -103 -501 -265 -664 -465 -46 -56 -56 -77 -74 -150 -12 -46 -20 -85 -19 -87 2 -1 37 28 79 66 375 338 740 506 1260 580 158 23 278 34 278 27 0 -7 -76 -184 -144 -336 -270 -600 -621 -983 -1021 -1113 -156 -51 -160 -51 -555 -52 l-375 0 -100 -28 c-120 -33 -314 -126 -406 -196 -157 -120 -319 -322 -449 -561 -85 -155 -185 -312 -266 -416 -146 -187 -143 -229 31 -439 85 -103 151 -210 190 -308 l27 -68 32 79 c42 104 110 212 209 330 83 100 116 158 117 202 0 40 -42 119 -106 200 -33 41 -79 103 -102 138 -24 34 -44 62 -47 62 -5 0 -65 -112 -65 -121 0 -5 32 -62 70 -127 39 -65 70 -129 70 -141 0 -29 -10 -47 -69 -125 -26 -36 -61 -90 -77 -120 -16 -31 -31 -56 -34 -56 -3 0 -18 26 -33 56 -15 31 -55 94 -87 139 -33 45 -60 91 -60 102 0 11 33 75 73 144 40 68 100 171 132 229 257 459 544 715 910 811 87 23 101 24 419 21 450 -3 570 18 821 143 165 83 280 168 425 315 232 235 420 534 610 970 71 163 200 476 200 485 0 5 -78 4 -160 -2z"/>
          <path d="M4212 5029 c10 -28 219 -319 288 -399 266 -313 612 -486 970 -484 148 1 242 23 367 84 68 34 92 52 133 102 27 34 48 63 46 65 -2 2 -49 -8 -106 -22 -506 -122 -971 34 -1325 444 -80 94 -135 139 -203 168 -54 23 -174 53 -170 42z"/>
          <path d="M8240 5013 c-120 -34 -180 -73 -265 -173 -155 -182 -287 -287 -481 -382 -273 -133 -547 -159 -864 -83 -57 14 -104 24 -106 22 -11 -11 93 -116 147 -149 176 -106 412 -132 661 -72 298 72 540 237 766 522 86 109 238 329 231 336 -2 2 -42 -7 -89 -21z"/>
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
  const { refreshTheme } = useTheme();
  const { showToast } = useToast();
  
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState('dashboard');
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
    setActiveTab('invoices');
    setShowInvoiceDetailsModal(false);
  };

  const handleCancelEditInvoice = () => {
    setEditInvoiceNo(undefined);
    setEditInvoiceType(undefined);
    setActiveTab('sales_register');
  };

  // Run once at mount: check session and sync theme
  useEffect(() => {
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
      setActiveTab(tab);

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
    if (activeTab === 'partners') fetchPartners(true);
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
      setActiveTab('products');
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
      setActiveTab('partners');
      const params = new URLSearchParams(url.includes('?') ? url.substring(url.indexOf('?')) : '');
      const partnerType = params.get('type') || 'customer';
      setPartnerTypeFilter(partnerType as 'customer' | 'supplier');
      if (targetId) {
        setSearchQuery(targetId);
      }
    } else if (module === 'settings' || notif.type === 'Backup Warning' || notif.type === 'Deleted Record') {
      setActiveTab('settings');
      let subTab = 'general';
      if (url.includes('tab=backups') || notif.type === 'Backup Warning') subTab = 'backups';
      if (url.includes('tab=recycle-bin') || notif.type === 'Deleted Record') subTab = 'recycle-bin';
      
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('switch-settings-subtab', { detail: { subTab } }));
      }, 100);
    } else if (module === 'journals') {
      setActiveTab('journals');
      if (targetId) {
        setSelectedJournalId(targetId);
      }
    } else if (module === 'waste') {
      setActiveTab('waste');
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
    }
  };

  const fetchPartners = async (force = false) => {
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

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center bg-[#0d1117]">
        <div className="text-teal-400 font-bold flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-t-teal-400 border-r-transparent border-b-teal-400 border-l-transparent rounded-full animate-spin"></div>
          <span>{t('loading')}</span>
        </div>
      </div>
    );
  }

  if (!user) return null;

  const renderNavLinks = (onItemClick?: () => void) => {
    const handleLinkClick = (tab: string) => {
      setActiveTab(tab);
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
      visibleTabs.push('partners', 'sales_register', 'purchase_register', 'invoices');
    }
    
    if (user.role === 'Administrator' || user.role === 'Accountant' || user.role === 'Owner' || user.role === 'Data Entry') {
      visibleTabs.push('employees', 'attendance-payroll', 'payroll');
    }
    
    if (user.role === 'Administrator') {
      visibleTabs.push('settings');
    }

    const hoveredIndex = hoveredTab ? visibleTabs.indexOf(hoveredTab) : -1;
    const neighborBefore = hoveredIndex > 0 ? visibleTabs[hoveredIndex - 1] : null;
    const neighborAfter = hoveredIndex >= 0 && hoveredIndex < visibleTabs.length - 1 ? visibleTabs[hoveredIndex + 1] : null;

    const renderNavLink = (tab: string, icon: React.ReactNode, label: string) => {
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

      return (
        <a
          href={`/?tab=${tab}`}
          ref={(el) => { refs.current[tab] = el; }}
          onMouseEnter={() => !onItemClick && setHoveredTab(tab)}
          onMouseLeave={() => !onItemClick && setHoveredTab(null)}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || (e.button && e.button === 1)) {
              return;
            }
            e.preventDefault();
            handleLinkClick(tab);
          }}
          className={`sidebar-link magnetic-btn w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all cursor-pointer text-start z-10 ${motionClass} ${
            isActive ? 'text-[var(--color-primary)] font-semibold' : 'text-[#8b949e] hover:text-[#f0f6fc]'
          }`}
        >
          {icon}
          <span>{label}</span>
        </a>
      );
    };

    return (
      <div className="sidebar-links-container relative">
        {/* Sliding active highlight overlay */}
        <div 
          className="active-indicator-glide"
          style={onItemClick ? mobileIndicatorStyle : desktopIndicatorStyle}
        />

        {/* General Tab */}
        {renderNavLink('dashboard', <LayoutDashboard size={18} />, t('dashboard'))}

        {/* Accountant tab grouping */}
        {(user.role === 'Administrator' || user.role === 'Accountant' || user.role === 'Owner') && (
          <div className="pt-4 space-y-1">
            <span className="block text-[10px] font-bold text-[#484f58] uppercase tracking-wider px-3 mb-1 text-start">
              {locale === 'ar' ? 'المحاسبة والتقارير' : 'Finance & Ledger'}
            </span>
            {renderNavLink('accounts', <FolderTree size={18} />, t('chartOfAccounts'))}
            {renderNavLink('opening-balances', <FileSpreadsheet size={18} />, locale === 'ar' ? 'الأرصدة الافتتاحية' : 'Opening Balances')}
            {renderNavLink('journals', <BookOpen size={18} />, t('journalEntries'))}
            {renderNavLink('reports', <FileSpreadsheet size={18} />, locale === 'ar' ? 'التقارير المالية والتحليل' : 'Reports & Analytics')}
            {renderNavLink('assets', <Building2 size={18} />, locale === 'ar' ? 'الأصول الثابتة والاستهلاكات' : 'Fixed Assets')}
            {renderNavLink('vouchers', <Wallet size={18} />, locale === 'ar' ? 'سندات القبض والصرف' : 'Vouchers (Receipt/Payment)')}
          </div>
        )}

        {/* Operational tab grouping */}
        {(user.role === 'Administrator' || user.role === 'Data Entry' || user.role === 'Sales' || user.role === 'Warehouse' || user.role === 'Cashier' || user.role === 'Accountant' || user.role === 'Owner' || user.role === 'Waiter') && (
          <div className="pt-4 space-y-1">
            <span className="block text-[10px] font-bold text-[#484f58] uppercase tracking-wider px-3 mb-1 text-start">
              {locale === 'ar' ? 'العمليات والمدخلات' : 'Operations Directory'}
            </span>
            {(user.role === 'Administrator' || user.role === 'Cashier' || user.role === 'Sales' || user.role === 'Accountant') && 
              renderNavLink('cashier', <CreditCard size={18} />, locale === 'ar' ? 'واجهة الكاشير' : 'Cashier Interface')
            }
            {(user.role === 'Administrator' || user.role === 'Cashier' || user.role === 'Sales' || user.role === 'Waiter' || user.role === 'Accountant' || user.role === 'Owner') && 
              renderNavLink('tables', <UtensilsCrossed size={18} className="text-amber-400" />, locale === 'ar' ? 'طاولات المطعم' : 'Restaurant Tables')
            }
            {(user.role === 'Administrator' || user.role === 'Warehouse' || user.role === 'Accountant' || user.role === 'Owner') && 
              renderNavLink('manufacturing', <Layers size={18} className="text-teal-400" />, locale === 'ar' ? 'التصنيع والإنتاج (BOM)' : 'Manufacturing (BOM)')
            }
            {(user.role === 'Administrator' || user.role === 'Cashier' || user.role === 'Accountant' || user.role === 'Owner') && 
              renderNavLink('treasurer', <Wallet size={18} />, locale === 'ar' ? 'أمين الصندوق' : 'Treasurer Cashbox')
            }
            {renderNavLink('products', <Package size={18} />, t('products'))}
            {(user.role === 'Administrator' || user.role === 'Warehouse') && 
              renderNavLink('waste', <Trash2 size={18} />, locale === 'ar' ? 'التوالف وفواقد المخزون' : 'Waste & Damage Logs')
            }
            {renderNavLink('partners', <Users size={18} />, locale === 'ar' ? 'الشركاء (عملاء وموردين)' : 'Partners Directory')}
            {renderNavLink('sales_register', <FileSpreadsheet size={18} />, locale === 'ar' ? 'سجل المبيعات' : 'Sales Register')}
            {renderNavLink('purchase_register', <FileSpreadsheet size={18} />, locale === 'ar' ? 'سجل المشتريات' : 'Purchase Register')}
            {renderNavLink('invoices', <Receipt size={18} />, locale === 'ar' ? 'فواتير البيع والشراء' : 'Invoices Entry')}
          </div>
        )}

        {/* Human Resources tab grouping */}
        {(user.role === 'Administrator' || user.role === 'Accountant' || user.role === 'Owner' || user.role === 'Data Entry') && (
          <div className="pt-4 space-y-1">
            <span className="block text-[10px] font-bold text-[#484f58] uppercase tracking-wider px-3 mb-1 text-start">
              {locale === 'ar' ? 'الموارد البشرية والرواتب' : 'Human Resources'}
            </span>
            {renderNavLink('employees', <Users size={18} />, locale === 'ar' ? 'إدارة الموظفين والسلف' : 'Employees & Advances')}
            {renderNavLink('attendance-payroll', <Calendar size={18} />, locale === 'ar' ? 'استيراد البصمة واحتساب الرواتب' : 'Attendance & Payroll')}
            {renderNavLink('payroll', <CreditCard size={18} />, locale === 'ar' ? 'مسيرات وجداول الرواتب' : 'Payroll Runs')}
          </div>
        )}

        {/* System Settings & Backups */}
        {user.role === 'Administrator' && (
          <div className="pt-4 space-y-1">
            <span className="block text-[10px] font-bold text-[#484f58] uppercase tracking-wider px-3 mb-1 text-start">
              {locale === 'ar' ? 'إدارة النظام' : 'System Administration'}
            </span>
            {renderNavLink('settings', <Settings size={18} />, t('settings'))}
          </div>
        )}
      </div>
    );
  };

  // Filter lists based on search (now done server-side)
  const filteredProducts = itemsList;
  const filteredPartners = partnersList;

  return (
    <div className="min-h-full flex flex-col md:flex-row bg-[#0d1117] text-[#c9d1d9]">
      {/* Mobile Top Header */}
      <header className="flex md:hidden h-16 border-b border-[#30363d] bg-[#161b22] px-4 items-center justify-between no-print shrink-0 w-full">
        <button
          onClick={() => setShowMobileSidebar(true)}
          className="p-1.5 rounded-lg border border-[#30363d] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] transition-all cursor-pointer"
        >
          <Menu size={20} />
        </button>
        <div className="text-sm font-bold text-teal-400 flex items-center gap-2">
          <span>{user.companyName}</span>
        </div>
        <button
          onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#30363d] hover:bg-[#21262d] text-xs text-[#8b949e] transition-all cursor-pointer"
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
          <aside className="relative w-80 max-w-[80vw] h-full bg-[#161b22] border-r border-[#30363d] flex flex-col z-50 animate-drawer">
            <div className="p-6 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
              <div className="flex items-center gap-3">
                <AlrazzaqLogo className="w-8 h-8" />
                <div className="text-start">
                  <h1 className="text-sm font-bold text-[#f0f6fc]">نظام البركة ERP</h1>
                  <p className="text-[10px] text-teal-400 font-bold">{user.companyName}</p>
                </div>
              </div>
              <button
                onClick={() => setShowMobileSidebar(false)}
                className="p-1.5 rounded-lg border border-[#30363d] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] transition-all cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Navigation links */}
            <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
              {renderNavLinks(() => setShowMobileSidebar(false))}
            </nav>

            {/* Profile footer in drawer */}
            <div className="p-4 border-t border-[#30363d] flex items-center justify-between bg-[#0d1117]">
              <div className="text-start">
                <p className="text-xs font-semibold text-[#f0f6fc]">{user.fullname}</p>
                <p className="text-[10px] text-[#8b949e]">{user.role}</p>
              </div>
              <button
                onClick={() => {
                  setShowMobileSidebar(false);
                  handleLogout();
                }}
                className="p-1.5 rounded-lg border border-[#30363d] hover:bg-red-500/10 hover:text-red-400 text-[#8b949e] transition-all cursor-pointer"
                title={t('logout')}
              >
                <LogOut size={16} />
              </button>
            </div>

            {/* Copyright Footer */}
            <div className="px-4 py-2 text-center text-[9px] text-[#484f58] border-t border-[#30363d] bg-[#0d1117]/50 select-none">
              <p>© نظام البركة المحاسبي - جميع الحقوق محفوظة لشركة الرزاق الاستثمارية</p>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Sidebar Navigation */}
      <aside className="hidden md:flex w-64 bg-[#161b22] border-r border-[#30363d] flex-col no-print shrink-0">
        <div className="p-6 border-b border-[#30363d] flex items-center gap-3 bg-[#0d1117]">
          <AlrazzaqLogo className="w-8 h-8" />
          <div className="text-start">
            <h1 className="text-sm font-bold text-[#f0f6fc]">نظام البركة ERP</h1>
            <p className="text-[10px] text-teal-400 font-bold">{user.companyName}</p>
          </div>
        </div>

        {/* Sidebar Nav links */}
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {renderNavLinks()}
        </nav>

        {/* User Footer Profile */}
        <div className="p-4 border-t border-[#30363d] flex items-center justify-between bg-[#0d1117]">
          <div className="text-start">
            <p className="text-xs font-semibold text-[#f0f6fc]">{user.fullname}</p>
            <p className="text-[10px] text-[#8b949e]">{user.role}</p>
          </div>
          <button
            onClick={handleLogout}
            className="p-1.5 rounded-lg border border-[#30363d] hover:bg-red-500/10 hover:text-red-400 text-[#8b949e] transition-all cursor-pointer"
            title={t('logout')}
          >
            <LogOut size={16} />
          </button>
        </div>

        {/* Copyright Footer */}
        <div className="px-4 py-2 text-center text-[9px] text-[#484f58] border-t border-[#30363d] bg-[#0d1117]/50 select-none">
          <p>© نظام البركة المحاسبي - جميع الحقوق محفوظة لشركة الرزاق الاستثمارية</p>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        {/* Top Header Bar */}
        <header className="h-16 border-b border-[#30363d] bg-[#161b22] px-6 flex items-center justify-between no-print shrink-0">
          <div className="text-sm font-bold text-teal-400 flex items-center gap-2">
            <span>{user.companyName}</span>
          </div>

          <div className="flex items-center gap-4">
            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setShowNotificationDropdown(!showNotificationDropdown)}
                className="relative p-1.5 rounded-lg border border-[#30363d] bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] transition-all cursor-pointer flex items-center justify-center"
              >
                <span className="relative">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                  {notifications.filter(n => !n.is_read).length > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-red-500 text-[8px] font-bold text-white leading-none">
                      {notifications.filter(n => !n.is_read).length}
                    </span>
                  )}
                </span>
              </button>

              {showNotificationDropdown && (
                <div className={`absolute ${locale === 'ar' ? 'left-0' : 'right-0'} mt-2 w-80 rounded-xl border border-[#30363d] bg-[#161b22] shadow-2xl z-50 text-xs overflow-hidden`}>
                  <div className="p-3 border-b border-[#30363d] bg-[#0d1117] font-bold text-[#f0f6fc] flex justify-between items-center">
                    <span>{locale === 'ar' ? 'مركز التنبيهات' : 'Notification Center'}</span>
                    <span className="text-[10px] bg-teal-400/10 text-teal-400 px-2 py-0.5 rounded font-mono">
                      {notifications.filter(n => !n.is_read).length} {locale === 'ar' ? 'معلقة' : 'active'}
                    </span>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#21262d]">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-[#8b949e] italic">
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
                            onClick={() => handleNotificationClick(item)}
                            className={`w-full p-3 hover:bg-[#21262d] text-[#c9d1d9] transition-all flex gap-2 cursor-pointer border-none text-xs bg-transparent text-start font-sans ${
                              item.is_read ? 'opacity-50' : ''
                            }`}
                          >
                            <span className={`h-2 w-2 rounded-full mt-1.5 flex-shrink-0 ${dotColor}`} />
                            <div className="text-start flex-1">
                              <p className="font-bold text-[#f0f6fc]">{locale === 'ar' ? item.title_ar : item.title_en}</p>
                              <p className="text-[#8b949e] mt-0.5">{locale === 'ar' ? item.message_ar : item.message_en}</p>
                              <p className="text-[9px] text-[#484f58] mt-1 font-mono">{new Date(item.created_at).toLocaleTimeString()}</p>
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
              onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#30363d] hover:bg-[#21262d] text-xs text-[#8b949e] transition-all cursor-pointer"
            >
              <Globe size={14} />
              <span>{locale === 'ar' ? 'English' : 'عربي'}</span>
            </button>
          </div>
        </header>

        {/* Central Workspace Tab Router */}
        <div key={activeTab} className="flex-1 p-6 overflow-y-auto scrollbar animate-pageTransition">
          {activeTab === 'dashboard' && <DashboardKPIs />}
          {activeTab === 'accounts' && <AccountsTree onViewLedger={(code) => { setLedgerAccountCode(code); setActiveTab('reports'); }} />}
          {activeTab === 'journals' && <JournalEntry />}
          {activeTab === 'invoices' && (
            <InvoiceForm 
              initialType={invoiceInitialType} 
              editInvoiceNo={editInvoiceNo} 
              editInvoiceType={editInvoiceType} 
              onCancelEdit={handleCancelEditInvoice} 
            />
          )}
          {activeTab === 'vouchers' && <CashVouchers />}
          {activeTab === 'reports' && <ReportsCenter prefilledAccountCode={ledgerAccountCode} clearPrefilled={() => setLedgerAccountCode('')} />}
          {activeTab === 'opening-balances' && <OpeningBalancesSetup />}
          {activeTab === 'settings' && <SettingsPanel />}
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
              <div className="p-6 rounded-xl border border-[#30363d] bg-[#161b22] shadow-lg space-y-6 text-start">
              <div className="flex items-center justify-between border-b border-[#30363d] pb-4">
                <div>
                  <h2 className="text-xl font-bold text-[#f0f6fc]">{locale === 'ar' ? 'دليل إدارة المنتجات والأصناف' : 'Products Stock Directory'}</h2>
                  <p className="text-xs text-[#8b949e] mt-1">{locale === 'ar' ? 'إضافة المنتجات والباركود وتسعير الشراء والبيع والتحقق من الكميات المتوفرة' : 'Manage safety stock limits, barcodes, cost prices, and wholesale levels'}</p>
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
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#8b949e]">
                  <Search size={18} />
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={locale === 'ar' ? 'البحث برمز المنتج أو اسم الصنف...' : 'Search by code or barcode...'}
                  className="w-full pl-10 pr-4 py-2 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                />
              </div>

              {/* List */}
              <div className="border border-[#30363d] rounded-lg overflow-x-auto bg-[#0d1117]">
                <table className="w-full text-sm">
                  <thead className="bg-[#161b22] text-[#8b949e]">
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
                      <tr key={p.id} className="hover:bg-[#161b22]/30 transition-all font-mono text-xs">
                        <td className="p-3 text-start font-bold text-teal-400">
                          <button
                            onClick={() => handleOpenTraceability(p.id)}
                            className="hover:underline text-teal-400 font-bold focus:outline-none cursor-pointer text-start"
                          >
                            {p.code}
                          </button>
                        </td>
                        <td className="p-3 text-start text-[#8b949e]">{p.barcode || '-'}</td>
                        <td className="p-3 text-start text-[#f0f6fc] font-sans font-medium text-sm text-start">
                          <button
                            onClick={() => handleOpenTraceability(p.id)}
                            className="hover:underline text-[#f0f6fc] font-semibold focus:outline-none cursor-pointer text-start"
                          >
                            {locale === 'ar' ? p.name_ar : p.name_en}
                          </button>
                        </td>
                        <td className="p-3 text-start text-[#8b949e] font-sans">
                          {p.base_unit} ({p.conversion_factor || 1} {p.purchase_unit})
                        </td>
                        <td className="p-3 text-start">{p.purchase_price.toFixed(2)} ₪</td>
                        <td className="p-3 text-start">{p.retail_price.toFixed(2)} ₪</td>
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
              <div className="flex items-center justify-between pt-4 border-t border-[#30363d] text-xs text-[#8b949e]">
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
                    className="px-3 py-1.5 rounded border border-[#30363d] hover:bg-[#21262d] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer font-semibold text-[#c9d1d9]"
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
                    className="px-3 py-1.5 rounded border border-[#30363d] hover:bg-[#21262d] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer font-semibold text-[#c9d1d9]"
                  >
                    {locale === 'ar' ? 'التالي' : 'Next'}
                  </button>
                </div>
              </div>

              {/* Inline Add Product Modal */}
              {showProductModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                  <div className="bg-[#161b22] border border-[#30363d] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-scaleIn">
                    <div className="p-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
                      <h3 className="text-md font-bold text-[#f0f6fc]">
                        {locale === 'ar' ? 'إضافة منتج / صنف جديد للمستودع' : 'Add New Product item'}
                      </h3>
                      <button onClick={() => setShowProductModal(false)} className="text-[#8b949e] text-xl">&times;</button>
                    </div>
                    <form onSubmit={handleCreateProduct} className="p-6 space-y-4 text-start">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'رمز الصنف' : 'Product Code'} <span className="text-rose-500">*</span></label>
                          <input type="text" autoFocus required value={prodCode} onChange={(e) => setProdCode(e.target.value)} placeholder="e.g. P1004" className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'الباركود' : 'Barcode'}</label>
                          <input type="text" value={prodBarcode} onChange={(e) => setProdBarcode(e.target.value)} placeholder="622..." className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'اسم الصنف (عربي)' : 'Name (Arabic)'} <span className="text-rose-500">*</span></label>
                          <input type="text" required value={prodNameAr} onChange={(e) => setProdNameAr(e.target.value)} placeholder="حلاوة طحينية" className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'اسم الصنف (إنجليزي)' : 'Name (English)'} <span className="text-rose-500">*</span></label>
                          <input type="text" required value={prodNameEn} onChange={(e) => setProdNameEn(e.target.value)} placeholder="Halawa" className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'الوحدة الأساسية (الحبة)' : 'Base Unit (Piece)'}</label>
                          <input type="text" required value={prodBaseUnit} onChange={(e) => setProdBaseUnit(e.target.value)} placeholder="حبة / Pcs" className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'وحدة الشراء (الكرتونة)' : 'Purchase Unit (Carton)'}</label>
                          <input type="text" required value={prodPurchaseUnit} onChange={(e) => setProdPurchaseUnit(e.target.value)} placeholder="كرتونة / Carton" className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'وحدة البيع الافتراضية' : 'Sales Unit'}</label>
                          <input type="text" required value={prodSalesUnit} onChange={(e) => setProdSalesUnit(e.target.value)} placeholder="حبة / Pcs" className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'عدد القطع بالكرتونة' : 'Pieces per Carton'}</label>
                          <input type="number" required value={prodConversionFactor} onChange={(e) => setProdConversionFactor(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'رصيد أول المدة (حبة)' : 'Opening Qty (Pcs)'}</label>
                          <input type="number" required value={prodOpeningStock} onChange={(e) => setProdOpeningStock(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'سعر شراء الكرتونة' : 'Purchase Carton Price'}</label>
                          <input type="number" required value={prodPurchaseCartonPrice} onChange={(e) => setProdPurchaseCartonPrice(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'سعر بيع الكرتونة' : 'Sale Carton Price'}</label>
                          <input type="number" required value={prodSaleCartonPrice} onChange={(e) => setProdSaleCartonPrice(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono" />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'سعر تكلفة القطعة المفردة' : 'Cost per Single Piece'}</label>
                          <input type="number" required value={prodCost} onChange={(e) => setProdCost(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'سعر بيع القطعة (تجزئة)' : 'Retail Price per Piece'}</label>
                          <input type="number" required value={prodRetail} onChange={(e) => setProdRetail(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'سعر بيع الجملة' : 'Wholesale Price per Piece'}</label>
                          <input type="number" required value={prodWholesale} onChange={(e) => setProdWholesale(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'وحدة الشراء الافتراضية' : 'Default Purchase Unit'}</label>
                          <select value={prodDefaultPurchaseUnit} onChange={(e) => setProdDefaultPurchaseUnit(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                            <option value="piece">{locale === 'ar' ? 'قطعة / Piece' : 'Piece'}</option>
                            <option value="carton">{locale === 'ar' ? 'كرتونة / Carton' : 'Carton'}</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'وحدة البيع الافتراضية' : 'Default Sale Unit'}</label>
                          <select value={prodDefaultSaleUnit} onChange={(e) => setProdDefaultSaleUnit(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                            <option value="piece">{locale === 'ar' ? 'قطعة / Piece' : 'Piece'}</option>
                            <option value="carton">{locale === 'ar' ? 'كرتونة / Carton' : 'Carton'}</option>
                          </select>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-[#30363d] flex justify-end gap-3">
                        <button type="button" disabled={formSubmitting} onClick={() => setShowProductModal(false)} className="px-4 py-2 border border-[#30363d] rounded-lg text-sm text-[#8b949e] disabled:opacity-50">{t('cancel')}</button>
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
                  <div className="bg-[#161b22] border border-[#30363d] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-scaleIn">
                    <div className="p-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
                      <h3 className="text-md font-bold text-[#f0f6fc]">
                        {locale === 'ar' ? 'تعديل المنتج / الصنف' : 'Edit Product item'}
                      </h3>
                      <button onClick={() => { setShowEditProductModal(false); setEditingProductId(null); }} className="text-[#8b949e] text-xl">&times;</button>
                    </div>
                    <form onSubmit={handleEditProductSubmit} className="p-6 space-y-4 text-start">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'رمز الصنف' : 'Product Code'} <span className="text-rose-500">*</span></label>
                          <input type="text" autoFocus required value={prodCode} onChange={(e) => setProdCode(e.target.value)} placeholder="e.g. P1004" className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'الباركود' : 'Barcode'}</label>
                          <input type="text" value={prodBarcode} onChange={(e) => setProdBarcode(e.target.value)} placeholder="622..." className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'اسم الصنف (عربي)' : 'Name (Arabic)'}</label>
                          <input type="text" required value={prodNameAr} onChange={(e) => setProdNameAr(e.target.value)} placeholder="حلاوة طحينية" className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'اسم الصنف (إنجليزي)' : 'Name (English)'}</label>
                          <input type="text" required value={prodNameEn} onChange={(e) => setProdNameEn(e.target.value)} placeholder="Halawa" className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'الوحدة الأساسية (الحبة)' : 'Base Unit (Piece)'}</label>
                          <input type="text" required value={prodBaseUnit} onChange={(e) => setProdBaseUnit(e.target.value)} placeholder="حبة / Pcs" className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'وحدة الشراء (الكرتونة)' : 'Purchase Unit (Carton)'}</label>
                          <input type="text" required value={prodPurchaseUnit} onChange={(e) => setProdPurchaseUnit(e.target.value)} placeholder="كرتونة / Carton" className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'وحدة البيع الافتراضية' : 'Sales Unit'}</label>
                          <input type="text" required value={prodSalesUnit} onChange={(e) => setProdSalesUnit(e.target.value)} placeholder="حبة / Pcs" className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'عدد القطع بالكرتونة' : 'Pieces per Carton'}</label>
                          <input type="number" required value={prodConversionFactor} onChange={(e) => setProdConversionFactor(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'الكمية المتوفرة (حبة)' : 'Current Stock (Pcs)'}</label>
                          <input type="number" required value={prodOpeningStock} onChange={(e) => setProdOpeningStock(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'سعر شراء الكرتونة' : 'Purchase Carton Price'}</label>
                          <input type="number" required value={prodPurchaseCartonPrice} onChange={(e) => setProdPurchaseCartonPrice(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'سعر بيع الكرتونة' : 'Sale Carton Price'}</label>
                          <input type="number" required value={prodSaleCartonPrice} onChange={(e) => setProdSaleCartonPrice(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono" />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'سعر تكلفة القطعة المفردة' : 'Cost per Single Piece'}</label>
                          <input type="number" required value={prodCost} onChange={(e) => setProdCost(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'سعر بيع القطعة (تجزئة)' : 'Retail Price per Piece'}</label>
                          <input type="number" required value={prodRetail} onChange={(e) => setProdRetail(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'سعر بيع الجملة' : 'Wholesale Price per Piece'}</label>
                          <input type="number" required value={prodWholesale} onChange={(e) => setProdWholesale(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'وحدة الشراء الافتراضية' : 'Default Purchase Unit'}</label>
                          <select value={prodDefaultPurchaseUnit} onChange={(e) => setProdDefaultPurchaseUnit(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                            <option value="piece">{locale === 'ar' ? 'قطعة / Piece' : 'Piece'}</option>
                            <option value="carton">{locale === 'ar' ? 'كرتونة / Carton' : 'Carton'}</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'وحدة البيع الافتراضية' : 'Default Sale Unit'}</label>
                          <select value={prodDefaultSaleUnit} onChange={(e) => setProdDefaultSaleUnit(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                            <option value="piece">{locale === 'ar' ? 'قطعة / Piece' : 'Piece'}</option>
                            <option value="carton">{locale === 'ar' ? 'كرتونة / Carton' : 'Carton'}</option>
                          </select>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-[#30363d] flex justify-end gap-3">
                        <button type="button" disabled={formSubmitting} onClick={() => { setShowEditProductModal(false); setEditingProductId(null); }} className="px-4 py-2 border border-[#30363d] rounded-lg text-sm text-[#8b949e] disabled:opacity-50">{t('cancel')}</button>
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
          {activeTab === 'partners' && (
            loadingPartners ? (
              <DirectorySkeleton />
            ) : (
              <div className="p-6 rounded-xl border border-[#30363d] bg-[#161b22] shadow-lg space-y-6 text-start">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-[#30363d] pb-4 gap-4">
                <div>
                  <h2 className="text-xl font-bold text-[#f0f6fc]">
                    {partnerTypeFilter === 'customer' ? (locale === 'ar' ? 'دليل إدارة العملاء' : 'Customers Ledger') : (locale === 'ar' ? 'دليل إدارة الموردين' : 'Suppliers Ledger')}
                  </h2>
                  <p className="text-xs text-[#8b949e] mt-1">
                    {locale === 'ar' ? 'تهيئة وتفصيل بيانات الشركاء التجاريين وحدود الائتمان ومتابعة ديونهم الإجمالية' : 'View credit limit payment terms, details, and totals balances'}
                  </p>
                </div>
                <div className="flex gap-3">
                  <div className="flex rounded-lg border border-[#30363d] p-0.5 bg-[#0d1117]">
                    <button onClick={() => setPartnerTypeFilter('customer')} className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer font-semibold ${partnerTypeFilter === 'customer' ? 'bg-teal-400 text-[#0d1117]' : 'text-[#8b949e]'}`}>
                      {locale === 'ar' ? 'العملاء' : 'Customers'}
                    </button>
                    <button onClick={() => setPartnerTypeFilter('supplier')} className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer font-semibold ${partnerTypeFilter === 'supplier' ? 'bg-teal-400 text-[#0d1117]' : 'text-[#8b949e]'}`}>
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
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#8b949e]">
                  <Search size={18} />
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={locale === 'ar' ? 'البحث برمز الحساب أو اسم الشريك...' : 'Search by code or name...'}
                  className="w-full pl-10 pr-4 py-2 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                />
              </div>

              {/* List */}
              <div className="border border-[#30363d] rounded-lg overflow-x-auto bg-[#0d1117]">
                <table className="w-full text-sm">
                  <thead className="bg-[#161b22] text-[#8b949e]">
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
                      <tr key={p.id} className="hover:bg-[#161b22]/30 transition-all font-mono text-xs">
                        <td className="p-3 text-start font-bold text-teal-400">{p.code}</td>
                        <td className="p-3 text-start text-[#f0f6fc] font-sans font-medium text-sm">{p.name}</td>
                        <td className="p-3 text-start text-[#8b949e]">{p.phone || '-'}</td>
                        <td className="p-3 text-start text-[#8b949e] font-sans">{p.address || '-'}</td>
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
              <div className="flex items-center justify-between pt-4 border-t border-[#30363d] text-xs text-[#8b949e]">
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
                    className="px-3 py-1.5 rounded border border-[#30363d] hover:bg-[#21262d] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer font-semibold text-[#c9d1d9]"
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
                    className="px-3 py-1.5 rounded border border-[#30363d] hover:bg-[#21262d] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer font-semibold text-[#c9d1d9]"
                  >
                    {locale === 'ar' ? 'التالي' : 'Next'}
                  </button>
                </div>
              </div>

              {/* Partner Modal */}
              {showPartnerModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                  <div className="bg-[#161b22] border border-[#30363d] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-scaleIn">
                    <div className="p-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
                      <h3 className="text-md font-bold text-[#f0f6fc]">
                        {partnerTypeFilter === 'customer' 
                          ? (locale === 'ar' ? 'إضافة عميل جديد للدليل' : 'Add New Customer Profile')
                          : (locale === 'ar' ? 'إضافة مورد جديد للدليل' : 'Add New Supplier Profile')}
                      </h3>
                      <button onClick={() => setShowPartnerModal(false)} className="text-[#8b949e] text-xl">&times;</button>
                    </div>
                    <form onSubmit={handleCreatePartner} className="p-6 space-y-4 text-start">
                      <div>
                        <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'رمز الحساب الفرعي' : 'Partner Code'} <span className="text-rose-500">*</span></label>
                        <input type="text" autoFocus required value={partCode} onChange={(e) => setPartCode(e.target.value)} placeholder="e.g. C1002 / S1002" className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'الاسم الكامل' : 'Full Name'} <span className="text-rose-500">*</span></label>
                        <input type="text" required value={partName} onChange={(e) => setPartName(e.target.value)} placeholder={locale === 'ar' ? 'شركة الاستيراد المميزة' : 'Partner business name'} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'رقم الهاتف' : 'Phone'}</label>
                          <input type="text" value={partPhone} onChange={(e) => setPartPhone(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'العنوان الجغرافي' : 'Address'}</label>
                          <input type="text" value={partAddress} onChange={(e) => setPartAddress(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                      </div>

                      {partnerTypeFilter === 'customer' && (
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'سقف الائتمان المدين المسموح' : 'Credit Limit (ILS)'}</label>
                          <input type="number" value={partLimit} onChange={(e) => setPartLimit(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                      )}

                      <div className="pt-4 border-t border-[#30363d] flex justify-end gap-3">
                        <button type="button" disabled={formSubmitting} onClick={() => setShowPartnerModal(false)} className="px-4 py-2 border border-[#30363d] rounded-lg text-sm text-[#8b949e] disabled:opacity-50">{t('cancel')}</button>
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
                  <div className="bg-[#161b22] border border-[#30363d] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-scaleIn">
                    <div className="p-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
                      <h3 className="text-md font-bold text-[#f0f6fc]">
                        {partnerTypeFilter === 'customer' 
                          ? (locale === 'ar' ? 'تعديل العميل' : 'Edit Customer Profile')
                          : (locale === 'ar' ? 'تعديل المورد' : 'Edit Supplier Profile')}
                      </h3>
                      <button onClick={() => { setShowEditPartnerModal(false); setEditingPartnerId(null); }} className="text-[#8b949e] text-xl">&times;</button>
                    </div>
                    <form onSubmit={handleEditPartnerSubmit} className="p-6 space-y-4 text-start">
                      <div>
                        <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'رمز الحساب الفرعي' : 'Partner Code'} <span className="text-rose-500">*</span></label>
                        <input type="text" autoFocus required value={partCode} onChange={(e) => setPartCode(e.target.value)} placeholder="e.g. C1002 / S1002" className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'الاسم الكامل' : 'Full Name'} <span className="text-rose-500">*</span></label>
                        <input type="text" required value={partName} onChange={(e) => setPartName(e.target.value)} placeholder={locale === 'ar' ? 'شركة الاستيراد المميزة' : 'Partner business name'} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'رقم الهاتف' : 'Phone'}</label>
                          <input type="text" value={partPhone} onChange={(e) => setPartPhone(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'العنوان الجغرافي' : 'Address'}</label>
                          <input type="text" value={partAddress} onChange={(e) => setPartAddress(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                      </div>

                      {partnerTypeFilter === 'customer' && (
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'سقف الائتمان المدين المسموح' : 'Credit Limit (ILS)'}</label>
                          <input type="number" value={partLimit} onChange={(e) => setPartLimit(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
                        </div>
                      )}

                      <div className="pt-4 border-t border-[#30363d] flex justify-end gap-3">
                        <button type="button" disabled={formSubmitting} onClick={() => { setShowEditPartnerModal(false); setEditingPartnerId(null); }} className="px-4 py-2 border border-[#30363d] rounded-lg text-sm text-[#8b949e] disabled:opacity-50">{t('cancel')}</button>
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
      </main>
      {/* Mobile Bottom Navigation Bar */}
      <div className="fixed bottom-0 left-0 right-0 h-16 bg-[#161b22] border-t border-[#30363d] flex items-center justify-around md:hidden no-print z-40 px-2">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer ${
            activeTab === 'dashboard' ? 'text-teal-400 font-bold' : 'text-[#8b949e] hover:text-[#f0f6fc]'
          }`}
        >
          <LayoutDashboard size={20} />
          <span className="text-[10px] mt-1">{t('dashboard')}</span>
        </button>
        
        <button
          onClick={() => setActiveTab('invoices')}
          className={`flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer ${
            activeTab === 'invoices' ? 'text-teal-400 font-bold' : 'text-[#8b949e] hover:text-[#f0f6fc]'
          }`}
        >
          <Receipt size={20} />
          <span className="text-[10px] mt-1">{locale === 'ar' ? 'الفواتير' : 'Invoices'}</span>
        </button>

        <button
          onClick={() => setActiveTab('products')}
          className={`flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer ${
            activeTab === 'products' ? 'text-teal-400 font-bold' : 'text-[#8b949e] hover:text-[#f0f6fc]'
          }`}
        >
          <Package size={20} />
          <span className="text-[10px] mt-1">{t('products')}</span>
        </button>

        {user.role === 'Administrator' && (
          <button
            onClick={() => setActiveTab('settings')}
            className={`flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer ${
              activeTab === 'settings' ? 'text-teal-400 font-bold' : 'text-[#8b949e] hover:text-[#f0f6fc]'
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
              <span className="font-bold">{(traceData.product.average_cost || 0).toFixed(2)} ₪</span>
            </div>
            <div>
              <span className="font-semibold block text-gray-500">{locale === 'ar' ? 'آخر سعر شراء:' : 'Last Purchase Price:'}</span>
              <span>{(traceData.product.last_purchase_price || 0).toFixed(2)} ₪</span>
            </div>
            <div>
              <span className="font-semibold block text-gray-500">{locale === 'ar' ? 'آخر سعر بيع:' : 'Last Sale Price:'}</span>
              <span>{(traceData.product.last_sale_price || 0).toFixed(2)} ₪</span>
            </div>
            <div>
              <span className="font-semibold block text-gray-500">{locale === 'ar' ? 'قيمة المخزون:' : 'Inventory Value:'}</span>
              <span className="font-bold">{(traceData.product.inventory_value || 0).toFixed(2)} ₪</span>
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
                    <td className="p-2 border border-gray-300 text-right">{(m.cost_price || 0).toFixed(2)} ₪</td>
                    <td className="p-2 border border-gray-300 text-right">{(m.sales_price || 0).toFixed(2)} ₪</td>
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
        setActiveTab={setActiveTab}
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
