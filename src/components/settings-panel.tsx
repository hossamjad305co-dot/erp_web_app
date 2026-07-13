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
  const [allowNegativeStock, setAllowNegativeStock] = useState('No');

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

  // Theme Customization Stack & Helper States
  const [colorHistory, setColorHistory] = useState<any[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [themeJsonInput, setThemeJsonInput] = useState('');

  // Convert hex color to RGB
  const hexToRgb = (hex: string) => {
    const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
    const fullHex = hex.replace(shorthandRegex, (_: string, r: string, g: string, b: string) => r + r + g + g + b + b);
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(fullHex);
    return result ? {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16)
    } : { r: 0, g: 0, b: 0 };
  };

  // HSL Converter helpers
  const rgbToHsl = (r: number, g: number, b: number) => {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h /= 6;
    }
    return { h: h * 360, s: s * 100, l: l * 100 };
  };

  const hslToRgb = (h: number, s: number, l: number) => {
    h /= 360; s /= 100; l /= 100;
    let r = l, g = l, b = l;
    if (s !== 0) {
      const hue2rgb = (p: number, q: number, t: number) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
      };
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1/3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1/3);
    }
    return {
      r: Math.round(r * 255),
      g: Math.round(g * 255),
      b: Math.round(b * 255)
    };
  };

  const hexToHsl = (hex: string) => {
    const { r, g, b } = hexToRgb(hex);
    return rgbToHsl(r, g, b);
  };

  const hslToHex = (h: number, s: number, l: number) => {
    const { r, g, b } = hslToRgb(h, s, l);
    const toHex = (c: number) => {
      const hStr = c.toString(16);
      return hStr.length === 1 ? '0' + hStr : hStr;
    };
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  };

  // Luminance & Contrast
  const getLuminance = (hex: string) => {
    const { r, g, b } = hexToRgb(hex);
    const a = [r, g, b].map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
  };

  const getContrastRatio = (color1: string, color2: string) => {
    const lum1 = getLuminance(color1);
    const lum2 = getLuminance(color2);
    const brightest = Math.max(lum1, lum2);
    const darkest = Math.min(lum1, lum2);
    return (brightest + 0.05) / (darkest + 0.05);
  };

  // Auto-Fix contrast adjustment
  const autoFixContrast = (fgHex: string, bgHex: string, targetRatio: number = 4.5) => {
    let fgHsl = hexToHsl(fgHex);
    let bgHsl = hexToHsl(bgHex);
    let iterations = 0;
    while (getContrastRatio(hslToHex(fgHsl.h, fgHsl.s, fgHsl.l), hslToHex(bgHsl.h, bgHsl.s, bgHsl.l)) < targetRatio && iterations < 20) {
      iterations++;
      if (fgHsl.l > bgHsl.l) {
        fgHsl.l = Math.min(100, fgHsl.l + 3);
        bgHsl.l = Math.max(0, bgHsl.l - 3);
      } else {
        bgHsl.l = Math.min(100, bgHsl.l + 3);
        fgHsl.l = Math.max(0, fgHsl.l - 3);
      }
    }
    return {
      fg: hslToHex(fgHsl.h, fgHsl.s, fgHsl.l),
      bg: hslToHex(bgHsl.h, bgHsl.s, bgHsl.l)
    };
  };

  // Evaluate Theme Health parameters
  const evaluateThemeHealth = () => {
    let warnings: string[] = [];
    let healthScore = 100;
    
    // 1. Text vs Background
    const crTextBg = getContrastRatio(textColor, backgroundColor);
    if (crTextBg < 4.5) {
      warnings.push(locale === 'ar' 
        ? `تباين النص الأساسي مع الخلفية ضعيف (${crTextBg.toFixed(1)}:1). المطلوب: 4.5:1` 
        : `Base Text vs Background contrast is low (${crTextBg.toFixed(1)}:1). Required: 4.5:1`);
      healthScore -= crTextBg < 3.0 ? 30 : 15;
    }

    // 2. Primary Color vs Background
    const crPrimaryBg = getContrastRatio(primaryColor, backgroundColor);
    if (crPrimaryBg < 3.0) {
      warnings.push(locale === 'ar'
        ? `تباين اللون الرئيسي مع الخلفية ضعيف (${crPrimaryBg.toFixed(1)}:1). المطلوب: 3.0:1`
        : `Primary Color vs Background contrast is low (${crPrimaryBg.toFixed(1)}:1). Required: 3.0:1`);
      healthScore -= 15;
    }

    // 3. Text vs Card Surface
    const crTextSurface = getContrastRatio(textColor, surfaceColor);
    if (crTextSurface < 4.5) {
      warnings.push(locale === 'ar'
        ? `تباين النص الأساسي مع كروت الواجهة ضعيف (${crTextSurface.toFixed(1)}:1). المطلوب: 4.5:1`
        : `Base Text vs Card Surface contrast is low (${crTextSurface.toFixed(1)}:1). Required: 4.5:1`);
      healthScore -= crTextSurface < 3.0 ? 25 : 12;
    }

    // 4. Bright Text vs Card Surface
    const crBrightSurface = getContrastRatio(brightColor, surfaceColor);
    if (crBrightSurface < 4.5) {
      warnings.push(locale === 'ar'
        ? `تباين العناوين مع كروت الواجهة ضعيف (${crBrightSurface.toFixed(1)}:1). المطلوب: 4.5:1`
        : `Bright Text vs Card Surface contrast is low (${crBrightSurface.toFixed(1)}:1). Required: 4.5:1`);
      healthScore -= 10;
    }

    // 5. Muted Text vs Card Surface
    const crMutedSurface = getContrastRatio(mutedColor, surfaceColor);
    if (crMutedSurface < 3.0) {
      warnings.push(locale === 'ar'
        ? `تباين النص الباهت مع كروت الواجهة ضعيف (${crMutedSurface.toFixed(1)}:1). المطلوب: 3.0:1`
        : `Muted Text vs Card Surface contrast is low (${crMutedSurface.toFixed(1)}:1). Required: 3.0:1`);
      healthScore -= 10;
    }

    healthScore = Math.max(10, healthScore);
    const accessibilityScore = healthScore;
    const readabilityScore = Math.round(100 - (crTextBg < 4.5 ? 40 : 0) - (crTextSurface < 4.5 ? 40 : 0) - (crBrightSurface < 4.5 ? 20 : 0));
    const consistencyScore = Math.round(100 - (crPrimaryBg < 3.0 ? 50 : 0) - (crMutedSurface < 3.0 ? 50 : 0));
    const isWcagCompliant = crTextBg >= 4.5 && crTextSurface >= 4.5 && crPrimaryBg >= 3.0;

    return {
      warnings,
      healthScore,
      accessibilityScore,
      readabilityScore: Math.max(10, readabilityScore),
      consistencyScore: Math.max(10, consistencyScore),
      isWcagCompliant
    };
  };

  // Undo/Redo/Reset Actions
  const pushColorState = (newColors: any) => {
    const nextHistory = colorHistory.slice(0, historyIndex + 1);
    nextHistory.push(newColors);
    setColorHistory(nextHistory);
    setHistoryIndex(nextHistory.length - 1);
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      const prevIndex = historyIndex - 1;
      setHistoryIndex(prevIndex);
      applyColorObject(colorHistory[prevIndex]);
    }
  };

  const handleRedo = () => {
    if (historyIndex < colorHistory.length - 1) {
      const nextIndex = historyIndex + 1;
      setHistoryIndex(nextIndex);
      applyColorObject(colorHistory[nextIndex]);
    }
  };

  const applyColorObject = (colors: any) => {
    setPrimaryColor(colors.primary);
    setPrimaryHoverColor(colors.primaryHover);
    setPrimaryLightColor(colors.primaryLight);
    setSecondaryColor(colors.secondary);
    setAccentColor(colors.accent);
    setBackgroundColor(colors.background);
    setSurfaceColor(colors.surface);
    setHoverColor(colors.hover);
    setBorderColor(colors.border);
    setTextColor(colors.text);
    setMutedColor(colors.muted);
    setBrightColor(colors.bright);
    
    // Live update document element style properties
    if (typeof window !== 'undefined') {
      const docEl = document.documentElement;
      docEl.style.setProperty('--color-primary', colors.primary);
      docEl.style.setProperty('--color-primary-hover', colors.primaryHover);
      docEl.style.setProperty('--color-primary-light', colors.primaryLight);
      docEl.style.setProperty('--color-secondary', colors.secondary);
      docEl.style.setProperty('--color-accent', colors.accent);
      docEl.style.setProperty('--bg-base', colors.background);
      docEl.style.setProperty('--bg-surface', colors.surface);
      docEl.style.setProperty('--bg-hover', colors.hover);
      docEl.style.setProperty('--border-base', colors.border);
      docEl.style.setProperty('--text-base', colors.text);
      docEl.style.setProperty('--text-muted', colors.muted);
      docEl.style.setProperty('--text-bright', colors.bright);
    }
  };

  const handleAutoFixAll = () => {
    let newPrimary = primaryColor;
    let newBg = backgroundColor;
    let newSurface = surfaceColor;
    let newText = textColor;
    let newMuted = mutedColor;
    let newBright = brightColor;

    if (getContrastRatio(newText, newBg) < 4.5) {
      const fixed = autoFixContrast(newText, newBg, 4.5);
      newText = fixed.fg;
      newBg = fixed.bg;
    }
    if (getContrastRatio(newPrimary, newBg) < 3.0) {
      const fixed = autoFixContrast(newPrimary, newBg, 3.0);
      newPrimary = fixed.fg;
      newBg = fixed.bg;
    }
    if (getContrastRatio(newText, newSurface) < 4.5) {
      const fixed = autoFixContrast(newText, newSurface, 4.5);
      newText = fixed.fg;
      newSurface = fixed.bg;
    }
    if (getContrastRatio(newBright, newSurface) < 4.5) {
      const fixed = autoFixContrast(newBright, newSurface, 4.5);
      newBright = fixed.fg;
      newSurface = fixed.bg;
    }
    if (getContrastRatio(newMuted, newSurface) < 3.0) {
      const fixed = autoFixContrast(newMuted, newSurface, 3.0);
      newMuted = fixed.fg;
      newSurface = fixed.bg;
    }

    setPrimaryColor(newPrimary);
    setBackgroundColor(newBg);
    setSurfaceColor(newSurface);
    setTextColor(newText);
    setMutedColor(newMuted);
    setBrightColor(newBright);

    const primaryHsl = hexToHsl(newPrimary);
    const hoverHsl = { ...primaryHsl, l: Math.max(0, primaryHsl.l - 8) };
    const hoverHex = hslToHex(hoverHsl.h, hoverHsl.s, hoverHsl.l);
    const lightColor = `rgba(${hexToRgb(newPrimary).r}, ${hexToRgb(newPrimary).g}, ${hexToRgb(newPrimary).b}, 0.1)`;
    
    setPrimaryHoverColor(hoverHex);
    setPrimaryLightColor(lightColor);

    const updatedColors = {
      primary: newPrimary,
      primaryHover: hoverHex,
      primaryLight: lightColor,
      secondary: secondaryColor,
      accent: accentColor,
      background: newBg,
      surface: newSurface,
      hover: hoverColor,
      border: borderColor,
      text: newText,
      muted: newMuted,
      bright: newBright
    };

    applyColorObject(updatedColors);
    pushColorState(updatedColors);
  };

  const handleExportTheme = () => {
    const exportObj = {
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
      mode: themeMode
    };
    navigator.clipboard.writeText(JSON.stringify(exportObj, null, 2));
    alert(locale === 'ar' ? 'تم نسخ رمز المظهر بنجاح إلى الحافظة!' : 'Theme JSON copied to clipboard successfully!');
  };

  const handleImportTheme = () => {
    try {
      const parsed = JSON.parse(themeJsonInput);
      if (parsed.primary && parsed.background && parsed.surface) {
        const imported = {
          primary: parsed.primary,
          primaryHover: parsed.primaryHover || parsed.primary,
          primaryLight: parsed.primaryLight || 'rgba(20, 184, 166, 0.1)',
          secondary: parsed.secondary || '#f59e0b',
          accent: parsed.accent || '#3b82f6',
          background: parsed.background,
          surface: parsed.surface,
          hover: parsed.hover || parsed.surface,
          border: parsed.border || '#30363d',
          text: parsed.text || '#c9d1d9',
          muted: parsed.muted || '#8b949e',
          bright: parsed.bright || '#f0f6fc'
        };
        applyColorObject(imported);
        pushColorState(imported);
        if (parsed.preset) setPresetTheme(parsed.preset);
        if (parsed.mode) {
          setThemeMode(parsed.mode);
          setTheme(parsed.mode as Theme);
        }
        alert(locale === 'ar' ? 'تم استيراد المظهر وتطبيقه بنجاح!' : 'Theme imported and applied successfully!');
        setThemeJsonInput('');
      } else {
        alert(locale === 'ar' ? 'رمز المظهر غير صالح! يجب أن يحتوي على الألوان الأساسية.' : 'Invalid theme JSON! Must contain basic colors.');
      }
    } catch (e) {
      alert(locale === 'ar' ? 'فشل استيراد المظهر. تأكد من أن الرمز JSON صالح.' : 'Failed to import theme. Ensure the JSON is valid.');
    }
  };

  const onColorValChange = (setter: React.Dispatch<React.SetStateAction<string>>, fieldName: string, val: string) => {
    setter(val);
    setPresetTheme('Custom');
    if (typeof window !== 'undefined') {
      const docEl = document.documentElement;
      let varName = `--color-${fieldName}`;
      if (fieldName === 'background') varName = '--bg-base';
      else if (fieldName === 'surface') varName = '--bg-surface';
      else if (fieldName === 'hover') varName = '--bg-hover';
      else if (fieldName === 'border') varName = '--border-base';
      else if (fieldName === 'text') varName = '--text-base';
      else if (fieldName === 'muted') varName = '--text-muted';
      else if (fieldName === 'bright') varName = '--text-bright';
      docEl.style.setProperty(varName, val);
    }
  };

  const onColorPickerCommit = (fieldName: string, val: string) => {
    const updated: any = {};
    updated[fieldName] = val;
    if (fieldName === 'primary') {
      const primaryHsl = hexToHsl(val);
      const hoverHsl = { ...primaryHsl, l: Math.max(0, primaryHsl.l - 8) };
      const hoverHex = hslToHex(hoverHsl.h, hoverHsl.s, hoverHsl.l);
      const lightColor = `rgba(${hexToRgb(val).r}, ${hexToRgb(val).g}, ${hexToRgb(val).b}, 0.1)`;
      setPrimaryHoverColor(hoverHex);
      setPrimaryLightColor(lightColor);
      updated.primaryHover = hoverHex;
      updated.primaryLight = lightColor;
    }
    commitColorsToHistory(updated);
  };

  const commitColorsToHistory = (newColors: any) => {
    const updated = {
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
      ...newColors
    };
    pushColorState(updated);
  };

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('themeChanged'));
      }
    };
  }, []);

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
        setTaxRate(parseFloat(data.settings['Tax Rate'] || '0.16').toString());
        setAutoBackup(data.settings['Auto-Backup on Close'] || 'Yes');
        setUsdRate(data.usdExchangeRate ? parseFloat(data.usdExchangeRate).toString() : '3.7');
        setAllowNegativeStock(data.settings['Allow Negative Stock'] || 'No');
        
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
        setCompanyVatRate(parseFloat(data.settings['Company VAT Rate'] || '0.16').toString());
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

        const initialColors = {
          primary: resolvedColors.primary,
          primaryHover: resolvedColors.primaryHover,
          primaryLight: resolvedColors.primaryLight,
          secondary: resolvedColors.secondary,
          accent: resolvedColors.accent,
          background: resolvedColors.background,
          surface: resolvedColors.surface,
          hover: resolvedColors.hover,
          border: resolvedColors.border,
          text: resolvedColors.text,
          muted: resolvedColors.muted,
          bright: resolvedColors.bright
        };
        setColorHistory([initialColors]);
        setHistoryIndex(0);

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
    } else if (presetName === 'Linear') {
      presetKey = 'Linear (Dark)';
    } else if (presetName === 'Stripe') {
      presetKey = 'Stripe (Light)';
    } else if (presetName === 'Odoo') {
      presetKey = 'Odoo (Dark)';
    } else if (presetName === 'Microsoft Dynamics') {
      presetKey = 'Microsoft Dynamics (Light)';
    }

    const presetColors = THEME_PRESETS[presetKey];
    if (presetColors) {
      applyColorObject(presetColors);
      pushColorState(presetColors);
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
      
      const health = evaluateThemeHealth();
      if (!health.isWcagCompliant) {
        setError(locale === 'ar' 
          ? 'فشل الحفظ: تباين الألوان منخفض وغير متوافق مع معايير WCAG AA. يرجى تعديل الألوان أو استخدام الإصلاح التلقائي.' 
          : 'Save failed: Contrast is too low and does not comply with WCAG AA standards. Please adjust colors or use Auto-Fix.');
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
          'Allow Negative Stock': allowNegativeStock,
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
    <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start no-print">
      {/* Header */}
      <div className="border-b border-[var(--border-base)] pb-4 flex items-center gap-2">
        <Settings className="text-teal-400" />
        <div>
          <h2 className="text-xl font-bold text-[var(--text-bright)]">{t('settings')}</h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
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

      {/* Dynamic Category Sidebar & Layout */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-start">
        {/* Left-hand Navigation Sidebar */}
        <div className="md:col-span-1 flex flex-col space-y-1 bg-[var(--bg-base)]/40 p-3.5 rounded-xl border border-[var(--border-base)]">
          <span className="text-[10px] font-extrabold text-[var(--text-muted)] uppercase tracking-wider px-2 pb-2 border-b border-[var(--border-base)] mb-1.5">
            {locale === 'ar' ? 'تصنيفات الإدارة' : 'Settings Registry'}
          </span>
          {subTabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => { setActiveSubTab(tab.id as any); setError(''); setSuccess(''); }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer text-start ${
                  isActive 
                    ? 'bg-teal-400/10 text-teal-400 border border-teal-500/20 font-extrabold' 
                    : 'text-[var(--text-muted)] hover:text-[var(--text-bright)] hover:bg-[var(--bg-hover)]/30 border border-transparent'
                }`}
              >
                <Icon size={14} className={isActive ? 'text-teal-400' : 'text-[var(--text-muted)]'} />
                <span className="truncate">{locale === 'ar' ? tab.labelAr : tab.labelEn}</span>
              </button>
            );
          })}
        </div>

        {/* Right-hand Dynamic Canvas Content */}
        <div className="md:col-span-3 bg-[var(--bg-base)]/10 p-6 rounded-xl border border-[var(--border-base)] min-h-[500px] shadow-sm">
          {activeSubTab === 'general' && (
        <form onSubmit={handleSaveSettings} className="space-y-6 max-w-2xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'اسم المتجر / المعرض الافتراضي' : 'Default Store / Outlet Name'}
              </label>
              <input
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'نسبة ضريبة القيمة المضافة الافتراضية' : 'Default VAT Tax Rate (e.g. 0.16)'}
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'سعر صرف الدولار مقابل الشيكل' : 'USD Exchange Rate (ILS / USD)'}
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={usdRate}
                onChange={(e) => setUsdRate(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'نسخ احتياطي تلقائي لقاعدة البيانات عند الخروج' : 'Auto-Backup on Session Close'}
              </label>
              <select
                value={autoBackup}
                onChange={(e) => setAutoBackup(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
              >
                <option value="Yes">{locale === 'ar' ? 'تفعيل / Yes' : 'Yes'}</option>
                <option value="No">{locale === 'ar' ? 'تعطيل / No' : 'No'}</option>
              </select>
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'السماح بالبيع بالسالب (دون توفر مخزون)' : 'Allow Negative Stock Sales'}
              </label>
              <select
                value={allowNegativeStock}
                onChange={(e) => setAllowNegativeStock(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
              >
                <option value="Yes">{locale === 'ar' ? 'نعم (مسموح مع تحذير) / Yes' : 'Yes (Permitted with warning)'}</option>
                <option value="No">{locale === 'ar' ? 'لا (ممنوع) / No' : 'No (Blocked)'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'سلوك الضريبة الافتراضي في الكاشير' : 'POS Tax Default Behavior'}
              </label>
              <select
                value={taxDefaultBehavior}
                onChange={(e) => setTaxDefaultBehavior(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
              >
                <option value="Enable">{locale === 'ar' ? 'تطبيق الضريبة تلقائياً / Enable' : 'Enable'}</option>
                <option value="Disable">{locale === 'ar' ? 'عدم تطبيق الضريبة / Disable' : 'Disable'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'عدد طاولات صالة الطعام بالمطعم' : 'Restaurant Table Count'}
              </label>
              <input
                type="number"
                min="1"
                max="100"
                value={tableCount}
                onChange={(e) => setTableCount(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'اشتراط رفع إيصال التحويل البنكي لطاولات المطعم' : 'Require Bank Receipt Upload'}
              </label>
              <select
                value={receiptUploadRequired}
                onChange={(e) => setReceiptUploadRequired(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
              >
                <option value="Yes">{locale === 'ar' ? 'نعم / Yes' : 'Yes'}</option>
                <option value="No">{locale === 'ar' ? 'لا / No' : 'No'}</option>
              </select>
            </div>
          </div>

          <div className="border-t border-[var(--border-base)] pt-4 space-y-4">
            <h4 className="text-sm font-bold text-teal-400">
              {locale === 'ar' ? 'ربط الحسابات المحاسبية الافتراضية' : 'Default Chart of Accounts Mappings'}
            </h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'حساب مصروف الرواتب والأجور' : 'Salaries Expense Account'}
                </label>
                <select
                  value={salariesExpenseAccount}
                  onChange={(e) => setSalariesExpenseAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'حساب مديني سلف الموظفين' : 'Employee Advances Account'}
                </label>
                <select
                  value={employeeAdvancesAccount}
                  onChange={(e) => setEmployeeAdvancesAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'حساب الرواتب مستحقة الدفع' : 'Employee Payables Account'}
                </label>
                <select
                  value={employeePayablesAccount}
                  onChange={(e) => setEmployeePayablesAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'حساب الأصول الثابتة الرئيسي' : 'Fixed Asset Account'}
                </label>
                <select
                  value={fixedAssetAccount}
                  onChange={(e) => setFixedAssetAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'حساب مجمع الاستهلاك المتراكم' : 'Accumulated Depreciation Account'}
                </label>
                <select
                  value={accumulatedDepreciationAccount}
                  onChange={(e) => setAccumulatedDepreciationAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'حساب مصروف استهلاك الأصول' : 'Depreciation Expense Account'}
                </label>
                <select
                  value={depreciationExpenseAccount}
                  onChange={(e) => setDepreciationExpenseAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'حساب فواقد وتوالف وعجز المخزون' : 'Inventory Loss Expense Account'}
                </label>
                <select
                  value={inventoryLossExpenseAccount}
                  onChange={(e) => setInventoryLossExpenseAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'حساب أرباح التخلص والاستبعاد للأصول' : 'Disposal Gain Account'}
                </label>
                <select
                  value={disposalGainAccount}
                  onChange={(e) => setDisposalGainAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                >
                  {accounts.map(acc => (
                    <option key={acc.account_code} value={acc.account_code}>
                      {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'حساب خسائر التخلص والاستبعاد للأصول' : 'Disposal Loss Account'}
                </label>
                <select
                  value={disposalLossAccount}
                  onChange={(e) => setDisposalLossAccount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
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

          <div className="flex justify-end pt-4 border-t border-[var(--border-base)]">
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
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'اسم الشركة (عربي)' : 'Company Name (Arabic)'}</label>
              <input type="text" value={companyNameAr} onChange={(e) => setCompanyNameAr(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'اسم الشركة (إنجليزي)' : 'Company Name (English)'}</label>
              <input type="text" value={companyNameEn} onChange={(e) => setCompanyNameEn(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'رقم الهاتف الأرضي' : 'Phone'}</label>
              <input type="text" value={companyPhone} onChange={(e) => setCompanyPhone(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'رقم الجوال' : 'Mobile Phone'}</label>
              <input type="text" value={companyMobile} onChange={(e) => setCompanyMobile(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}</label>
              <input type="email" value={companyEmail} onChange={(e) => setCompanyEmail(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الموقع الإلكتروني' : 'Website Link'}</label>
              <input type="text" value={companyWebsite} onChange={(e) => setCompanyWebsite(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'العنوان الجغرافي (عربي)' : 'Address (Arabic)'}</label>
              <input type="text" value={companyAddressAr} onChange={(e) => setCompanyAddressAr(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'العنوان الجغرافي (إنجليزي)' : 'Address (English)'}</label>
              <input type="text" value={companyAddressEn} onChange={(e) => setCompanyAddressEn(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الرقم الضريبي / المشتغل المرخص' : 'Tax / VAT Number'}</label>
              <input type="text" value={companyTaxNumber} onChange={(e) => setCompanyTaxNumber(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'رقم السجل التجاري' : 'Commercial Registration (CR) No'}</label>
              <input type="text" value={companyCRNumber} onChange={(e) => setCompanyCRNumber(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'العملة الافتراضية للنظام' : 'Default Ledger Currency'}</label>
              <select value={companyDefaultCurrency} onChange={(e) => setCompanyDefaultCurrency(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                <option value="ILS">ש"ח / ILS</option>
                <option value="USD">$ / USD</option>
                <option value="JOD">JD / JOD</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'معدل الضريبة الافتراضي (%)' : 'VAT Percentage Rate'}</label>
              <input type="number" step="0.01" value={companyVatRate} onChange={(e) => setCompanyVatRate(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono" />
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'شروط وملاحظات الفواتير الافتراضية' : 'Default Sales Invoice Bottom Notes'}</label>
              <textarea rows={3} value={companyInvoiceNotes} onChange={(e) => setCompanyInvoiceNotes(e.target.value)} placeholder={locale === 'ar' ? 'تظهر في تذييل فواتير البيع للعملاء...' : 'Voucher terms and note footer...'} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-sans" />
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'تذييل التقارير المالية' : 'Financial Statement Footer Text'}</label>
              <input type="text" value={companyReportFooterText} onChange={(e) => setCompanyReportFooterText(e.target.value)} placeholder={locale === 'ar' ? 'تظهر في تذييل الميزانية العمومية وتقارير الأستاذ...' : 'Confidential: Al-Barakah Systems...'} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-sans" />
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-[var(--border-base)]">
            <button type="submit" disabled={loading} className="px-6 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer font-sans">
              {loading ? t('loading') : t('save')}
            </button>
          </div>
        </form>
      )}

      {/* Company Branding Tab */}
      {activeSubTab === 'branding' && (
        <div className="space-y-6 max-w-2xl mx-auto text-start">
          <div className="bg-[var(--bg-base)] border border-[var(--border-base)] p-4 rounded-xl">
            <h4 className="text-sm font-bold text-teal-400 mb-2">{locale === 'ar' ? 'هوية ومطبوعات المؤسسة' : 'Company Branding Identity'}</h4>
            <p className="text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'قم برفع شعار المعرض وخاتم الاعتماد والخطوط المائية للفواتير والتقارير. سيتم استخدامها فقط عند تفعيلها.' : 'Attach high-resolution PNGs or transparent SVGs to brand invoices and ledger statements'}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Logo Upload Card */}
            <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text-bright)]">{locale === 'ar' ? 'شعار الشركة / Company Logo' : 'Company Logo'}</span>
                {companyLogo && (
                  <button type="button" onClick={() => handleRemoveBranding('logo')} className="text-red-400 hover:text-red-300 text-[10px] flex items-center gap-0.5"><Trash2 size={12} /> {locale === 'ar' ? 'إزالة' : 'Remove'}</button>
                )}
              </div>
              <div className="h-32 rounded-lg border-2 border-dashed border-[var(--border-base)] flex items-center justify-center overflow-hidden bg-[var(--bg-surface)] relative group">
                {companyLogo ? (
                  <img src={companyLogo} alt="Logo" className="max-h-full max-w-full object-contain" />
                ) : (
                  <div className="text-center p-4">
                    <Upload className="mx-auto text-[var(--text-muted)] mb-1" size={20} />
                    <span className="text-[10px] text-[var(--text-muted)]">{locale === 'ar' ? 'لا يوجد ملف / اسحب الشعار هنا' : 'Drop PNG / JPG logo'}</span>
                  </div>
                )}
                <input type="file" ref={logoInputRef} onChange={(e) => e.target.files && handleUploadBranding('logo', e.target.files[0])} accept="image/*" className="hidden" />
              </div>
              <button type="button" onClick={() => logoInputRef.current?.click()} className="w-full py-1.5 rounded bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-bold text-[var(--text-bright)] border border-[var(--border-base)] transition-all cursor-pointer font-sans">
                {companyLogo ? (locale === 'ar' ? 'استبدال الشعار' : 'Replace Logo') : (locale === 'ar' ? 'رفع شعار' : 'Upload Logo')}
              </button>
            </div>

            {/* Stamp Upload Card */}
            <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text-bright)]">{locale === 'ar' ? 'خاتم التوقيع والاعتماد / Company Stamp' : 'Company Stamp'}</span>
                {companyStamp && (
                  <button type="button" onClick={() => handleRemoveBranding('stamp')} className="text-red-400 hover:text-red-300 text-[10px] flex items-center gap-0.5"><Trash2 size={12} /> {locale === 'ar' ? 'إزالة' : 'Remove'}</button>
                )}
              </div>
              <div className="h-32 rounded-lg border-2 border-dashed border-[var(--border-base)] flex items-center justify-center overflow-hidden bg-[var(--bg-surface)] relative group">
                {companyStamp ? (
                  <img src={companyStamp} alt="Stamp" className="max-h-full max-w-full object-contain" />
                ) : (
                  <div className="text-center p-4">
                    <Upload className="mx-auto text-[var(--text-muted)] mb-1" size={20} />
                    <span className="text-[10px] text-[var(--text-muted)]">{locale === 'ar' ? 'لا يوجد ملف / اسحب الخاتم هنا' : 'Drop circular stamp'}</span>
                  </div>
                )}
                <input type="file" ref={stampInputRef} onChange={(e) => e.target.files && handleUploadBranding('stamp', e.target.files[0])} accept="image/*" className="hidden" />
              </div>
              <button type="button" onClick={() => stampInputRef.current?.click()} className="w-full py-1.5 rounded bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-bold text-[var(--text-bright)] border border-[var(--border-base)] transition-all cursor-pointer font-sans">
                {companyStamp ? (locale === 'ar' ? 'استبدال الخاتم' : 'Replace Stamp') : (locale === 'ar' ? 'رفع خاتم' : 'Upload Stamp')}
              </button>
            </div>

            {/* Invoice Watermark Upload Card */}
            <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text-bright)]">{locale === 'ar' ? 'العلامة المائية للفواتير / Invoice Watermark' : 'Invoice Watermark'}</span>
                {invoiceWatermark && (
                  <button type="button" onClick={() => handleRemoveBranding('invoice_watermark')} className="text-red-400 hover:text-red-300 text-[10px] flex items-center gap-0.5"><Trash2 size={12} /> {locale === 'ar' ? 'إزالة' : 'Remove'}</button>
                )}
              </div>
              <div className="h-32 rounded-lg border-2 border-dashed border-[var(--border-base)] flex items-center justify-center overflow-hidden bg-[var(--bg-surface)] relative group">
                {invoiceWatermark ? (
                  <img src={invoiceWatermark} alt="Watermark" className="max-h-full max-w-full object-contain opacity-40" />
                ) : (
                  <div className="text-center p-4">
                    <Upload className="mx-auto text-[var(--text-muted)] mb-1" size={20} />
                    <span className="text-[10px] text-[var(--text-muted)]">{locale === 'ar' ? 'لا يوجد ملف / اسحب الخلفية هنا' : 'Drop watermark logo'}</span>
                  </div>
                )}
                <input type="file" ref={invoiceWatermarkInputRef} onChange={(e) => e.target.files && handleUploadBranding('invoice_watermark', e.target.files[0])} accept="image/*" className="hidden" />
              </div>
              <button type="button" onClick={() => invoiceWatermarkInputRef.current?.click()} className="w-full py-1.5 rounded bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-bold text-[var(--text-bright)] border border-[var(--border-base)] transition-all cursor-pointer font-sans">
                {invoiceWatermark ? (locale === 'ar' ? 'استبدال العلامة' : 'Replace Watermark') : (locale === 'ar' ? 'رفع علامة مائية' : 'Upload Watermark')}
              </button>
            </div>

            {/* Report Watermark Upload Card */}
            <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text-bright)]">{locale === 'ar' ? 'العلامة المائية للتقارير / Report Watermark' : 'Report Watermark'}</span>
                {reportWatermark && (
                  <button type="button" onClick={() => handleRemoveBranding('report_watermark')} className="text-red-400 hover:text-red-300 text-[10px] flex items-center gap-0.5"><Trash2 size={12} /> {locale === 'ar' ? 'إزالة' : 'Remove'}</button>
                )}
              </div>
              <div className="h-32 rounded-lg border-2 border-dashed border-[var(--border-base)] flex items-center justify-center overflow-hidden bg-[var(--bg-surface)] relative group">
                {reportWatermark ? (
                  <img src={reportWatermark} alt="Watermark" className="max-h-full max-w-full object-contain opacity-40" />
                ) : (
                  <div className="text-center p-4">
                    <Upload className="mx-auto text-[var(--text-muted)] mb-1" size={20} />
                    <span className="text-[10px] text-[var(--text-muted)]">{locale === 'ar' ? 'لا يوجد ملف / اسحب الخلفية هنا' : 'Drop report watermark'}</span>
                  </div>
                )}
                <input type="file" ref={reportWatermarkInputRef} onChange={(e) => e.target.files && handleUploadBranding('report_watermark', e.target.files[0])} accept="image/*" className="hidden" />
              </div>
              <button type="button" onClick={() => reportWatermarkInputRef.current?.click()} className="w-full py-1.5 rounded bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-bold text-[var(--text-bright)] border border-[var(--border-base)] transition-all cursor-pointer font-sans">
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
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'وضع الألوان العام / Mode' : 'Theme Mode'}</label>
              <select value={themeMode} onChange={(e) => handleThemeModeChange(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                <option value="Dark">{locale === 'ar' ? 'داكن / Dark mode' : 'Dark Mode'}</option>
                <option value="Light">{locale === 'ar' ? 'مضيء / Light mode' : 'Light Mode'}</option>
                <option value="System">{locale === 'ar' ? 'تلقائي حسب النظام / System mode' : 'System Theme'}</option>
              </select>
            </div>

            {/* Presets Selector */}
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'ثيمات جاهزة مسبقاً / Presets' : 'Predefined Theme Presets'}</label>
              <select value={presetTheme} onChange={(e) => handlePresetChange(e.target.value, themeMode)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                <option value="Dark Premium">{locale === 'ar' ? 'ثيم داكن بريميوم / Dark Premium' : 'Dark Premium'}</option>
                <option value="Blue Professional">{locale === 'ar' ? 'أزرق احترافي / Blue Professional' : 'Blue Professional'}</option>
                <option value="Green Accounting">{locale === 'ar' ? 'أخضر محاسبي / Green Accounting' : 'Green Accounting'}</option>
                <option value="Purple Modern">{locale === 'ar' ? 'بنفسجي عصري / Purple Modern' : 'Purple Modern'}</option>
                <option value="Orange Retail">{locale === 'ar' ? 'برتقالي تجزئة / Orange Retail' : 'Orange Retail'}</option>
                <option value="Linear">Linear (Dark)</option>
                <option value="Stripe">Stripe (Light)</option>
                <option value="Odoo">Odoo (Dark)</option>
                <option value="Microsoft Dynamics">Microsoft Dynamics (Light)</option>
                <option value="Custom">{locale === 'ar' ? 'مخصص / Custom colors' : 'Custom Colors'}</option>
              </select>
            </div>

            {/* Sidebar Style Selection */}
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'ثيم الشريط الجانبي' : 'Sidebar Layout Style'}</label>
              <select value={sidebarStyle} onChange={(e) => setSidebarStyle(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                <option value="Dark">{locale === 'ar' ? 'شريط جانبي داكن' : 'Dark Sidebar'}</option>
                <option value="Light">{locale === 'ar' ? 'شريط جانبي مضيء' : 'Light Sidebar'}</option>
              </select>
            </div>

            {/* Base Font Size */}
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'حجم الخط الافتراضي للواجهات' : 'Base Font Size'}</label>
              <select value={fontSize} onChange={(e) => { const val = e.target.value; setFontSize(val); setThemeSize(val as any); }} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                <option value="Small">{locale === 'ar' ? 'صغير / Small' : 'Small'}</option>
                <option value="Medium">{locale === 'ar' ? 'متوسط / Medium' : 'Medium'}</option>
                <option value="Large">{locale === 'ar' ? 'كبير / Large' : 'Large'}</option>
              </select>
            </div>

            {/* Arabic UI Font */}
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'خط الواجهة العربية' : 'Arabic UI Font'}</label>
              <select value={arabicFont} onChange={(e) => { const val = e.target.value; setArabicFont(val); setThemeArFont(val); }} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                <option value="Cairo">Cairo (خط متوازن)</option>
                <option value="Tajawal">Tajawal (خط مستدير)</option>
                <option value="Almarai">Almarai (خط صحفي)</option>
              </select>
            </div>

            {/* English UI Font */}
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'خط الواجهة الإنجليزية' : 'English UI Font'}</label>
              <select value={englishFont} onChange={(e) => { const val = e.target.value; setEnglishFont(val); setThemeEnFont(val); }} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                <option value="Inter">Inter (Sans-serif)</option>
                <option value="Roboto">Roboto (Slab-serif)</option>
                <option value="Outfit">Outfit (Geometric)</option>
              </select>
            </div>

            {/* Spacing density */}
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'تباعد وترتيب العناصر بالواجهة' : 'UI Spacing Density'}</label>
              <select value={layoutStyle} onChange={(e) => { const val = e.target.value; setLayoutStyle(val); setThemeLayout(val as any); }} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                <option value="Comfortable">{locale === 'ar' ? 'مريح ومتباعد / Comfortable' : 'Comfortable'}</option>
                <option value="Compact">{locale === 'ar' ? 'مضغوط ومكثف / Compact' : 'Compact'}</option>
              </select>
            </div>

            {/* Direction */}
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'اتجاه الصفحة الافتراضي' : 'Default Language Direction'}</label>
              <select value={languageDirection} onChange={(e) => setLanguageDirection(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                <option value="RTL">{locale === 'ar' ? 'من اليمين لليسار (عربي) / RTL' : 'RTL (Arabic)'}</option>
                <option value="LTR">{locale === 'ar' ? 'من اليسار لليمين (إنجليزي) / LTR' : 'LTR (English)'}</option>
              </select>
            </div>

            {/* Color Shades Grid */}
            <div className="col-span-2 grid grid-cols-2 md:grid-cols-3 gap-4 p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)]">
              <h4 className="col-span-2 md:col-span-3 text-xs font-bold text-teal-400 mb-2 border-b border-[var(--border-base)] pb-2 flex justify-between items-center">
                <span>{locale === 'ar' ? 'تخصيص الألوان يدويًا (وضع مخصص)' : 'Manual Color Customization (Custom Mode)'}</span>
                
                {/* Undo / Redo Actions */}
                <div className="flex gap-1.5 no-print">
                  <button 
                    type="button" 
                    disabled={historyIndex <= 0} 
                    onClick={handleUndo} 
                    className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-base)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-bright)] disabled:opacity-40 disabled:cursor-not-allowed text-[10px] font-bold"
                  >
                    {locale === 'ar' ? 'تراجع' : 'Undo'}
                  </button>
                  <button 
                    type="button" 
                    disabled={historyIndex >= colorHistory.length - 1} 
                    onClick={handleRedo} 
                    className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-base)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-bright)] disabled:opacity-40 disabled:cursor-not-allowed text-[10px] font-bold"
                  >
                    {locale === 'ar' ? 'إعادة' : 'Redo'}
                  </button>
                </div>
              </h4>
              
              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'اللون الرئيسي / Primary' : 'Primary Color'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={primaryColor} onInput={(e: any) => onColorValChange(setPrimaryColor, 'primary', e.target.value)} onChange={(e: any) => onColorPickerCommit('primary', e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={primaryColor} onChange={(e: any) => { onColorValChange(setPrimaryColor, 'primary', e.target.value); onColorPickerCommit('primary', e.target.value); }} className="flex-1 px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'تأثير التمرير الرئيسي / Primary Hover' : 'Primary Hover'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={primaryHoverColor} onInput={(e: any) => onColorValChange(setPrimaryHoverColor, 'primary-hover', e.target.value)} onChange={(e: any) => onColorPickerCommit('primaryHover', e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={primaryHoverColor} onChange={(e: any) => { onColorValChange(setPrimaryHoverColor, 'primary-hover', e.target.value); onColorPickerCommit('primaryHover', e.target.value); }} className="flex-1 px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'الخلفية الخفيفة للنشط / Light Primary' : 'Light Primary (active bg)'}</label>
                <input type="text" value={primaryLightColor} onChange={(e: any) => { onColorValChange(setPrimaryLightColor, 'primary-light', e.target.value); onColorPickerCommit('primaryLight', e.target.value); }} className="w-full px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)] font-mono focus:outline-none" />
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'اللون الثانوي / Secondary' : 'Secondary Color'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={secondaryColor} onInput={(e: any) => onColorValChange(setSecondaryColor, 'secondary', e.target.value)} onChange={(e: any) => onColorPickerCommit('secondary', e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={secondaryColor} onChange={(e: any) => { onColorValChange(setSecondaryColor, 'secondary', e.target.value); onColorPickerCommit('secondary', e.target.value); }} className="flex-1 px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'اللون المساعد / Accent' : 'Accent Color'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={accentColor} onInput={(e: any) => onColorValChange(setAccentColor, 'accent', e.target.value)} onChange={(e: any) => onColorPickerCommit('accent', e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={accentColor} onChange={(e: any) => { onColorValChange(setAccentColor, 'accent', e.target.value); onColorPickerCommit('accent', e.target.value); }} className="flex-1 px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'لون الخلفية الرئيسي / Base Background' : 'Base Background'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={backgroundColor} onInput={(e: any) => onColorValChange(setBackgroundColor, 'background', e.target.value)} onChange={(e: any) => onColorPickerCommit('background', e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={backgroundColor} onChange={(e: any) => { onColorValChange(setBackgroundColor, 'background', e.target.value); onColorPickerCommit('background', e.target.value); }} className="flex-1 px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'لون الكروت / Card Surface' : 'Card Surface'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={surfaceColor} onInput={(e: any) => onColorValChange(setSurfaceColor, 'surface', e.target.value)} onChange={(e: any) => onColorPickerCommit('surface', e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={surfaceColor} onChange={(e: any) => { onColorValChange(setSurfaceColor, 'surface', e.target.value); onColorPickerCommit('surface', e.target.value); }} className="flex-1 px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'لون التمرير بالجدول / Item Hover bg' : 'Item Hover bg'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={hoverColor} onInput={(e: any) => onColorValChange(setHoverColor, 'hover', e.target.value)} onChange={(e: any) => onColorPickerCommit('hover', e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={hoverColor} onChange={(e: any) => { onColorValChange(setHoverColor, 'hover', e.target.value); onColorPickerCommit('hover', e.target.value); }} className="flex-1 px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'لون الحدود / Border Base' : 'Border Base'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={borderColor} onInput={(e: any) => onColorValChange(setBorderColor, 'border', e.target.value)} onChange={(e: any) => onColorPickerCommit('border', e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={borderColor} onChange={(e: any) => { onColorValChange(setBorderColor, 'border', e.target.value); onColorPickerCommit('border', e.target.value); }} className="flex-1 px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'لون النص / Base Text' : 'Base Text'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={textColor} onInput={(e: any) => onColorValChange(setTextColor, 'text', e.target.value)} onChange={(e: any) => onColorPickerCommit('text', e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={textColor} onChange={(e: any) => { onColorValChange(setTextColor, 'text', e.target.value); onColorPickerCommit('text', e.target.value); }} className="flex-1 px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'النص الباهت / Muted Text' : 'Muted Text'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={mutedColor} onInput={(e: any) => onColorValChange(setMutedColor, 'muted', e.target.value)} onChange={(e: any) => onColorPickerCommit('muted', e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={mutedColor} onChange={(e: any) => { onColorValChange(setMutedColor, 'muted', e.target.value); onColorPickerCommit('muted', e.target.value); }} className="flex-1 px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)] font-mono focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'العناوين والنصوص العالية / Bright Text' : 'Bright Text'}</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={brightColor} onInput={(e: any) => onColorValChange(setBrightColor, 'bright', e.target.value)} onChange={(e: any) => onColorPickerCommit('bright', e.target.value)} className="w-8 h-8 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={brightColor} onChange={(e: any) => { onColorValChange(setBrightColor, 'bright', e.target.value); onColorPickerCommit('bright', e.target.value); }} className="flex-1 px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)] font-mono focus:outline-none" />
                </div>
              </div>
            </div>

            {/* Live Preview & Theme Health section */}
            <div className="col-span-2 pt-6 border-t border-[var(--border-base)] space-y-6">
              
              {/* Theme Health & Validation Panel */}
              {(() => {
                const health = evaluateThemeHealth();
                
                return (
                  <div className="p-5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] text-start space-y-4">
                    <div className="flex justify-between items-center border-b border-[var(--border-base)] pb-3">
                      <div>
                        <h4 className="text-xs font-bold text-teal-400">
                          {locale === 'ar' ? 'لوحة تقييم صحة المظهر والتباين (WCAG 2.2)' : 'Theme Health & Contrast Dashboard (WCAG 2.2)'}
                        </h4>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          {locale === 'ar' ? 'فحص تلقائي للتباين وجودة الألوان بناءً على معايير سهولة الوصول' : 'Automated color validation for contrast and accessibility standard compliance'}
                        </p>
                      </div>
                      
                      {/* Compliant Status badge */}
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded font-sans ${
                        health.isWcagCompliant 
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                          : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                      }`}>
                        {health.isWcagCompliant 
                          ? (locale === 'ar' ? 'متوافق مع WCAG AA' : 'WCAG AA Compliant') 
                          : (locale === 'ar' ? 'غير متوافق / تباين ضعيف' : 'WCAG Violations Detected')}
                      </span>
                    </div>

                    {/* Progress bars ratings grid */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                      <div className="space-y-1">
                        <span className="text-[10px] text-[var(--text-muted)] font-bold">{locale === 'ar' ? 'الصحة العامة للمظهر' : 'Overall Health Score'}</span>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-800 h-1.5 rounded-full overflow-hidden">
                            <div className="bg-teal-500 h-full transition-all duration-300" style={{ width: `${health.healthScore}%` }} />
                          </div>
                          <span className="font-mono font-bold text-teal-400">{health.healthScore}%</span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[10px] text-[var(--text-muted)] font-bold">{locale === 'ar' ? 'سهولة الوصول (Accessibility)' : 'Accessibility Score'}</span>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-800 h-1.5 rounded-full overflow-hidden">
                            <div className="bg-emerald-500 h-full transition-all duration-300" style={{ width: `${health.accessibilityScore}%` }} />
                          </div>
                          <span className="font-mono font-bold text-emerald-400">{health.accessibilityScore}%</span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[10px] text-[var(--text-muted)] font-bold">{locale === 'ar' ? 'وضوح القراءة (Readability)' : 'Readability Score'}</span>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-800 h-1.5 rounded-full overflow-hidden">
                            <div className="bg-blue-500 h-full transition-all duration-300" style={{ width: `${health.readabilityScore}%` }} />
                          </div>
                          <span className="font-mono font-bold text-blue-400">{health.readabilityScore}%</span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[10px] text-[var(--text-muted)] font-bold">{locale === 'ar' ? 'الاتساق البصري (Consistency)' : 'Visual Consistency'}</span>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-800 h-1.5 rounded-full overflow-hidden">
                            <div className="bg-purple-500 h-full transition-all duration-300" style={{ width: `${health.consistencyScore}%` }} />
                          </div>
                          <span className="font-mono font-bold text-purple-400">{health.consistencyScore}%</span>
                        </div>
                      </div>
                    </div>

                    {/* Warnings List & Auto-Fix */}
                    {health.warnings.length > 0 ? (
                      <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[11px] space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-rose-400 flex items-center gap-1">
                            <span className="h-1.5 w-1.5 bg-rose-500 rounded-full animate-ping" />
                            {locale === 'ar' ? 'مشاكل التباين والقراءة المكتشفة:' : 'Contrast Warnings Detected:'}
                          </span>
                          
                          <button
                            type="button"
                            onClick={handleAutoFixAll}
                            className="px-2.5 py-1 bg-rose-500 hover:bg-rose-400 text-white rounded font-bold text-[10px] transition-all cursor-pointer shadow"
                          >
                            {locale === 'ar' ? 'إصلاح التباين تلقائياً (Auto-Fix)' : 'Auto-Fix All Warnings'}
                          </button>
                        </div>
                        <ul className="list-disc pl-4 space-y-1 text-gray-300 text-start">
                          {health.warnings.map((warn, i) => (
                            <li key={i}>{warn}</li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-400 font-semibold text-start">
                        {locale === 'ar' ? '✓ المظهر الحالي متوافق تماماً مع إرشادات التباين وسهولة الوصول!' : '✓ Theme passes all accessibility contrast and readability safety guidelines!'}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* JSON Theme Code Import/Export */}
              <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] text-start space-y-3">
                <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider pb-1 border-b border-[var(--border-base)] flex justify-between items-center">
                  <span>{locale === 'ar' ? 'استيراد وتصدير المظهر (JSON)' : 'Import & Export Theme Configuration (JSON)'}</span>
                  <button
                    type="button"
                    onClick={handleExportTheme}
                    className="px-2.5 py-1 bg-[var(--bg-hover)] hover:bg-[var(--bg-hover)] border border-[var(--border-base)] text-[var(--text-bright)] rounded font-semibold text-[10px] transition-all cursor-pointer"
                  >
                    {locale === 'ar' ? 'نسخ رمز التصدير' : 'Copy Export Code'}
                  </button>
                </h4>
                <div className="flex gap-2 items-center">
                  <input
                    type="text"
                    value={themeJsonInput}
                    onChange={(e) => setThemeJsonInput(e.target.value)}
                    placeholder={locale === 'ar' ? 'قم بلصق رمز المظهر (JSON) هنا للاستيراد...' : 'Paste theme JSON config code here to import...'}
                    className="flex-1 px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] font-mono focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                  <button
                    type="button"
                    onClick={handleImportTheme}
                    className="px-3.5 py-1.5 bg-teal-400 hover:bg-teal-300 text-black rounded-lg font-semibold text-xs transition-all cursor-pointer"
                  >
                    {locale === 'ar' ? 'استيراد المظهر' : 'Import Theme'}
                  </button>
                </div>
              </div>

              {/* Real Interactive Live Preview */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-teal-400 text-start">
                  {locale === 'ar' ? 'معاينة حية للمظهر / Live Theme Preview' : 'Live Theme Preview'}
                </h4>
                <p className="text-[11px] text-[var(--text-muted)] text-start">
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
                      <div className="w-5 h-5 rounded bg-[var(--color-primary)] flex items-center justify-center text-xs font-bold text-[var(--bg-base)] font-mono">الب</div>
                      <span className="text-xs font-bold text-[var(--text-bright)]">نظام البركة ERP</span>
                    </div>
                    <span className="text-[10px] text-[var(--color-primary)] bg-[var(--color-primary-light)] px-2 py-0.5 rounded font-bold font-mono">Active Tab</span>
                  </div>

                  {/* Cards & Stats */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-base)] space-y-2">
                      <span className="text-[10px] text-[var(--text-muted)] font-bold uppercase">{locale === 'ar' ? 'إجمالي المبيعات' : 'Total Sales'}</span>
                      <div className="flex justify-between items-end">
                        <span className="text-md font-bold text-[var(--text-bright)] font-mono">₪ 45,280.00</span>
                        <span className="text-[9px] text-[var(--color-primary)] font-bold font-mono">+12.4%</span>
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
                    <button type="button" className="px-3.5 py-1.5 rounded-lg bg-[var(--color-primary)] text-[var(--bg-base)] text-xs font-bold transition-all cursor-default">Primary Action</button>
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
                          <td className="p-2 font-bold text-[var(--color-primary)]">P1004</td>
                          <td className="p-2 font-mono">24 pcs</td>
                          <td className="p-2 text-[var(--color-primary)] font-bold font-mono">In Stock</td>
                        </tr>
                        <tr className="hover:bg-[var(--bg-hover)]">
                          <td className="p-2 font-bold text-[var(--color-primary)]">P1005</td>
                          <td className="p-2 font-mono">2 pcs</td>
                          <td className="p-2 text-amber-400 font-bold">Low Stock</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                </div>
              </div>

            </div>

          </div>

          {/* Form Actions */}
          <div className="flex justify-between items-center pt-4 border-t border-[var(--border-base)]">
            <button 
              type="button" 
              onClick={handleResetTheme} 
              className="px-4 py-2 rounded-lg border border-[var(--border-base)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-bright)] text-xs font-bold text-[var(--text-muted)] transition-all cursor-pointer font-sans"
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
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'حجم ورق الطباعة الافتراضي' : 'Print Paper Size'}</label>
              <select value={printPaperSize} onChange={(e) => setPrintPaperSize(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                <option value="A4">A4 (Standard Document)</option>
                <option value="A5">A5 (Half standard)</option>
                <option value="Thermal">80mm Thermal Receipt (فاتورة كاشير)</option>
                <option value="Custom">Custom / حر</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'شفافية العلامة المائية للخلفية' : 'Watermark Logo Opacity (0.01 - 1.0)'}</label>
              <input type="number" step="0.01" min="0.01" max="1.0" value={printWatermarkOpacity} onChange={(e) => setPrintWatermarkOpacity(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'تخطيط وترتيب الترويسة' : 'Print Header Layout'}</label>
              <select value={printHeaderLayout} onChange={(e) => setPrintHeaderLayout(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                <option value="Standard">{locale === 'ar' ? 'ترويسة رسمية متكاملة' : 'Official Full Header'}</option>
                <option value="Simple">{locale === 'ar' ? 'مبسطة (الشعار والاسم فقط)' : 'Simple Logo & Name'}</option>
                <option value="Compact">{locale === 'ar' ? 'مكثفة (سطر واحد)' : 'Compact Single Row'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{locale === 'ar' ? 'تخطيط وترتيب التذييل' : 'Print Footer Layout'}</label>
              <select value={printFooterLayout} onChange={(e) => setPrintFooterLayout(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none">
                <option value="Standard">{locale === 'ar' ? 'مع تذييل Note + هوية' : 'Detailed Notes & Brand'}</option>
                <option value="Simple">{locale === 'ar' ? 'مبسط (رقم الصفحة فقط)' : 'Simple Page Number'}</option>
              </select>
            </div>

            <div className="col-span-2 grid grid-cols-2 gap-3 p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)]">
              <h4 className="col-span-2 text-xs font-bold text-teal-400 mb-1">{locale === 'ar' ? 'خيارات إظهار عناصر الهوية بالطباعة' : 'Print Display Component Configurations'}</h4>
              
              <div className="flex items-center gap-2">
                <select value={printShowLogo} onChange={(e) => setPrintShowLogo(e.target.value)} className="px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'عرض الشعار بالترويسة' : 'Show Logo in Header'}</span>
              </div>

              <div className="flex items-center gap-2">
                <select value={printShowStamp} onChange={(e) => setPrintShowStamp(e.target.value)} className="px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'عرض ختم المعرض' : 'Show Stamp Overlay'}</span>
              </div>

              <div className="flex items-center gap-2">
                <select value={printShowWatermark} onChange={(e) => setPrintShowWatermark(e.target.value)} className="px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'عرض خلفية مائية للمستند' : 'Show Background Watermark'}</span>
              </div>

              <div className="flex items-center gap-2">
                <select value={printShowSignatureArea} onChange={(e) => setPrintShowSignatureArea(e.target.value)} className="px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'إظهار مساحة التوقيعات' : 'Show Signatures Space'}</span>
              </div>

              <div className="flex items-center gap-2">
                <select value={printShowStampArea} onChange={(e) => setPrintShowStampArea(e.target.value)} className="px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'إظهار مساحة الخاتم' : 'Show Stamp Space'}</span>
              </div>

              <div className="flex items-center gap-2">
                <select value={printShowPageNumbers} onChange={(e) => setPrintShowPageNumbers(e.target.value)} className="px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'عرض أرقام الصفحات' : 'Show Page Numbers'}</span>
              </div>

              <div className="flex items-center gap-2">
                <select value={printShowDate} onChange={(e) => setPrintShowDate(e.target.value)} className="px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'عرض تاريخ وقت الطباعة' : 'Show Print DateTime'}</span>
              </div>

              <div className="flex items-center gap-2">
                <select value={printShowPrintedBy} onChange={(e) => setPrintShowPrintedBy(e.target.value)} className="px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)]">
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
                <span className="text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'اسم المستخدم الطابع' : 'Show Printed By User'}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-[var(--border-base)]">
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

          <div className="border-t border-[var(--border-base)] my-6"></div>

          {/* Matrix permissions */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Settings className="text-teal-400" />
              <div>
                <h3 className="text-lg font-bold text-[var(--text-bright)]">{locale === 'ar' ? 'صلاحيات المجموعات والأدوار' : 'Roles & Permissions Matrix'}</h3>
                <p className="text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'تعديل الصلاحيات التفصيلية للمجموعات والأدوار المتاحة بالشركة' : 'Configure access controls, printing, and exporting limits for user groups'}</p>
              </div>
            </div>

            {/* Selected Role tab selector */}
            <div className="flex flex-wrap gap-2 p-1.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-base)]">
              {roles.map(r => (
                <button
                  key={r.role}
                  type="button"
                  onClick={() => setSelectedRole(r.role)}
                  className={`px-3 py-1.5 text-xs rounded-md font-semibold transition-all cursor-pointer ${
                    selectedRole === r.role ? 'bg-teal-400 text-[#0d1117]' : 'text-[var(--text-muted)] hover:text-[var(--text-bright)]'
                  }`}
                >
                  {r.role}
                </button>
              ))}
            </div>

            {/* Matrix grid table */}
            <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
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
                    <tr key={p.module_name} className="hover:bg-[var(--bg-surface)]/30 transition-all">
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
                              className="h-4 w-4 rounded border-[var(--border-base)] bg-[var(--bg-base)] text-teal-500 focus:ring-teal-500 cursor-pointer"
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
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'بادئة فاتورة المبيعات' : 'Sales Invoice Prefix'}
              </label>
              <input
                type="text"
                required
                value={prefixSales}
                onChange={(e) => setPrefixSales(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'بادئة فاتورة المشتريات' : 'Purchase Invoice Prefix'}
              </label>
              <input
                type="text"
                required
                value={prefixPurchase}
                onChange={(e) => setPrefixPurchase(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'بادئة سند القبض' : 'Receipt Voucher Prefix'}
              </label>
              <input
                type="text"
                required
                value={prefixReceipt}
                onChange={(e) => setPrefixReceipt(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'بادئة سند الصرف' : 'Payment Voucher Prefix'}
              </label>
              <input
                type="text"
                required
                value={prefixPayment}
                onChange={(e) => setPrefixPayment(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'بادئة سند القيد (اليومية)' : 'Journal Voucher Prefix'}
              </label>
              <input
                type="text"
                required
                value={prefixJournal}
                onChange={(e) => setPrefixJournal(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'بادئة سند مصروف' : 'Expense Prefix'}
              </label>
              <input
                type="text"
                required
                value={prefixExpense}
                onChange={(e) => setPrefixExpense(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
          
          {/* Payment notifications settings cards */}
          <div className="border-t border-[var(--border-base)] pt-6 space-y-4">
            <h4 className="text-sm font-bold text-teal-400">
              {locale === 'ar' ? 'إشعارات الدفعات المتأخرة والديون والائتمان' : 'Overdue Payments & Debts Notification Settings'}
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'تفعيل إشعارات الذمم والدفعات' : 'Enable Payment Due Notifications'}
                </label>
                <select
                  value={enablePaymentNotifs}
                  onChange={(e) => setEnablePaymentNotifs(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                >
                  <option value="Yes">{locale === 'ar' ? 'نعم - تفعيل' : 'Yes - Enable'}</option>
                  <option value="No">{locale === 'ar' ? 'لا - تعطيل' : 'No - Disable'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'تحذير تجاوز الحد الائتماني' : 'Show Credit Limit Warnings'}
                </label>
                <select
                  value={showCreditLimit}
                  onChange={(e) => setShowCreditLimit(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                >
                  <option value="Yes">{locale === 'ar' ? 'نعم - إظهار' : 'Yes - Show'}</option>
                  <option value="No">{locale === 'ar' ? 'لا - إخفاء' : 'No - Hide'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'مهلة فواتير العملاء المتأخرة (أيام)' : 'Customer Overdue Days Threshold'}
                </label>
                <input
                  type="number"
                  value={custOverdueDays}
                  onChange={(e) => setCustOverdueDays(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'مهلة فواتير الموردين المتأخرة (أيام)' : 'Supplier Overdue Days Threshold'}
                </label>
                <input
                  type="number"
                  value={suppOverdueDays}
                  onChange={(e) => setSuppOverdueDays(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'إظهار الفواتير غير المدفوعة بالكامل' : 'Show Unpaid Invoices'}
                </label>
                <select
                  value={showUnpaid}
                  onChange={(e) => setShowUnpaid(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                >
                  <option value="Yes">{locale === 'ar' ? 'نعم' : 'Yes'}</option>
                  <option value="No">{locale === 'ar' ? 'لا' : 'No'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'إظهار الفواتير المدفوعة جزئياً' : 'Show Partial Invoices'}
                </label>
                <select
                  value={showPartial}
                  onChange={(e) => setShowPartial(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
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
              className="px-3 py-1 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500 w-64 font-sans"
            />
          </div>

          <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)] overflow-x-auto">
            {loadingAudit ? (
              <p className="p-4 text-xs text-gray-400 text-center">{locale === 'ar' ? 'جاري تحميل السجلات...' : 'Loading audit logs...'}</p>
            ) : auditLogs.length === 0 ? (
              <p className="p-4 text-xs text-gray-400 text-center">{locale === 'ar' ? 'لا يوجد سجلات' : 'No audit log entries found.'}</p>
            ) : (
              <table className="w-full text-xs text-start">
                <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                  <tr className="border-b border-[var(--border-base)]">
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
                      <tr key={log.id} className="hover:bg-[var(--bg-surface)]/30">
                        <td className="p-2 text-[var(--text-muted)] font-mono">{log.id}</td>
                        <td className="p-2 font-semibold text-teal-400">{log.operator}</td>
                        <td className="p-2 text-[var(--text-bright)]">{log.action_type}</td>
                        <td className="p-2 text-gray-300 font-mono text-[11px] max-w-md truncate" title={log.details}>{log.details}</td>
                        <td className="p-2 text-[var(--text-muted)] font-mono text-[11px]">{new Date(log.created_at).toLocaleString(undefined, { numberingSystem: 'latn' })}</td>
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
              className="px-3 py-1 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500 w-64 font-sans"
            />
          </div>

          <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)] overflow-x-auto">
            {loadingPrint ? (
              <p className="p-4 text-xs text-gray-400 text-center">{locale === 'ar' ? 'جاري تحميل السجلات...' : 'Loading print logs...'}</p>
            ) : printLogs.length === 0 ? (
              <p className="p-4 text-xs text-gray-400 text-center">{locale === 'ar' ? 'لا يوجد سجلات طباعة' : 'No print log entries found.'}</p>
            ) : (
              <table className="w-full text-xs text-start">
                <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                  <tr className="border-b border-[var(--border-base)]">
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
                      <tr key={log.id} className="hover:bg-[var(--bg-surface)]/30">
                        <td className="p-2 text-[var(--text-muted)] font-mono">{log.id}</td>
                        <td className="p-2 font-semibold text-teal-400">{log.operator}</td>
                        <td className="p-2 text-[var(--text-bright)]">{log.document_type}</td>
                        <td className="p-2 text-gray-300 font-mono">{log.document_number}</td>
                        <td className="p-2 font-semibold text-emerald-400">{log.action_type}</td>
                        <td className="p-2 text-[var(--text-muted)] font-mono text-[11px]">{new Date(log.created_at).toLocaleString(undefined, { numberingSystem: 'latn' })}</td>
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
        </div>
      </div>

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
