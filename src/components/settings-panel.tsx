'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from './rtl-provider';
import { useTheme, THEME_PRESETS, ColorTheme, Theme } from './theme-provider';
import { 
  Settings, CheckCircle, AlertCircle, Building2, Image, 
  Paintbrush, Printer, Users, Database, Upload, Trash2, Globe, History, Hash, Eye
} from 'lucide-react';

import UserManagement from './user-management';
import BackupsManager from './backups-manager';
import RecycleBinManager from './recycle-bin-manager';
import { AuditLogPreviewModal, PrintLogPreviewModal } from './detail-preview-modals';

interface SettingsPanelProps {
  initialSubTab?: string;
}

export default function SettingsPanel({ initialSubTab }: SettingsPanelProps = {}) {
  const { locale, t } = useTranslation();
  const {
    theme,
    setTheme,
    primaryColor: ctxPrimaryColor,
    setPrimaryColor: setThemeColor,
    fontSize: ctxFontSize,
    setFontSize: setThemeSize,
    arabicFont: ctxArFont,
    setArabicFont: setThemeArFont,
    englishFont: ctxEnFont,
    setEnglishFont: setThemeEnFont,
    layoutStyle: ctxLayout,
    setLayoutStyle: setThemeLayout,
    customColors,
    setCustomColors
  } = useTheme();
  const [activeSubTab, setActiveSubTab] = useState<string>('general');

  // Audit Logs states
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');

  // Print Logs states
  const [printLogs, setPrintLogs] = useState<any[]>([]);
  const [loadingPrint, setLoadingPrint] = useState(false);
  const [printSearch, setPrintSearch] = useState('');
  const [selectedAuditLog, setSelectedAuditLog] = useState<any | null>(null);
  const [selectedPrintLog, setSelectedPrintLog] = useState<any | null>(null);

  // 0. Prefixes states
  const [prefixSales, setPrefixSales] = useState('INV-');
  const [prefixPurchase, setPrefixPurchase] = useState('PINV-');
  const [prefixReceipt, setPrefixReceipt] = useState('REC-');
  const [prefixPayment, setPrefixPayment] = useState('PAY-');
  const [prefixJournal, setPrefixJournal] = useState('JV-');
  const [prefixExpense, setPrefixExpense] = useState('EXP-');

  useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab as any);
    }
  }, [initialSubTab]);

  useEffect(() => {
    const handleSwitchSubTab = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.subTab) {
        setActiveSubTab(customEvent.detail.subTab);
      }
    };
    window.addEventListener('switch-settings-subtab', handleSwitchSubTab);
    return () => window.removeEventListener('switch-settings-subtab', handleSwitchSubTab);
  }, []);

  useEffect(() => {
    if (activeSubTab === 'audit_logs') {
      fetchAuditLogs();
    } else if (activeSubTab === 'print_logs') {
      fetchPrintLogs();
    }
  }, [activeSubTab]);

  const fetchAuditLogs = async () => {
    setLoadingAudit(true);
    try {
      const res = await fetch('/api/users/audit-logs');
      const data = await res.json();
      if (res.ok) {
        setAuditLogs(data.auditLogs || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAudit(false);
    }
  };

  const fetchPrintLogs = async () => {
    setLoadingPrint(true);
    try {
      const res = await fetch('/api/print-log');
      const data = await res.json();
      if (res.ok) {
        setPrintLogs(data.printLogs || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingPrint(false);
    }
  };

  // Loading & Alert States
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // 1. General Settings states
  const [storeName, setStoreName] = useState('');
  const [taxRate, setTaxRate] = useState('0.16');
  const [autoBackup, setAutoBackup] = useState('Yes');
  const [usdRate, setUsdRate] = useState('3.7');

  // Accounts configuration
  const [accounts, setAccounts] = useState<any[]>([]);
  const [salariesExpenseAccount, setSalariesExpenseAccount] = useState('5102');
  const [employeeAdvancesAccount, setEmployeeAdvancesAccount] = useState('1201');
  const [employeePayablesAccount, setEmployeePayablesAccount] = useState('2101');
  const [fixedAssetAccount, setFixedAssetAccount] = useState('1100');
  const [accumulatedDepreciationAccount, setAccumulatedDepreciationAccount] = useState('1101');
  const [depreciationExpenseAccount, setDepreciationExpenseAccount] = useState('5109');
  const [inventoryLossExpenseAccount, setInventoryLossExpenseAccount] = useState('5110');
  const [disposalGainAccount, setDisposalGainAccount] = useState('4003');
  const [disposalLossAccount, setDisposalLossAccount] = useState('5111');

  // 2. Company Info states
  const [companyNameAr, setCompanyNameAr] = useState('');
  const [companyNameEn, setCompanyNameEn] = useState('');
  const [companyPhone, setCompanyPhone] = useState('');
  const [companyMobile, setCompanyMobile] = useState('');
  const [companyEmail, setCompanyEmail] = useState('');
  const [companyWebsite, setCompanyWebsite] = useState('');
  const [companyAddressAr, setCompanyAddressAr] = useState('');
  const [companyAddressEn, setCompanyAddressEn] = useState('');
  const [companyTaxNumber, setCompanyTaxNumber] = useState('');
  const [companyCRNumber, setCompanyCRNumber] = useState('');
  const [companyDefaultCurrency, setCompanyDefaultCurrency] = useState('ILS');
  const [companyVatRate, setCompanyVatRate] = useState('0.16');
  const [companyInvoiceNotes, setCompanyInvoiceNotes] = useState('');
  const [companyReportFooterText, setCompanyReportFooterText] = useState('');

  // 3. Branding asset URLs
  const [companyLogo, setCompanyLogo] = useState('');
  const [companyStamp, setCompanyStamp] = useState('');
  const [invoiceWatermark, setInvoiceWatermark] = useState('');
  const [reportWatermark, setReportWatermark] = useState('');

  // Ref inputs for file uploads
  const logoInputRef = useRef<HTMLInputElement>(null);
  const stampInputRef = useRef<HTMLInputElement>(null);
  const invoiceWatermarkInputRef = useRef<HTMLInputElement>(null);
  const reportWatermarkInputRef = useRef<HTMLInputElement>(null);

  // 4. Theme & Appearance states
  const [themeMode, setThemeMode] = useState('Dark');
  const [presetTheme, setPresetTheme] = useState('Dark Premium');
  const [primaryColor, setPrimaryColor] = useState('#14b8a6');
  const [secondaryColor, setSecondaryColor] = useState('#f59e0b');
  const [accentColor, setAccentColor] = useState('#3b82f6');
  const [primaryLightColor, setPrimaryLightColor] = useState('rgba(20, 184, 166, 0.1)');
  const [primaryHoverColor, setPrimaryHoverColor] = useState('#0d9488');
  const [backgroundColor, setBackgroundColor] = useState('#0b0f19');
  const [surfaceColor, setSurfaceColor] = useState('#111827');
  const [hoverColor, setHoverColor] = useState('#1f2937');
  const [borderColor, setBorderColor] = useState('#374151');
  const [textColor, setTextColor] = useState('#e5e7eb');
  const [mutedColor, setMutedColor] = useState('#9ca3af');
  const [brightColor, setBrightColor] = useState('#f9fafb');

  // Overdue payment and credit limit settings states
  const [enablePaymentNotifs, setEnablePaymentNotifs] = useState('Yes');
  const [custOverdueDays, setCustOverdueDays] = useState('30');
  const [suppOverdueDays, setSuppOverdueDays] = useState('30');
  const [showUnpaid, setShowUnpaid] = useState('Yes');
  const [showPartial, setShowPartial] = useState('Yes');
  const [showCreditLimit, setShowCreditLimit] = useState('Yes');
  const [taxDefaultBehavior, setTaxDefaultBehavior] = useState('Enable');
  const [tableCount, setTableCount] = useState('10');
  const [receiptUploadRequired, setReceiptUploadRequired] = useState('Yes');
  const [sidebarStyle, setSidebarStyle] = useState('Dark');
  const [fontSize, setFontSize] = useState('Medium');
  const [arabicFont, setArabicFont] = useState('Cairo');
  const [englishFont, setEnglishFont] = useState('Inter');
  const [layoutStyle, setLayoutStyle] = useState('Comfortable');
  const [languageDirection, setLanguageDirection] = useState('RTL');

  // 5. Print & PDF settings states
  const [printPaperSize, setPrintPaperSize] = useState('A4');
  const [printShowLogo, setPrintShowLogo] = useState('Yes');
  const [printShowStamp, setPrintShowStamp] = useState('Yes');
  const [printShowWatermark, setPrintShowWatermark] = useState('No');
  const [printWatermarkOpacity, setPrintWatermarkOpacity] = useState('0.15');
  const [printHeaderLayout, setPrintHeaderLayout] = useState('Standard');
  const [printFooterLayout, setPrintFooterLayout] = useState('Standard');
  const [printShowSignatureArea, setPrintShowSignatureArea] = useState('Yes');
  const [printShowStampArea, setPrintShowStampArea] = useState('Yes');
  const [printShowPageNumbers, setPrintShowPageNumbers] = useState('Yes');
  const [printShowDate, setPrintShowDate] = useState('Yes');
  const [printShowPrintedBy, setPrintShowPrintedBy] = useState('Yes');

  // 6. Roles and Permissions Matrix State
  const [roles, setRoles] = useState<any[]>([]);
  const [allPermissions, setAllPermissions] = useState<any[]>([]);
  const [selectedRole, setSelectedRole] = useState('Administrator');
  const [rolePermissions, setRolePermissions] = useState<any[]>([]);

  useEffect(() => {
    fetchSettings();
    fetchRolesAndPermissions();
    fetchAccounts();
  }, []);

  useEffect(() => {
    if (allPermissions.length > 0) {
      filterRolePermissions(selectedRole, allPermissions);
    }
  }, [selectedRole]);

  const fetchAccounts = async () => {
    try {
      const res = await fetch('/api/accounts');
      const data = await res.json();
      if (res.ok) setAccounts(data.accounts || []);
    } catch (err) {
      console.error('Error fetching accounts:', err);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      if (res.ok && data.settings) {
        setStoreName(data.settings['Store Name'] || '');
        setTaxRate(data.settings['Tax Rate'] || '0.16');
        setAutoBackup(data.settings['Auto-Backup on Close'] || 'Yes');
        setUsdRate(data.usdExchangeRate ? String(data.usdExchangeRate) : '3.7');
        
        // Mappings
        setSalariesExpenseAccount(data.settings['Salaries Expense Account'] || '5102');
        setEmployeeAdvancesAccount(data.settings['Employee Advances Account'] || '1201');
        setEmployeePayablesAccount(data.settings['Employee Payables Account'] || '2101');
        setFixedAssetAccount(data.settings['Fixed Asset Account'] || '1100');
        setAccumulatedDepreciationAccount(data.settings['Accumulated Depreciation Account'] || '1101');
        setDepreciationExpenseAccount(data.settings['Depreciation Expense Account'] || '5109');
        setInventoryLossExpenseAccount(data.settings['Inventory Loss Expense Account'] || '5110');
        setDisposalGainAccount(data.settings['Disposal Gain Account'] || '4003');
        setDisposalLossAccount(data.settings['Disposal Loss Account'] || '5111');

        // Company Information
        setCompanyNameAr(data.settings['Company Name Arabic'] || '');
        setCompanyNameEn(data.settings['Company Name English'] || '');
        setCompanyPhone(data.settings['Company Phone'] || '');
        setCompanyMobile(data.settings['Company Mobile'] || '');
        setCompanyEmail(data.settings['Company Email'] || '');
        setCompanyWebsite(data.settings['Company Website'] || '');
        setCompanyAddressAr(data.settings['Company Address Arabic'] || '');
        setCompanyAddressEn(data.settings['Company Address English'] || '');
        setCompanyTaxNumber(data.settings['Company Tax Number'] || '');
        setCompanyCRNumber(data.settings['Company CR Number'] || '');
        setCompanyDefaultCurrency(data.settings['Company Default Currency'] || 'ILS');
        setCompanyVatRate(data.settings['Company VAT Rate'] || '0.16');
        setCompanyInvoiceNotes(data.settings['Company Invoice Notes'] || '');
        setCompanyReportFooterText(data.settings['Company Report Footer Text'] || '');

        // Branding images
        setCompanyLogo(data.settings['Company Logo'] || '');
        setCompanyStamp(data.settings['Company Stamp'] || '');
        setInvoiceWatermark(data.settings['Invoice Watermark'] || '');
        setReportWatermark(data.settings['Report Watermark'] || '');

        // Theme values
        const loadedTheme = data.settings['Theme Mode'] || 'Dark';
        const loadedPrimaryColor = data.settings['Primary Color'] || '#14b8a6';
        const loadedFontSize = data.settings['Font Size'] || 'Medium';
        const loadedArabicFont = data.settings['Arabic Font'] || 'Cairo';
        const loadedEnglishFont = data.settings['English Font'] || 'Inter';
        const loadedLayout = data.settings['Layout Style'] || 'Comfortable';
        const loadedCustomStr = data.settings['Theme Colors Custom'];

        let loadedCustomColors: ColorTheme | undefined = undefined;
        if (loadedCustomStr) {
          try {
            loadedCustomColors = JSON.parse(loadedCustomStr);
          } catch (e) {
            console.error('Failed to parse custom colors JSON in settings-panel:', e);
          }
        }

        setThemeMode(loadedTheme);
        setSidebarStyle(data.settings['Sidebar Style'] || 'Dark');
        setFontSize(loadedFontSize);
        setArabicFont(loadedArabicFont);
        setEnglishFont(loadedEnglishFont);
        setLayoutStyle(loadedLayout);
        setLanguageDirection(data.settings['Language Direction'] || 'RTL');

        // Resolve colors to load into states
        let resolvedColors: ColorTheme;
        if (loadedCustomColors) {
          resolvedColors = loadedCustomColors;
        } else {
          // Resolve preset based on theme mode
          const mode = loadedTheme === 'Light' ? 'Light' : 'Dark';
          resolvedColors = mode === 'Light' ? THEME_PRESETS['Blue Professional (Light)'] : THEME_PRESETS['Dark Premium'];
        }

        setPresetTheme(resolvedColors.preset || (loadedTheme === 'Light' ? 'Blue Professional' : 'Dark Premium'));
        setPrimaryColor(resolvedColors.primary);
        setSecondaryColor(resolvedColors.secondary);
        setAccentColor(resolvedColors.accent);
        setPrimaryLightColor(resolvedColors.primaryLight);
        setPrimaryHoverColor(resolvedColors.primaryHover);
        setBackgroundColor(resolvedColors.background);
        setSurfaceColor(resolvedColors.surface);
        setHoverColor(resolvedColors.hover);
        setBorderColor(resolvedColors.border);
        setTextColor(resolvedColors.text);
        setMutedColor(resolvedColors.muted);
        setBrightColor(resolvedColors.bright);

        setTheme(loadedTheme);
        setThemeColor(resolvedColors.primary);
        setThemeSize(loadedFontSize);
        setThemeArFont(loadedArabicFont);
        setThemeEnFont(loadedEnglishFont);
        setThemeLayout(loadedLayout);
        setCustomColors(loadedCustomColors);

        // Print values
        setPrintPaperSize(data.settings['Print Paper Size'] || 'A4');
        setPrintShowLogo(data.settings['Print Show Logo'] || 'Yes');
        setPrintShowStamp(data.settings['Print Show Stamp'] || 'Yes');
        setPrintShowWatermark(data.settings['Print Show Watermark'] || 'No');
        setPrintWatermarkOpacity(data.settings['Print Watermark Opacity'] || '0.15');
        setPrintHeaderLayout(data.settings['Print Header Layout'] || 'Standard');
        setPrintFooterLayout(data.settings['Print Footer Layout'] || 'Standard');
        setPrintShowSignatureArea(data.settings['Print Show Signature Area'] || 'Yes');
        setPrintShowStampArea(data.settings['Print Show Stamp Area'] || 'Yes');
        setPrintShowPageNumbers(data.settings['Print Show Page Numbers'] || 'Yes');
        setPrintShowDate(data.settings['Print Show Date'] || 'Yes');
        setPrintShowPrintedBy(data.settings['Print Show Printed By'] || 'Yes');

        setPrefixSales(data.settings['Prefix Sales Invoice'] || 'INV-');
        setPrefixPurchase(data.settings['Prefix Purchase Invoice'] || 'PINV-');
        setPrefixReceipt(data.settings['Prefix Receipt Voucher'] || 'REC-');
        setPrefixPayment(data.settings['Prefix Payment Voucher'] || 'PAY-');
        setPrefixJournal(data.settings['Prefix Journal Voucher'] || 'JV-');
        setPrefixExpense(data.settings['Prefix Expense'] || 'EXP-');

        // Load payment notifications settings
        setEnablePaymentNotifs(data.settings['Enable Payment Notifications'] || 'Yes');
        setCustOverdueDays(data.settings['Customer Overdue Days Threshold'] || '30');
        setSuppOverdueDays(data.settings['Supplier Overdue Days Threshold'] || '30');
        setShowUnpaid(data.settings['Show Unpaid Invoices'] || 'Yes');
        setShowPartial(data.settings['Show Partial Invoices'] || 'Yes');
        setShowCreditLimit(data.settings['Show Credit Limit Warnings'] || 'Yes');
        setTaxDefaultBehavior(data.settings['Tax Default Behavior'] || 'Enable');
        setTableCount(data.settings['Table Count'] || '10');
        setReceiptUploadRequired(data.settings['Receipt Upload Required'] || 'Yes');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchRolesAndPermissions = async () => {
    try {
      const res = await fetch('/api/roles');
      const data = await res.json();
      if (res.ok) {
        setRoles(data.roles || []);
        setAllPermissions(data.permissions || []);
        filterRolePermissions(selectedRole, data.permissions || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filterRolePermissions = (role: string, permissionsList: any[]) => {
    const modules = [
      'Products', 'Customers', 'Suppliers', 'Sales_Invoices', 'Purchase_Invoices', 
      'Chart_of_Accounts', 'Journal_Entries', 'Cashbox', 'Expenses', 'Reports', 'Settings', 'Backups',
      'Manufacturing', 'Restaurant_Tables', 'Sales_Discount', 'Sales_Tax', 'Table_Pay', 'Table_Receipt'
    ];
    
    const matrix = modules.map(mod => {
      const existing = permissionsList.find(p => p.role === role && p.module_name === mod);
      return existing ? { ...existing } : {
        role,
        module_name: mod,
        can_view: 'No',
        can_add: 'No',
        can_edit: 'No',
        can_delete: 'No',
        can_print: 'No',
        can_export: 'No'
      };
    });
    
    setRolePermissions(matrix);
  };

  const handleTogglePermission = (moduleName: string, action: string) => {
    setRolePermissions(prev => prev.map(p => {
      if (p.module_name === moduleName) {
        const col = `can_${action}`;
        return {
          ...p,
          [col]: p[col] === 'Yes' ? 'No' : 'Yes'
        };
      }
      return p;
    }));
  };

  const handleSavePermissions = async () => {
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await fetch('/api/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: selectedRole,
          permissions: rolePermissions
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to save permissions');
      setSuccess(locale === 'ar' ? 'تم تحديث صلاحيات الدور بنجاح' : 'Role permissions updated successfully');
      await fetchRolesAndPermissions();
    } catch (err: any) {
      setError(err.message || 'Error saving permissions');
    } finally {
      setLoading(false);
    }
  };

  const handlePresetChange = (presetName: string, activeMode: string) => {
    setPresetTheme(presetName);
    if (presetName === 'Custom') return;

    let resolvedMode = activeMode;
    if (activeMode === 'System') {
      resolvedMode = (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'Dark' : 'Light';
    }

    let presetKey = `${presetName} (${resolvedMode})`;
    if (presetName === 'Dark Premium') {
      presetKey = 'Dark Premium';
    }

    const presetColors = THEME_PRESETS[presetKey];
    if (presetColors) {
      setPrimaryColor(presetColors.primary);
      setPrimaryHoverColor(presetColors.primaryHover);
      setPrimaryLightColor(presetColors.primaryLight);
      setSecondaryColor(presetColors.secondary);
      setAccentColor(presetColors.accent);
      setBackgroundColor(presetColors.background);
      setSurfaceColor(presetColors.surface);
      setHoverColor(presetColors.hover);
      setBorderColor(presetColors.border);
      setTextColor(presetColors.text);
      setMutedColor(presetColors.muted);
      setBrightColor(presetColors.bright);
    }
  };

  const handleColorChange = (setter: React.Dispatch<React.SetStateAction<string>>, val: string) => {
    setter(val);
    setPresetTheme('Custom');
  };

  const handleThemeModeChange = (newMode: string) => {
    setThemeMode(newMode);
    setTheme(newMode as Theme);
    if (presetTheme !== 'Custom') {
      handlePresetChange(presetTheme, newMode);
    }
  };

  const handleResetTheme = () => {
    setThemeMode('Dark');
    setTheme('Dark');
    setPrimaryColor('#14b8a6');
    setPrimaryHoverColor('#0d9488');
    setPrimaryLightColor('rgba(20, 184, 166, 0.1)');
    setSecondaryColor('#f59e0b');
    setAccentColor('#3b82f6');
    setBackgroundColor('#0b0f19');
    setSurfaceColor('#111827');
    setHoverColor('#1f2937');
    setBorderColor('#374151');
    setTextColor('#e5e7eb');
    setMutedColor('#9ca3af');
    setBrightColor('#f9fafb');
    setPresetTheme('Dark Premium');
  };

  const isValidHex = (hex: string) => /^#[0-9A-F-a-f]{6}$/.test(hex);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    if (activeSubTab === 'theme') {
      if (!isValidHex(primaryColor) || !isValidHex(secondaryColor) || !isValidHex(accentColor) ||
          !isValidHex(backgroundColor) || !isValidHex(surfaceColor) || !isValidHex(borderColor) ||
          !isValidHex(textColor) || !isValidHex(mutedColor) || !isValidHex(brightColor)) {
        setError(locale === 'ar' ? 'الرجاء إدخال ألوان صالحة بصيغة Hex (مثال: #FFFFFF)' : 'Please enter valid hex colors (e.g. #FFFFFF)');
        setLoading(false);
        return;
      }
    }

    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeName,
          taxRate,
          autoBackup,
          usdExchangeRate: Number(usdRate),
          'Tax Default Behavior': taxDefaultBehavior,
          'Table Count': tableCount,
          'Receipt Upload Required': receiptUploadRequired,
          'Prefix Sales Invoice': prefixSales,
          'Prefix Purchase Invoice': prefixPurchase,
          'Prefix Receipt Voucher': prefixReceipt,
          'Prefix Payment Voucher': prefixPayment,
          'Prefix Journal Voucher': prefixJournal,
          'Prefix Expense': prefixExpense,

          // Save payment notifications settings
          'Enable Payment Notifications': enablePaymentNotifs,
          'Customer Overdue Days Threshold': custOverdueDays,
          'Supplier Overdue Days Threshold': suppOverdueDays,
          'Show Unpaid Invoices': showUnpaid,
          'Show Partial Invoices': showPartial,
          'Show Credit Limit Warnings': showCreditLimit,
          salariesExpenseAccount,
          employeeAdvancesAccount,
          employeePayablesAccount,
          fixedAssetAccount,
          accumulatedDepreciationAccount,
          depreciationExpenseAccount,
          inventoryLossExpenseAccount,
          disposalGainAccount,
          disposalLossAccount,

          // Company Information
          'Company Name Arabic': companyNameAr,
          'Company Name English': companyNameEn,
          'Company Phone': companyPhone,
          'Company Mobile': companyMobile,
          'Company Email': companyEmail,
          'Company Website': companyWebsite,
          'Company Address Arabic': companyAddressAr,
          'Company Address English': companyAddressEn,
          'Company Tax Number': companyTaxNumber,
          'Company CR Number': companyCRNumber,
          'Company Default Currency': companyDefaultCurrency,
          'Company VAT Rate': companyVatRate,
          'Company Invoice Notes': companyInvoiceNotes,
          'Company Report Footer Text': companyReportFooterText,

          // Theme Settings
          'Theme Mode': themeMode,
          'Primary Color': primaryColor,
          'Sidebar Style': sidebarStyle,
          'Font Size': fontSize,
          'Arabic Font': arabicFont,
          'English Font': englishFont,
          'Layout Style': layoutStyle,
          'Language Direction': languageDirection,
          'Theme Preset': presetTheme,
          'Theme Colors Custom': JSON.stringify({
            primary: primaryColor,
            primaryHover: primaryHoverColor,
            primaryLight: primaryLightColor,
            secondary: secondaryColor,
            accent: accentColor,
            background: backgroundColor,
            surface: surfaceColor,
            hover: hoverColor,
            border: borderColor,
            text: textColor,
            muted: mutedColor,
            bright: brightColor,
            preset: presetTheme,
            mode: themeMode === 'Light' ? 'Light' : 'Dark'
          }),

          // Print Settings
          'Print Paper Size': printPaperSize,
          'Print Show Logo': printShowLogo,
          'Print Show Stamp': printShowStamp,
          'Print Show Watermark': printShowWatermark,
          'Print Watermark Opacity': printWatermarkOpacity,
          'Print Show Signature Area': printShowSignatureArea,
          'Print Show Stamp Area': printShowStampArea,
          'Print Show Page Numbers': printShowPageNumbers,
          'Print Show Date': printShowDate,
          'Print Show Printed By': printShowPrintedBy,
          'Print Header Layout': printHeaderLayout,
          'Print Footer Layout': printFooterLayout,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to save settings');

      setSuccess(t('success'));
      await fetchSettings();

      // Trigger hot reload of theme configuration locally on the page window
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('themeChanged'));
      }
    } catch (err: any) {
      setError(err.message || 'Error saving settings');
    } finally {
      setLoading(false);
    }
  };

  // Upload branding file handler
  const handleUploadBranding = async (entityId: string, file: File) => {
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('entityType', 'branding');
      formData.append('entityId', entityId);

      const res = await fetch('/api/uploads', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Upload failed');

      setSuccess(locale === 'ar' ? 'تم رفع الملف وحفظ مسار الهوية بنجاح' : 'Branding asset uploaded and saved');
      
      // Update local state URL
      if (entityId === 'logo') setCompanyLogo(data.fileUrl);
      else if (entityId === 'stamp') setCompanyStamp(data.fileUrl);
      else if (entityId === 'invoice_watermark') setInvoiceWatermark(data.fileUrl);
      else if (entityId === 'report_watermark') setReportWatermark(data.fileUrl);

    } catch (err: any) {
      setError(err.message || 'Upload error');
    } finally {
      setLoading(false);
    }
  };

  // Remove branding file setting handler
  const handleRemoveBranding = async (entityId: string) => {
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const settingName = entityId === 'logo' ? 'Company Logo' :
                          entityId === 'stamp' ? 'Company Stamp' :
                          entityId === 'invoice_watermark' ? 'Invoice Watermark' :
                          entityId === 'report_watermark' ? 'Report Watermark' : entityId;
      
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [settingName]: '' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Removal failed');

      setSuccess(locale === 'ar' ? 'تم حذف الملف بنجاح من الإعدادات' : 'Branding asset removed from settings');

      if (entityId === 'logo') setCompanyLogo('');
      else if (entityId === 'stamp') setCompanyStamp('');
      else if (entityId === 'invoice_watermark') setInvoiceWatermark('');
      else if (entityId === 'report_watermark') setReportWatermark('');

    } catch (err: any) {
      setError(err.message || 'Removal error');
    } finally {
      setLoading(false);
    }
  };

  const subTabs = [
    { id: 'general', labelAr: 'الإعدادات العامة', labelEn: 'General Settings', icon: Settings },
    { id: 'company_info', labelAr: 'بيانات الشركة', labelEn: 'Company Information', icon: Building2 },
    { id: 'branding', labelAr: 'هوية الشركة', labelEn: 'Company Branding', icon: Image },
    { id: 'theme', labelAr: 'المظهر والثيم', labelEn: 'Theme & Appearance', icon: Paintbrush },
    { id: 'print', labelAr: 'إعدادات الطباعة و PDF', labelEn: 'Print & PDF Settings', icon: Printer },
    { id: 'prefixes', labelAr: 'ترميز المستندات', labelEn: 'Document Prefixes', icon: Hash },
    { id: 'users', labelAr: 'المستخدمون والصلاحيات', labelEn: 'Users & Permissions', icon: Users },
    { id: 'backups', labelAr: 'النسخ الاحتياطي', labelEn: 'Backup Settings', icon: Database },
    { id: 'recycle-bin', labelAr: 'المحذوفات', labelEn: 'Deleted Records', icon: Trash2 },
    { id: 'audit_logs', labelAr: 'سجل العمليات', labelEn: 'Audit Logs', icon: History },
    { id: 'print_logs', labelAr: 'سجل الطباعة', labelEn: 'Print Logs', icon: Printer }
  ];

  return (
    <div className="p-6 rounded-xl border border-[#30363d] bg-[#161b22] shadow-lg space-y-6 text-start no-print">
      {/* Header */}
      <div className="border-b border-[#30363d] pb-4 flex items-center gap-2">
        <Settings className="text-teal-400" />
        <div>
          <h2 className="text-xl font-bold text-[#f0f6fc]">{t('settings')}</h2>
          <p className="text-xs text-[#8b949e] mt-1">
            {locale === 'ar' ? 'تهيئة المتجر والمستندات والضرائب والرواتب والأصول وهوية المطبوعات' : 'Configure company branding, invoice watermarks, themes, page sizes and roles'}
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2 animate-pulse">
          <AlertCircle size={14} className="flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      
      {success && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle size={14} className="flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Sub-tabs selector */}
      <div className="flex flex-wrap border-b border-[#30363d] gap-2 pb-1">
        {subTabs.map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => { setActiveSubTab(tab.id as any); setError(''); setSuccess(''); }}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
                activeSubTab === tab.id 
                  ? 'border-teal-400 text-teal-400 bg-teal-400/5' 
                  : 'border-transparent text-[#8b949e] hover:text-[#f0f6fc] hover:bg-[#21262d]/30'
              }`}
            >
              <Icon size={14} />
              <span>{locale === 'ar' ? tab.labelAr : tab.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* General & Account Settings Tab */}
      {activeSubTab === 'general' && (
        <form onSubmit={handleSaveSettings} className="space-y-6 max-w-2xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'اسم المتجر / المعرض الافتراضي' : 'Default Store / Outlet Name'}
              </label>
              <input
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'نسبة ضريبة القيمة المضافة الافتراضية' : 'Default VAT Tax Rate (e.g. 0.16)'}
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'سعر صرف الدولار مقابل الشيكل' : 'USD Exchange Rate (ILS / USD)'}
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={usdRate}
                onChange={(e) => setUsdRate(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'نسخ احتياطي تلقائي لقاعدة البيانات عند الخروج' : 'Auto-Backup on Session Close'}
              </label>
              <select
                value={autoBackup}
                onChange={(e) => setAutoBackup(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
              >
                <option value="Yes">{locale === 'ar' ? 'تفعيل / Yes' : 'Yes'}</option>
                <option value="No">{locale === 'ar' ? 'تعطيل / No' : 'No'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'سلوك الضريبة الافتراضي في الكاشير' : 'POS Tax Default Behavior'}
              </label>
              <select
                value={taxDefaultBehavior}
                onChange={(e) => setTaxDefaultBehavior(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
              >
                <option value="Enable">{locale === 'ar' ? 'تطبيق الضريبة تلقائياً / Enable' : 'Enable'}</option>
                <option value="Disable">{locale === 'ar' ? 'عدم تطبيق الضريبة / Disable' : 'Disable'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'عدد طاولات صالة الطعام بالمطعم' : 'Restaurant Table Count'}
              </label>
              <input
                type="number"
                min="1"
                max="100"
                value={tableCount}
                onChange={(e) => setTableCount(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'اشتراط رفع إيصال التحويل البنكي لطاولات المطعم' : 'Require Bank Receipt Upload'}
              </label>
              <select
                value={receiptUploadRequired}
                onChange={(e) => setReceiptUploadRequired(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
              >
                <option value="Yes">{locale === 'ar' ? 'نعم / Yes' : 'Yes'}</option>
                <option value="No">{locale === 'ar' ? 'لا / No' : 'No'}</option>
              </select>
            </div>
          </div>

          <div className="border-t border-[#30363d] pt-4 space-y-4">
            <h4 className="text-sm font-bold text-teal-400">
              {locale === 'ar' ? 'ربط الحسابات المحاسبية الافتراضية' : 'Default Chart of Accounts Mappings'}
            </h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'حساب مصروف الرواتب والأجور' : 'Salaries Expense Account'}
                </label>
                <select
                  value={salariesExpenseAccount}
                  onChange={(e) => setSalariesExpenseAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'حساب مديني سلف الموظفين' : 'Employee Advances Account'}
                </label>
                <select
                  value={employeeAdvancesAccount}
                  onChange={(e) => setEmployeeAdvancesAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'حساب الرواتب مستحقة الدفع' : 'Employee Payables Account'}
                </label>
                <select
                  value={employeePayablesAccount}
                  onChange={(e) => setEmployeePayablesAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'حساب الأصول الثابتة الرئيسي' : 'Fixed Asset Account'}
                </label>
                <select
                  value={fixedAssetAccount}
                  onChange={(e) => setFixedAssetAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'حساب مجمع الاستهلاك المتراكم' : 'Accumulated Depreciation Account'}
                </label>
                <select
                  value={accumulatedDepreciationAccount}
                  onChange={(e) => setAccumulatedDepreciationAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'حساب مصروف استهلاك الأصول' : 'Depreciation Expense Account'}
                </label>
                <select
                  value={depreciationExpenseAccount}
                  onChange={(e) => setDepreciationExpenseAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'حساب فواقد وتوالف وعجز المخزون' : 'Inventory Loss Expense Account'}
                </label>
                <select
                  value={inventoryLossExpenseAccount}
                  onChange={(e) => setInventoryLossExpenseAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'حساب أرباح التخلص والاستبعاد للأصول' : 'Disposal Gain Account'}
                </label>
                <select
                  value={disposalGainAccount}
                  onChange={(e) => setDisposalGainAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'حساب خسائر التخلص والاستبعاد للأصول' : 'Disposal Loss Account'}
                </label>
                <select
                  value={disposalLossAccount}
                  onChange={(e) => setDisposalLossAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-[#30363d]">
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer font-sans"
            >
              {loading ? t('loading') : t('save')}
            </button>
          </div>
        </form>
      )}

      {/* Company Info Tab */}
      {activeSubTab === 'company_info' && (
        <form onSubmit={handleSaveSettings} className="space-y-6 max-w-2xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'اسم الشركة (عربي)' : 'Company Name (Arabic)'}</label>
              <input type="text" value={companyNameAr} onChange={(e) => setCompanyNameAr(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'اسم الشركة (إنجليزي)' : 'Company Name (English)'}</label>
              <input type="text" value={companyNameEn} onChange={(e) => setCompanyNameEn(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'رقم الهاتف الأرضي' : 'Phone'}</label>
              <input type="text" value={companyPhone} onChange={(e) => setCompanyPhone(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'رقم الجوال' : 'Mobile Phone'}</label>
              <input type="text" value={companyMobile} onChange={(e) => setCompanyMobile(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}</label>
              <input type="email" value={companyEmail} onChange={(e) => setCompanyEmail(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'الموقع الإلكتروني' : 'Website Link'}</label>
              <input type="text" value={companyWebsite} onChange={(e) => setCompanyWebsite(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'العنوان الجغرافي (عربي)' : 'Address (Arabic)'}</label>
              <input type="text" value={companyAddressAr} onChange={(e) => setCompanyAddressAr(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'العنوان الجغرافي (إنجليزي)' : 'Address (English)'}</label>
              <input type="text" value={companyAddressEn} onChange={(e) => setCompanyAddressEn(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'الرقم الضريبي / المشتغل المرخص' : 'Tax / VAT Number'}</label>
              <input type="text" value={companyTaxNumber} onChange={(e) => setCompanyTaxNumber(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'رقم السجل التجاري' : 'Commercial Registration (CR) No'}</label>
              <input type="text" value={companyCRNumber} onChange={(e) => setCompanyCRNumber(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'العملة الافتراضية للنظام' : 'Default Ledger Currency'}</label>
              <select value={companyDefaultCurrency} onChange={(e) => setCompanyDefaultCurrency(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                <option value="ILS">ש"ח / ILS</option>
                <option value="USD">$ / USD</option>
                <option value="JOD">JD / JOD</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'معدل الضريبة الافتراضي (%)' : 'VAT Percentage Rate'}</label>
              <input type="number" step="0.01" value={companyVatRate} onChange={(e) => setCompanyVatRate(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono" />
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'شروط وملاحظات الفواتير الافتراضية' : 'Default Sales Invoice Bottom Notes'}</label>
              <textarea rows={3} value={companyInvoiceNotes} onChange={(e) => setCompanyInvoiceNotes(e.target.value)} placeholder={locale === 'ar' ? 'تظهر في تذييل فواتير البيع للعملاء...' : 'Voucher terms and note footer...'} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-sans" />
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'تذييل التقارير المالية' : 'Financial Statement Footer Text'}</label>
              <input type="text" value={companyReportFooterText} onChange={(e) => setCompanyReportFooterText(e.target.value)} placeholder={locale === 'ar' ? 'تظهر في تذييل الميزانية العمومية وتقارير الأستاذ...' : 'Confidential: Al-Barakah Systems...'} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-sans" />
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-[#30363d]">
            <button type="submit" disabled={loading} className="px-6 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer font-sans">
              {loading ? t('loading') : t('save')}
            </button>
          </div>
        </form>
      )}

      {/* Company Branding Tab */}
      {activeSubTab === 'branding' && (
        <div className="space-y-6 max-w-2xl mx-auto text-start">
          <div className="bg-[#0d1117] border border-[#30363d] p-4 rounded-xl">
            <h4 className="text-sm font-bold text-teal-400 mb-2">{locale === 'ar' ? 'هوية ومطبوعات المؤسسة' : 'Company Branding Identity'}</h4>
            <p className="text-xs text-[#8b949e]">{locale === 'ar' ? 'قم برفع شعار المعرض وخاتم الاعتماد والخطوط المائية للفواتير والتقارير. سيتم استخدامها فقط عند تفعيلها.' : 'Attach high-resolution PNGs or transparent SVGs to brand invoices and ledger statements'}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Logo Upload Card */}
            <div className="p-4 rounded-xl border border-[#30363d] bg-[#0d1117] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#f0f6fc]">{locale === 'ar' ? 'شعار الشركة / Company Logo' : 'Company Logo'}</span>
                {companyLogo && (
                  <button type="button" onClick={() => handleRemoveBranding('logo')} className="text-red-400 hover:text-red-300 text-[10px] flex items-center gap-0.5"><Trash2 size={12} /> {locale === 'ar' ? 'إزالة' : 'Remove'}</button>
                )}
              </div>
              <div className="h-32 rounded-lg border-2 border-dashed border-[#30363d] flex items-center justify-center overflow-hidden bg-[#161b22] relative group">
                {companyLogo ? (
                  <img src={companyLogo} alt="Logo" className="max-h-full max-w-full object-contain" />
                ) : (
                  <div className="text-center p-4">
                    <Upload className="mx-auto text-[#8b949e] mb-1" size={20} />
                    <span className="text-[10px] text-[#8b949e]">{locale === 'ar' ? 'لا يوجد ملف / اسحب الشعار هنا' : 'Drop PNG / JPG logo'}</span>
                  </div>
                )}
                <input type="file" ref={logoInputRef} onChange={(e) => e.target.files && handleUploadBranding('logo', e.target.files[0])} accept="image/*" className="hidden" />
              </div>
              <button type="button" onClick={() => logoInputRef.current?.click()} className="w-full py-1.5 rounded bg-[#161b22] hover:bg-[#30363d] text-xs font-bold text-[#f0f6fc] border border-[#30363d] transition-all cursor-pointer font-sans">
                {companyLogo ? (locale === 'ar' ? 'استبدال الشعار' : 'Replace Logo') : (locale === 'ar' ? 'رفع شعار' : 'Upload Logo')}
              </button>
            </div>

            {/* Stamp Upload Card */}
            <div className="p-4 rounded-xl border border-[#30363d] bg-[#0d1117] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#f0f6fc]">{locale === 'ar' ? 'خاتم التوقيع والاعتماد / Company Stamp' : 'Company Stamp'}</span>
                {companyStamp && (
                  <button type="button" onClick={() => handleRemoveBranding('stamp')} className="text-red-400 hover:text-red-300 text-[10px] flex items-center gap-0.5"><Trash2 size={12} /> {locale === 'ar' ? 'إزالة' : 'Remove'}</button>
                )}
              </div>
              <div className="h-32 rounded-lg border-2 border-dashed border-[#30363d] flex items-center justify-center overflow-hidden bg-[#161b22] relative group">
                {companyStamp ? (
                  <img src={companyStamp} alt="Stamp" className="max-h-full max-w-full object-contain" />
                ) : (
                  <div className="text-center p-4">
                    <Upload className="mx-auto text-[#8b949e] mb-1" size={20} />
                    <span className="text-[10px] text-[#8b949e]">{locale === 'ar' ? 'لا يوجد ملف / اسحب الخاتم هنا' : 'Drop circular stamp'}</span>
                  </div>
                )}
                <input type="file" ref={stampInputRef} onChange={(e) => e.target.files && handleUploadBranding('stamp', e.target.files[0])} accept="image/*" className="hidden" />
              </div>
              <button type="button" onClick={() => stampInputRef.current?.click()} className="w-full py-1.5 rounded bg-[#161b22] hover:bg-[#30363d] text-xs font-bold text-[#f0f6fc] border border-[#30363d] transition-all cursor-pointer font-sans">
                {companyStamp ? (locale === 'ar' ? 'استبدال الخاتم' : 'Replace Stamp') : (locale === 'ar' ? 'رفع خاتم' : 'Upload Stamp')}
              </button>
            </div>

            {/* Invoice Watermark Upload Card */}
            <div className="p-4 rounded-xl border border-[#30363d] bg-[#0d1117] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#f0f6fc]">{locale === 'ar' ? 'العلامة المائية للفواتير / Invoice Watermark' : 'Invoice Watermark'}</span>
                {invoiceWatermark && (
                  <button type="button" onClick={() => handleRemoveBranding('invoice_watermark')} className="text-red-400 hover:text-red-300 text-[10px] flex items-center gap-0.5"><Trash2 size={12} /> {locale === 'ar' ? 'إزالة' : 'Remove'}</button>
                )}
              </div>
              <div className="h-32 rounded-lg border-2 border-dashed border-[#30363d] flex items-center justify-center overflow-hidden bg-[#161b22] relative group">
                {invoiceWatermark ? (
                  <img src={invoiceWatermark} alt="Watermark" className="max-h-full max-w-full object-contain opacity-40" />
                ) : (
                  <div className="text-center p-4">
                    <Upload className="mx-auto text-[#8b949e] mb-1" size={20} />
                    <span className="text-[10px] text-[#8b949e]">{locale === 'ar' ? 'لا يوجد ملف / اسحب الخلفية هنا' : 'Drop watermark logo'}</span>
                  </div>
                )}
                <input type="file" ref={invoiceWatermarkInputRef} onChange={(e) => e.target.files && handleUploadBranding('invoice_watermark', e.target.files[0])} accept="image/*" className="hidden" />
              </div>
              <button type="button" onClick={() => invoiceWatermarkInputRef.current?.click()} className="w-full py-1.5 rounded bg-[#161b22] hover:bg-[#30363d] text-xs font-bold text-[#f0f6fc] border border-[#30363d] transition-all cursor-pointer font-sans">
                {invoiceWatermark ? (locale === 'ar' ? 'استبدال العلامة' : 'Replace Watermark') : (locale === 'ar' ? 'رفع علامة مائية' : 'Upload Watermark')}
              </button>
            </div>

            {/* Report Watermark Upload Card */}
            <div className="p-4 rounded-xl border border-[#30363d] bg-[#0d1117] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#f0f6fc]">{locale === 'ar' ? 'العلامة المائية للتقارير / Report Watermark' : 'Report Watermark'}</span>
                {reportWatermark && (
                  <button type="button" onClick={() => handleRemoveBranding('report_watermark')} className="text-red-400 hover:text-red-300 text-[10px] flex items-center gap-0.5"><Trash2 size={12} /> {locale === 'ar' ? 'إزالة' : 'Remove'}</button>
                )}
              </div>
              <div className="h-32 rounded-lg border-2 border-dashed border-[#30363d] flex items-center justify-center overflow-hidden bg-[#161b22] relative group">
                {reportWatermark ? (
                  <img src={reportWatermark} alt="Watermark" className="max-h-full max-w-full object-contain opacity-40" />
                ) : (
                  <div className="text-center p-4">
                    <Upload className="mx-auto text-[#8b949e] mb-1" size={20} />
                    <span className="text-[10px] text-[#8b949e]">{locale === 'ar' ? 'لا يوجد ملف / اسحب الخلفية هنا' : 'Drop report watermark'}</span>
                  </div>
                )}
                <input type="file" ref={reportWatermarkInputRef} onChange={(e) => e.target.files && handleUploadBranding('report_watermark', e.target.files[0])} accept="image/*" className="hidden" />
              </div>
              <button type="button" onClick={() => reportWatermarkInputRef.current?.click()} className="w-full py-1.5 rounded bg-[#161b22] hover:bg-[#30363d] text-xs font-bold text-[#f0f6fc] border border-[#30363d] transition-all cursor-pointer font-sans">
                {reportWatermark ? (locale === 'ar' ? 'استبدال العلامة' : 'Replace Watermark') : (locale === 'ar' ? 'رفع علامة مائية' : 'Upload Watermark')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Theme & Appearance Tab */}
      {activeSubTab === 'theme' && (
        <form onSubmit={handleSaveSettings} className="space-y-6 max-w-2xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            {/* UI Mode Selection */}
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'وضع الألوان العام / Mode' : 'Theme Mode'}</label>
              <select value={themeMode} onChange={(e) => handleThemeModeChange(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                <option value="Dark">{locale === 'ar' ? 'داكن / Dark mode' : 'Dark Mode'}</option>
                <option value="Light">{locale === 'ar' ? 'مضيء / Light mode' : 'Light Mode'}</option>
                <option value="System">{locale === 'ar' ? 'تلقائي حسب النظام / System mode' : 'System Theme'}</option>
              </select>
            </div>

            {/* Presets Selector */}
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'ثيمات جاهزة مسبقاً / Presets' : 'Predefined Theme Presets'}</label>
              <select value={presetTheme} onChange={(e) => handlePresetChange(e.target.value, themeMode)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                <option value="Dark Premium">{locale === 'ar' ? 'ثيم داكن بريميوم / Dark Premium' : 'Dark Premium'}</option>
                <option value="Blue Professional">{locale === 'ar' ? 'أزرق احترافي / Blue Professional' : 'Blue Professional'}</option>
                <option value="Green Accounting">{locale === 'ar' ? 'أخضر محاسبي / Green Accounting' : 'Green Accounting'}</option>
                <option value="Purple Modern">{locale === 'ar' ? 'بنفسجي عصري / Purple Modern' : 'Purple Modern'}</option>
                <option value="Orange Retail">{locale === 'ar' ? 'برتقالي تجزئة / Orange Retail' : 'Orange Retail'}</option>
                <option value="Custom">{locale === 'ar' ? 'مخصص / Custom colors' : 'Custom Colors'}</option>
              </select>
            </div>

            {/* Sidebar Style Selection */}
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'ثيم الشريط الجانبي' : 'Sidebar Layout Style'}</label>
              <select value={sidebarStyle} onChange={(e) => setSidebarStyle(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                <option value="Dark">{locale === 'ar' ? 'شريط جانبي داكن' : 'Dark Sidebar'}</option>
                <option value="Light">{locale === 'ar' ? 'شريط جانبي مضيء' : 'Light Sidebar'}</option>
              </select>
            </div>

            {/* Base Font Size */}
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'حجم الخط الافتراضي للواجهات' : 'Base Font Size'}</label>
              <select value={fontSize} onChange={(e) => { const val = e.target.value; setFontSize(val); setThemeSize(val as any); }} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                <option value="Small">{locale === 'ar' ? 'صغير / Small' : 'Small'}</option>
                <option value="Medium">{locale === 'ar' ? 'متوسط / Medium' : 'Medium'}</option>
                <option value="Large">{locale === 'ar' ? 'كبير / Large' : 'Large'}</option>
              </select>
            </div>

            {/* Arabic UI Font */}
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'خط الواجهة العربية' : 'Arabic UI Font'}</label>
              <select value={arabicFont} onChange={(e) => { const val = e.target.value; setArabicFont(val); setThemeArFont(val); }} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                <option value="Cairo">Cairo (خط متوازن)</option>
                <option value="Tajawal">Tajawal (خط مستدير)</option>
                <option value="Almarai">Almarai (خط صحفي)</option>
              </select>
            </div>

            {/* English UI Font */}
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'خط الواجهة الإنجليزية' : 'English UI Font'}</label>
              <select value={englishFont} onChange={(e) => { const val = e.target.value; setEnglishFont(val); setThemeEnFont(val); }} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                <option value="Inter">Inter (Sans-serif)</option>
                <option value="Roboto">Roboto (Slab-serif)</option>
                <option value="Outfit">Outfit (Geometric)</option>
              </select>
            </div>

            {/* Spacing density */}
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'تباعد وترتيب العناصر بالواجهة' : 'UI Spacing Density'}</label>
              <select value={layoutStyle} onChange={(e) => { const val = e.target.value; setLayoutStyle(val); setThemeLayout(val as any); }} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                <option value="Comfortable">{locale === 'ar' ? 'مريح ومتباعد / Comfortable' : 'Comfortable'}</option>
                <option value="Compact">{locale === 'ar' ? 'مضغوط ومكثف / Compact' : 'Compact'}</option>
              </select>
            </div>

            {/* Direction */}
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'اتجاه الصفحة الافتراضي' : 'Default Language Direction'}</label>
              <select value={languageDirection} onChange={(e) => setLanguageDirection(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                <option value="RTL">{locale === 'ar' ? 'من اليمين لليسار (عربي) / RTL' : 'RTL (Arabic)'}</option>
                <option value="LTR">{locale === 'ar' ? 'من اليسار لليمين (إنجليزي) / LTR' : 'LTR (English)'}</option>
              </select>
            </div>

            {/* Color Shades Grid */}
            <div className="col-span-2 grid grid-cols-2 md:grid-cols-3 gap-4 p-4 rounded-xl border border-[#30363d] bg-[#0d1117]">
              <h4 className="col-span-2 md:col-span-3 text-xs font-bold text-teal-400 mb-2 border-b border-[#30363d] pb-2">
                {locale === 'ar' ? 'تخصيص الألوان يدويًا (وضع مخصص)' : 'Manual Color Customization (Custom Mode)'}
              </h4>
              
              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'اللون الرئيسي / Primary' : 'Primary Color'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={primaryColor} onChange={(e) => handleColorChange(setPrimaryColor, e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={primaryColor} onChange={(e) => handleColorChange(setPrimaryColor, e.target.value)} className="flex-1 px-2.5 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'تأثير التمرير الرئيسي / Primary Hover' : 'Primary Hover'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={primaryHoverColor} onChange={(e) => handleColorChange(setPrimaryHoverColor, e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={primaryHoverColor} onChange={(e) => handleColorChange(setPrimaryHoverColor, e.target.value)} className="flex-1 px-2.5 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'الخلفية الخفيفة للنشط / Light Primary' : 'Light Primary (active bg)'}</label>
                <input type="text" value={primaryLightColor} onChange={(e) => handleColorChange(setPrimaryLightColor, e.target.value)} className="w-full px-2.5 py-1.5 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc] font-mono focus:outline-none" />
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'اللون الثانوي / Secondary' : 'Secondary Color'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={secondaryColor} onChange={(e) => handleColorChange(setSecondaryColor, e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={secondaryColor} onChange={(e) => handleColorChange(setSecondaryColor, e.target.value)} className="flex-1 px-2.5 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'اللون المساعد / Accent' : 'Accent Color'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={accentColor} onChange={(e) => handleColorChange(setAccentColor, e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={accentColor} onChange={(e) => handleColorChange(setAccentColor, e.target.value)} className="flex-1 px-2.5 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'لون الخلفية الرئيسي / Base Background' : 'Base Background'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={backgroundColor} onChange={(e) => handleColorChange(setBackgroundColor, e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={backgroundColor} onChange={(e) => handleColorChange(setBackgroundColor, e.target.value)} className="flex-1 px-2.5 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'لون الكروت / Card Surface' : 'Card Surface'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={surfaceColor} onChange={(e) => handleColorChange(setSurfaceColor, e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={surfaceColor} onChange={(e) => handleColorChange(setSurfaceColor, e.target.value)} className="flex-1 px-2.5 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'لون التمرير بالجدول / Item Hover bg' : 'Item Hover bg'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={hoverColor} onChange={(e) => handleColorChange(setHoverColor, e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={hoverColor} onChange={(e) => handleColorChange(setHoverColor, e.target.value)} className="flex-1 px-2.5 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'لون الحدود / Border Base' : 'Border Base'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={borderColor} onChange={(e) => handleColorChange(setBorderColor, e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={borderColor} onChange={(e) => handleColorChange(setBorderColor, e.target.value)} className="flex-1 px-2.5 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'لون النص / Base Text' : 'Base Text'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={textColor} onChange={(e) => handleColorChange(setTextColor, e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={textColor} onChange={(e) => handleColorChange(setTextColor, e.target.value)} className="flex-1 px-2.5 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'النص الباهت / Muted Text' : 'Muted Text'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={mutedColor} onChange={(e) => handleColorChange(setMutedColor, e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={mutedColor} onChange={(e) => handleColorChange(setMutedColor, e.target.value)} className="flex-1 px-2.5 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'العناوين والنصوص العالية / Bright Text' : 'Bright Text'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={brightColor} onChange={(e) => handleColorChange(setBrightColor, e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={brightColor} onChange={(e) => handleColorChange(setBrightColor, e.target.value)} className="flex-1 px-2.5 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc] font-mono focus:outline-none" />
                </div>
              </div>
            </div>

            {/* Live Preview section */}
            <div className="col-span-2 pt-6 border-t border-[#30363d] space-y-4">
              <h4 className="text-xs font-bold text-teal-400">
                {locale === 'ar' ? 'معاينة حية للمظهر / Live Theme Preview' : 'Live Theme Preview'}
              </h4>
              <p className="text-[11px] text-[#8b949e]">
                {locale === 'ar' ? 'تظهر التعديلات أدناه مباشرة قبل الحفظ' : 'Draft colors apply instantly to components below before saving'}
              </p>

              <div 
                style={{
                  '--color-primary': primaryColor,
                  '--color-primary-hover': primaryHoverColor,
                  '--color-primary-light': primaryLightColor,
                  '--color-secondary': secondaryColor,
                  '--color-accent': accentColor,
                  '--bg-base': backgroundColor,
                  '--bg-surface': surfaceColor,
                  '--bg-hover': hoverColor,
                  '--border-base': borderColor,
                  '--text-base': textColor,
                  '--text-muted': mutedColor,
                  '--text-bright': brightColor,
                } as React.CSSProperties} 
                className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--text-base)] space-y-6 select-none shadow-xl font-sans"
              >
                
                {/* Header bar preview */}
                <div className="flex justify-between items-center bg-[var(--bg-surface)] p-3 rounded-lg border border-[var(--border-base)]">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded bg-teal-400 flex items-center justify-center text-xs font-bold text-black font-mono">الب</div>
                    <span className="text-xs font-bold text-[var(--text-bright)]">نظام البركة ERP</span>
                  </div>
                  <span className="text-[10px] text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded font-bold font-mono">Active Tab</span>
                </div>

                {/* Cards & Stats */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-base)] space-y-2">
                    <span className="text-[10px] text-[var(--text-muted)] font-bold uppercase">{locale === 'ar' ? 'إجمالي المبيعات' : 'Total Sales'}</span>
                    <div className="flex justify-between items-end">
                      <span className="text-md font-bold text-[var(--text-bright)] font-mono">₪ 45,280.00</span>
                      <span className="text-[9px] text-teal-400 font-bold font-mono">+12.4%</span>
                    </div>
                  </div>
                  <div className="bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-base)] space-y-2">
                    <span className="text-[10px] text-[var(--text-muted)] font-bold uppercase">{locale === 'ar' ? 'المصروفات التشغيلية' : 'Operating Expenses'}</span>
                    <div className="flex justify-between items-end">
                      <span className="text-md font-bold text-[var(--text-bright)] font-mono">₪ 8,140.00</span>
                      <span className="text-[9px] text-amber-400 font-bold font-mono">-4.2%</span>
                    </div>
                  </div>
                </div>

                {/* Buttons & Alerts */}
                <div className="flex flex-wrap gap-2 items-center">
                  <button type="button" className="px-3.5 py-1.5 rounded-lg bg-teal-400 text-black text-xs font-bold transition-all cursor-default">Primary Action</button>
                  <button type="button" className="px-3.5 py-1.5 rounded-lg border border-[var(--border-base)] text-[var(--text-base)] hover:bg-[var(--bg-hover)] text-xs font-bold transition-all cursor-default font-semibold">Secondary</button>
                  <span className="text-amber-400 text-xs font-bold bg-amber-500/10 px-3 py-1 rounded-lg border border-amber-500/20">Secondary Badge</span>
                  <span className="text-blue-400 text-xs font-bold bg-blue-400/10 px-3 py-1 rounded-lg border border-blue-500/20">Accent Alert</span>
                </div>

                {/* Table preview */}
                <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-surface)] text-[var(--text-base)]">
                  <table className="w-full text-[10px] text-start">
                    <thead className="bg-[var(--bg-hover)] text-[var(--text-muted)] font-bold">
                      <tr className="border-b border-[var(--border-base)]">
                        <th className="p-2 text-start">Item</th>
                        <th className="p-2 text-start">Qty</th>
                        <th className="p-2 text-start">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-[var(--border-base)] hover:bg-[var(--bg-hover)]">
                        <td className="p-2 font-bold text-teal-400">P1004</td>
                        <td className="p-2 font-mono">24 pcs</td>
                        <td className="p-2 text-teal-400 font-bold">In Stock</td>
                      </tr>
                      <tr className="hover:bg-[var(--bg-hover)]">
                        <td className="p-2 font-bold text-teal-400">P1005</td>
                        <td className="p-2 font-mono">2 pcs</td>
                        <td className="p-2 text-amber-400 font-bold">Low Stock</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

              </div>
            </div>

          </div>

          {/* Form Actions */}
          <div className="flex justify-between items-center pt-4 border-t border-[#30363d]">
            <button 
              type="button" 
              onClick={handleResetTheme} 
              className="px-4 py-2 rounded-lg border border-[#30363d] hover:bg-[#21262d] hover:text-[#f0f6fc] text-xs font-bold text-[#8b949e] transition-all cursor-pointer font-sans"
            >
              {locale === 'ar' ? 'إعادة تعيين الافتراضي' : 'Reset to Default Theme'}
            </button>
            <button 
              type="submit" 
              disabled={loading} 
              className="px-6 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer font-sans"
            >
              {loading ? t('loading') : t('save')}
            </button>
          </div>
        </form>
      )}

      {/* Print & PDF Tab */}
      {activeSubTab === 'print' && (
        <form onSubmit={handleSaveSettings} className="space-y-6 max-w-2xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'حجم ورق الطباعة الافتراضي' : 'Print Paper Size'}</label>
              <select value={printPaperSize} onChange={(e) => setPrintPaperSize(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                <option value="A4">A4 (Standard Document)</option>
                <option value="A5">A5 (Half standard)</option>
                <option value="Thermal">80mm Thermal Receipt (فاتورة كاشير)</option>
                <option value="Custom">Custom / حر</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'شفافية العلامة المائية للخلفية' : 'Watermark Logo Opacity (0.01 - 1.0)'}</label>
              <input type="number" step="0.01" min="0.01" max="1.0" value={printWatermarkOpacity} onChange={(e) => setPrintWatermarkOpacity(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'تخطيط وترتيب الترويسة' : 'Print Header Layout'}</label>
              <select value={printHeaderLayout} onChange={(e) => setPrintHeaderLayout(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                <option value="Standard">{locale === 'ar' ? 'ترويسة رسمية متكاملة' : 'Official Full Header'}</option>
                <option value="Simple">{locale === 'ar' ? 'مبسطة (الشعار والاسم فقط)' : 'Simple Logo & Name'}</option>
                <option value="Compact">{locale === 'ar' ? 'مكثفة (سطر واحد)' : 'Compact Single Row'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">{locale === 'ar' ? 'تخطيط وترتيب التذييل' : 'Print Footer Layout'}</label>
              <select value={printFooterLayout} onChange={(e) => setPrintFooterLayout(e.target.value)} className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none">
                <option value="Standard">{locale === 'ar' ? 'مع تذييل Note + هوية' : 'Detailed Notes & Brand'}</option>
                <option value="Simple">{locale === 'ar' ? 'مبسط (رقم الصفحة فقط)' : 'Simple Page Number'}</option>
              </select>
            </div>

            <div className="col-span-2 grid grid-cols-2 gap-3 p-4 rounded-xl border border-[#30363d] bg-[#0d1117]">
              <h4 className="col-span-2 text-xs font-bold text-teal-400 mb-1">{locale === 'ar' ? 'خيارات إظهار عناصر الهوية بالطباعة' : 'Print Display Component Configurations'}</h4>
              
              <div className="flex items-center gap-2">
                <select value={printShowLogo} onChange={(e) => setPrintShowLogo(e.target.value)} className="px-2 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[#8b949e]">{locale === 'ar' ? 'عرض الشعار بالترويسة' : 'Show Logo in Header'}</span>
              </div>

              <div className="flex items-center gap-2">
                <select value={printShowStamp} onChange={(e) => setPrintShowStamp(e.target.value)} className="px-2 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[#8b949e]">{locale === 'ar' ? 'عرض ختم المعرض' : 'Show Stamp Overlay'}</span>
              </div>

              <div className="flex items-center gap-2">
                <select value={printShowWatermark} onChange={(e) => setPrintShowWatermark(e.target.value)} className="px-2 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[#8b949e]">{locale === 'ar' ? 'عرض خلفية مائية للمستند' : 'Show Background Watermark'}</span>
              </div>

              <div className="flex items-center gap-2">
                <select value={printShowSignatureArea} onChange={(e) => setPrintShowSignatureArea(e.target.value)} className="px-2 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[#8b949e]">{locale === 'ar' ? 'إظهار مساحة التوقيعات' : 'Show Signatures Space'}</span>
              </div>

              <div className="flex items-center gap-2">
                <select value={printShowStampArea} onChange={(e) => setPrintShowStampArea(e.target.value)} className="px-2 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[#8b949e]">{locale === 'ar' ? 'إظهار مساحة الخاتم' : 'Show Stamp Space'}</span>
              </div>

              <div className="flex items-center gap-2">
                <select value={printShowPageNumbers} onChange={(e) => setPrintShowPageNumbers(e.target.value)} className="px-2 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[#8b949e]">{locale === 'ar' ? 'عرض أرقام الصفحات' : 'Show Page Numbers'}</span>
              </div>

              <div className="flex items-center gap-2">
                <select value={printShowDate} onChange={(e) => setPrintShowDate(e.target.value)} className="px-2 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[#8b949e]">{locale === 'ar' ? 'عرض تاريخ وقت الطباعة' : 'Show Print DateTime'}</span>
              </div>

              <div className="flex items-center gap-2">
                <select value={printShowPrintedBy} onChange={(e) => setPrintShowPrintedBy(e.target.value)} className="px-2 py-1 border border-[#30363d] bg-[#161b22] rounded text-xs text-[#f0f6fc]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[#8b949e]">{locale === 'ar' ? 'اسم المستخدم الطابع' : 'Show Printed By User'}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-[#30363d]">
            <button type="submit" disabled={loading} className="px-6 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer font-sans">
              {loading ? t('loading') : t('save')}
            </button>
          </div>
        </form>
      )}

      {/* Users & Permissions Tab */}
      {activeSubTab === 'users' && (
        <div className="space-y-6">
          <UserManagement />

          <div className="border-t border-[#30363d] my-6"></div>

          {/* Matrix permissions */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Settings className="text-teal-400" />
              <div>
                <h3 className="text-lg font-bold text-[#f0f6fc]">{locale === 'ar' ? 'صلاحيات المجموعات والأدوار' : 'Roles & Permissions Matrix'}</h3>
                <p className="text-xs text-[#8b949e]">{locale === 'ar' ? 'تعديل الصلاحيات التفصيلية للمجموعات والأدوار المتاحة بالشركة' : 'Configure access controls, printing, and exporting limits for user groups'}</p>
              </div>
            </div>

            {/* Selected Role tab selector */}
            <div className="flex flex-wrap gap-2 p-1.5 rounded-lg border border-[#30363d] bg-[#0d1117]">
              {roles.map(r => (
                <button
                  key={r.role}
                  type="button"
                  onClick={() => setSelectedRole(r.role)}
                  className={`px-3 py-1.5 text-xs rounded-md font-semibold transition-all cursor-pointer ${
                    selectedRole === r.role ? 'bg-teal-400 text-[#0d1117]' : 'text-[#8b949e] hover:text-[#f0f6fc]'
                  }`}
                >
                  {r.role}
                </button>
              ))}
            </div>

            {/* Matrix grid table */}
            <div className="border border-[#30363d] rounded-lg overflow-hidden bg-[#0d1117]">
              <table className="w-full text-xs">
                <thead className="bg-[#161b22] text-[#8b949e]">
                  <tr>
                    <th className="py-2 px-3 text-start font-sans">{locale === 'ar' ? 'الوحدة / الشاشة' : 'Module / Section'}</th>
                    <th className="py-2 px-3 text-center">{locale === 'ar' ? 'استعراض' : 'View'}</th>
                    <th className="py-2 px-3 text-center">{locale === 'ar' ? 'إضافة' : 'Add'}</th>
                    <th className="py-2 px-3 text-center">{locale === 'ar' ? 'تعديل' : 'Edit'}</th>
                    <th className="py-2 px-3 text-center">{locale === 'ar' ? 'حذف' : 'Delete'}</th>
                    <th className="py-2 px-3 text-center">{locale === 'ar' ? 'طباعة' : 'Print'}</th>
                    <th className="py-2 px-3 text-center">{locale === 'ar' ? 'تصدير' : 'Export'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#21262d]">
                  {rolePermissions.map(p => (
                    <tr key={p.module_name} className="hover:bg-[#161b22]/30 transition-all">
                      <td className="p-3 text-start font-bold text-teal-400 font-mono">{p.module_name}</td>
                      {['view', 'add', 'edit', 'delete', 'print', 'export'].map(act => {
                        const key = `can_${act}`;
                        const isChecked = p[key] === 'Yes';
                        return (
                          <td key={act} className="p-3 text-center">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={selectedRole === 'Administrator'}
                              onChange={() => handleTogglePermission(p.module_name, act)}
                              className="h-4 w-4 rounded border-[#30363d] bg-[#0d1117] text-teal-500 focus:ring-teal-500 cursor-pointer"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedRole !== 'Administrator' && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleSavePermissions}
                  className="px-6 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer font-sans"
                >
                  {loading ? t('loading') : (locale === 'ar' ? 'حفظ الصلاحيات' : 'Save Permissions')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Backups Tab */}
      {activeSubTab === 'backups' && (
        <BackupsManager />
      )}

      {/* Recycle Bin Tab */}
      {activeSubTab === 'recycle-bin' && (
        <RecycleBinManager />
      )}

      {/* Document Prefixes Tab */}
      {activeSubTab === 'prefixes' && (
        <form onSubmit={handleSaveSettings} className="space-y-6 max-w-2xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-fadeIn">
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'بادئة فاتورة المبيعات' : 'Sales Invoice Prefix'}
              </label>
              <input
                type="text"
                required
                value={prefixSales}
                onChange={(e) => setPrefixSales(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'بادئة فاتورة المشتريات' : 'Purchase Invoice Prefix'}
              </label>
              <input
                type="text"
                required
                value={prefixPurchase}
                onChange={(e) => setPrefixPurchase(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'بادئة سند القبض' : 'Receipt Voucher Prefix'}
              </label>
              <input
                type="text"
                required
                value={prefixReceipt}
                onChange={(e) => setPrefixReceipt(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'بادئة سند الصرف' : 'Payment Voucher Prefix'}
              </label>
              <input
                type="text"
                required
                value={prefixPayment}
                onChange={(e) => setPrefixPayment(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'بادئة سند القيد (اليومية)' : 'Journal Voucher Prefix'}
              </label>
              <input
                type="text"
                required
                value={prefixJournal}
                onChange={(e) => setPrefixJournal(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'بادئة سند مصروف' : 'Expense Prefix'}
              </label>
              <input
                type="text"
                required
                value={prefixExpense}
                onChange={(e) => setPrefixExpense(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
          
          {/* Payment notifications settings cards */}
          <div className="border-t border-[#30363d] pt-6 space-y-4">
            <h4 className="text-sm font-bold text-teal-400">
              {locale === 'ar' ? 'إشعارات الدفعات المتأخرة والديون والائتمان' : 'Overdue Payments & Debts Notification Settings'}
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'تفعيل إشعارات الذمم والدفعات' : 'Enable Payment Due Notifications'}
                </label>
                <select
                  value={enablePaymentNotifs}
                  onChange={(e) => setEnablePaymentNotifs(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                >
                  <option value="Yes">{locale === 'ar' ? 'نعم - تفعيل' : 'Yes - Enable'}</option>
                  <option value="No">{locale === 'ar' ? 'لا - تعطيل' : 'No - Disable'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'تحذير تجاوز الحد الائتماني' : 'Show Credit Limit Warnings'}
                </label>
                <select
                  value={showCreditLimit}
                  onChange={(e) => setShowCreditLimit(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                >
                  <option value="Yes">{locale === 'ar' ? 'نعم - إظهار' : 'Yes - Show'}</option>
                  <option value="No">{locale === 'ar' ? 'لا - إخفاء' : 'No - Hide'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'مهلة فواتير العملاء المتأخرة (أيام)' : 'Customer Overdue Days Threshold'}
                </label>
                <input
                  type="number"
                  value={custOverdueDays}
                  onChange={(e) => setCustOverdueDays(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'مهلة فواتير الموردين المتأخرة (أيام)' : 'Supplier Overdue Days Threshold'}
                </label>
                <input
                  type="number"
                  value={suppOverdueDays}
                  onChange={(e) => setSuppOverdueDays(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'إظهار الفواتير غير المدفوعة بالكامل' : 'Show Unpaid Invoices'}
                </label>
                <select
                  value={showUnpaid}
                  onChange={(e) => setShowUnpaid(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                >
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'إظهار الفواتير المدفوعة جزئياً' : 'Show Partial Invoices'}
                </label>
                <select
                  value={showPartial}
                  onChange={(e) => setShowPartial(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                >
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-4">
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer disabled:opacity-50"
            >
              {loading ? t('loading') : t('save')}
            </button>
          </div>
        </form>
      )}

      {/* Audit Logs Tab */}
      {activeSubTab === 'audit_logs' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <h3 className="text-sm font-bold text-teal-400">
              {locale === 'ar' ? 'سجل العمليات والرقابة (آخر 200 عملية)' : 'Audit Trail Logs (Last 200 Actions)'}
            </h3>
            <input
              type="text"
              placeholder={locale === 'ar' ? 'البحث في سجل العمليات...' : 'Search logs...'}
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              className="px-3 py-1 border border-[#30363d] bg-[#0d1117] rounded-lg text-xs text-[#f0f6fc] focus:outline-none focus:ring-2 focus:ring-teal-500 w-64 font-sans"
            />
          </div>

          <div className="border border-[#30363d] rounded-lg overflow-hidden bg-[#0d1117] overflow-x-auto">
            {loadingAudit ? (
              <p className="p-4 text-xs text-gray-400 text-center">{locale === 'ar' ? 'جاري تحميل السجلات...' : 'Loading audit logs...'}</p>
            ) : auditLogs.length === 0 ? (
              <p className="p-4 text-xs text-gray-400 text-center">{locale === 'ar' ? 'لا يوجد سجلات' : 'No audit log entries found.'}</p>
            ) : (
              <table className="w-full text-xs text-start">
                <thead className="bg-[#161b22] text-[#8b949e]">
                  <tr className="border-b border-[#30363d]">
                    <th className="py-2 px-3 text-start">ID</th>
                    <th className="py-2 px-3 text-start">{locale === 'ar' ? 'المستخدم' : 'Operator'}</th>
                    <th className="py-2 px-3 text-start">{locale === 'ar' ? 'نوع العملية' : 'Action'}</th>
                    <th className="py-2 px-3 text-start">{locale === 'ar' ? 'التفاصيل' : 'Details'}</th>
                    <th className="py-2 px-3 text-start">{locale === 'ar' ? 'التوقيت' : 'Timestamp'}</th>
                    <th className="py-2 px-3 text-center w-16">{locale === 'ar' ? 'عرض' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#21262d]">
                  {auditLogs
                    .filter(log => 
                      log.operator.toLowerCase().includes(auditSearch.toLowerCase()) ||
                      log.action_type.toLowerCase().includes(auditSearch.toLowerCase()) ||
                      (log.details && log.details.toLowerCase().includes(auditSearch.toLowerCase()))
                    )
                    .map(log => (
                      <tr key={log.id} className="hover:bg-[#161b22]/30">
                        <td className="p-2 text-[#8b949e] font-mono">{log.id}</td>
                        <td className="p-2 font-semibold text-teal-400">{log.operator}</td>
                        <td className="p-2 text-[#f0f6fc]">{log.action_type}</td>
                        <td className="p-2 text-gray-300 font-mono text-[11px] max-w-md truncate" title={log.details}>{log.details}</td>
                        <td className="p-2 text-[#8b949e] font-mono text-[11px]">{new Date(log.created_at).toLocaleString()}</td>
                        <td className="p-2 text-center">
                          <button
                            onClick={() => setSelectedAuditLog(log)}
                            className="p-1 rounded bg-teal-500/10 text-teal-400 hover:bg-teal-500/20 cursor-pointer"
                          >
                            <Eye size={12} />
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Print Logs Tab */}
      {activeSubTab === 'print_logs' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <h3 className="text-sm font-bold text-teal-400">
              {locale === 'ar' ? 'سجل طباعة وتصدير المستندات' : 'Document Print & PDF Export Logs'}
            </h3>
            <input
              type="text"
              placeholder={locale === 'ar' ? 'البحث في سجل الطباعة...' : 'Search print logs...'}
              value={printSearch}
              onChange={(e) => setPrintSearch(e.target.value)}
              className="px-3 py-1 border border-[#30363d] bg-[#0d1117] rounded-lg text-xs text-[#f0f6fc] focus:outline-none focus:ring-2 focus:ring-teal-500 w-64 font-sans"
            />
          </div>

          <div className="border border-[#30363d] rounded-lg overflow-hidden bg-[#0d1117] overflow-x-auto">
            {loadingPrint ? (
              <p className="p-4 text-xs text-gray-400 text-center">{locale === 'ar' ? 'جاري تحميل السجلات...' : 'Loading print logs...'}</p>
            ) : printLogs.length === 0 ? (
              <p className="p-4 text-xs text-gray-400 text-center">{locale === 'ar' ? 'لا يوجد سجلات طباعة' : 'No print log entries found.'}</p>
            ) : (
              <table className="w-full text-xs text-start">
                <thead className="bg-[#161b22] text-[#8b949e]">
                  <tr className="border-b border-[#30363d]">
                    <th className="py-2 px-3 text-start">ID</th>
                    <th className="py-2 px-3 text-start">{locale === 'ar' ? 'المستخدم' : 'Operator'}</th>
                    <th className="py-2 px-3 text-start">{locale === 'ar' ? 'نوع المستند' : 'Doc Type'}</th>
                    <th className="py-2 px-3 text-start">{locale === 'ar' ? 'رقم المستند' : 'Doc Number'}</th>
                    <th className="py-2 px-3 text-start">{locale === 'ar' ? 'نوع العملية' : 'Action'}</th>
                    <th className="py-2 px-3 text-start">{locale === 'ar' ? 'التوقيت' : 'Timestamp'}</th>
                    <th className="py-2 px-3 text-center w-16">{locale === 'ar' ? 'عرض' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#21262d]">
                  {printLogs
                    .filter(log => 
                      log.operator.toLowerCase().includes(printSearch.toLowerCase()) ||
                      log.document_type.toLowerCase().includes(printSearch.toLowerCase()) ||
                      log.document_number.toLowerCase().includes(printSearch.toLowerCase()) ||
                      log.action_type.toLowerCase().includes(printSearch.toLowerCase())
                    )
                    .map(log => (
                      <tr key={log.id} className="hover:bg-[#161b22]/30">
                        <td className="p-2 text-[#8b949e] font-mono">{log.id}</td>
                        <td className="p-2 font-semibold text-teal-400">{log.operator}</td>
                        <td className="p-2 text-[#f0f6fc]">{log.document_type}</td>
                        <td className="p-2 text-gray-300 font-mono">{log.document_number}</td>
                        <td className="p-2 font-semibold text-emerald-400">{log.action_type}</td>
                        <td className="p-2 text-[#8b949e] font-mono text-[11px]">{new Date(log.created_at).toLocaleString()}</td>
                        <td className="p-2 text-center">
                          <button
                            onClick={() => setSelectedPrintLog(log)}
                            className="p-1 rounded bg-teal-500/10 text-teal-400 hover:bg-teal-500/20 cursor-pointer"
                          >
                            <Eye size={12} />
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
      {selectedAuditLog && (
        <AuditLogPreviewModal
          log={selectedAuditLog}
          onClose={() => setSelectedAuditLog(null)}
        />
      )}

      {selectedPrintLog && (
        <PrintLogPreviewModal
          log={selectedPrintLog}
          onClose={() => setSelectedPrintLog(null)}
        />
      )}
    </div>
  );
}
