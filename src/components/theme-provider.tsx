// src/components/theme-provider.tsx
'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type Theme = 'Light' | 'Dark' | 'System';

export interface ColorTheme {
  primary: string;
  primaryHover: string;
  primaryLight: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  hover: string;
  border: string;
  text: string;
  muted: string;
  bright: string;
  preset: string;
  mode: 'Dark' | 'Light';
}

export const THEME_PRESETS: Record<string, ColorTheme> = {
  'Blue Professional (Dark)': {
    primary: '#3b82f6',
    primaryHover: '#2563eb',
    primaryLight: 'rgba(59, 130, 246, 0.1)',
    secondary: '#10b981',
    accent: '#f59e0b',
    background: '#0d1117',
    surface: '#161b22',
    hover: '#21262d',
    border: '#30363d',
    text: '#c9d1d9',
    muted: '#8b949e',
    bright: '#f0f6fc',
    preset: 'Blue Professional',
    mode: 'Dark'
  },
  'Green Accounting (Dark)': {
    primary: '#10b981',
    primaryHover: '#059669',
    primaryLight: 'rgba(16, 185, 129, 0.1)',
    secondary: '#3b82f6',
    accent: '#f59e0b',
    background: '#081c15',
    surface: '#1b4332',
    hover: '#2d6a4f',
    border: '#40916c',
    text: '#d8f3dc',
    muted: '#95d5b2',
    bright: '#ffffff',
    preset: 'Green Accounting',
    mode: 'Dark'
  },
  'Purple Modern (Dark)': {
    primary: '#8b5cf6',
    primaryHover: '#7c3aed',
    primaryLight: 'rgba(139, 92, 246, 0.1)',
    secondary: '#ec4899',
    accent: '#10b981',
    background: '#0f0c1b',
    surface: '#18122b',
    hover: '#393053',
    border: '#443c68',
    text: '#e2d5f8',
    muted: '#a692cd',
    bright: '#ffffff',
    preset: 'Purple Modern',
    mode: 'Dark'
  },
  'Orange Retail (Dark)': {
    primary: '#f97316',
    primaryHover: '#ea580c',
    primaryLight: 'rgba(249, 115, 22, 0.1)',
    secondary: '#3b82f6',
    accent: '#ec4899',
    background: '#110f0c',
    surface: '#1c1917',
    hover: '#292524',
    border: '#44403c',
    text: '#e7e5e4',
    muted: '#a8a29e',
    bright: '#fafaf9',
    preset: 'Orange Retail',
    mode: 'Dark'
  },
  'Dark Premium': {
    primary: '#14b8a6',
    primaryHover: '#0d9488',
    primaryLight: 'rgba(20, 184, 166, 0.1)',
    secondary: '#f59e0b',
    accent: '#3b82f6',
    background: '#0b0f19',
    surface: '#111827',
    hover: '#1f2937',
    border: '#374151',
    text: '#e5e7eb',
    muted: '#9ca3af',
    bright: '#f9fafb',
    preset: 'Dark Premium',
    mode: 'Dark'
  },
  'Blue Professional (Light)': {
    primary: '#1e40af',
    primaryHover: '#1d4ed8',
    primaryLight: 'rgba(30, 64, 175, 0.1)',
    secondary: '#047857',
    accent: '#b45309',
    background: '#f8fafc',
    surface: '#ffffff',
    hover: '#f1f5f9',
    border: '#e2e8f0',
    text: '#1e293b',
    muted: '#64748b',
    bright: '#0f172a',
    preset: 'Blue Professional',
    mode: 'Light'
  },
  'Green Accounting (Light)': {
    primary: '#047857',
    primaryHover: '#065f46',
    primaryLight: 'rgba(4, 120, 87, 0.1)',
    secondary: '#1d4ed8',
    accent: '#b45309',
    background: '#f0fdf4',
    surface: '#ffffff',
    hover: '#dcfce7',
    border: '#bbf7d0',
    text: '#14532d',
    muted: '#166534',
    bright: '#15803d',
    preset: 'Green Accounting',
    mode: 'Light'
  },
  'Purple Modern (Light)': {
    primary: '#6d28d9',
    primaryHover: '#5b21b6',
    primaryLight: 'rgba(109, 40, 217, 0.1)',
    secondary: '#be185d',
    accent: '#047857',
    background: '#faf5ff',
    surface: '#ffffff',
    hover: '#f3e8ff',
    border: '#e9d5ff',
    text: '#581c87',
    muted: '#7e22ce',
    bright: '#6b21a8',
    preset: 'Purple Modern',
    mode: 'Light'
  },
  'Orange Retail (Light)': {
    primary: '#c2410c',
    primaryHover: '#b91c1c',
    primaryLight: 'rgba(194, 65, 12, 0.1)',
    secondary: '#1d4ed8',
    accent: '#be185d',
    background: '#fffaf8',
    surface: '#ffffff',
    hover: '#ffedd5',
    border: '#fed7aa',
    text: '#7c2d12',
    muted: '#9a3412',
    bright: '#ea580c',
    preset: 'Orange Retail',
    mode: 'Light'
  },
  'Linear (Dark)': {
    primary: '#5e6ad2',
    primaryHover: '#4d55b3',
    primaryLight: 'rgba(94, 106, 210, 0.1)',
    secondary: '#10b981',
    accent: '#b5b5b5',
    background: '#121118',
    surface: '#161520',
    hover: '#222130',
    border: '#2b293d',
    text: '#eeeeee',
    muted: '#828190',
    bright: '#ffffff',
    preset: 'Linear',
    mode: 'Dark'
  },
  'Stripe (Light)': {
    primary: '#635bff',
    primaryHover: '#0a2540',
    primaryLight: 'rgba(99, 91, 255, 0.1)',
    secondary: '#00d4b2',
    accent: '#635bff',
    background: '#f8f9fa',
    surface: '#ffffff',
    hover: '#f4f6f8',
    border: '#e3e8ee',
    text: '#4f566b',
    muted: '#697386',
    bright: '#0a2540',
    preset: 'Stripe',
    mode: 'Light'
  },
  'Odoo (Dark)': {
    primary: '#71639e',
    primaryHover: '#5a4e82',
    primaryLight: 'rgba(113, 99, 158, 0.1)',
    secondary: '#00a09d',
    accent: '#243746',
    background: '#0f0d14',
    surface: '#1b1824',
    hover: '#272333',
    border: '#363147',
    text: '#dfdbe6',
    muted: '#958fa3',
    bright: '#ffffff',
    preset: 'Odoo',
    mode: 'Dark'
  },
  'Microsoft Dynamics (Light)': {
    primary: '#002050',
    primaryHover: '#001230',
    primaryLight: 'rgba(0, 32, 80, 0.1)',
    secondary: '#008272',
    accent: '#d83b01',
    background: '#f3f4f6',
    surface: '#ffffff',
    hover: '#e5e7eb',
    border: '#d1d5db',
    text: '#374151',
    muted: '#6b7280',
    bright: '#111827',
    preset: 'Microsoft Dynamics',
    mode: 'Light'
  }
};

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  primaryColor: string;
  setPrimaryColor: (color: string) => void;
  fontSize: 'Small' | 'Medium' | 'Large';
  setFontSize: (size: 'Small' | 'Medium' | 'Large') => void;
  arabicFont: string;
  setArabicFont: (font: string) => void;
  englishFont: string;
  setEnglishFont: (font: string) => void;
  layoutStyle: 'Compact' | 'Comfortable';
  setLayoutStyle: (layout: 'Compact' | 'Comfortable') => void;
  refreshTheme: () => Promise<void>;
  customColors: ColorTheme | undefined;
  setCustomColors: (colors: ColorTheme | undefined) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('Dark');
  const [primaryColor, setPrimaryColorState] = useState('#14b8a6');
  const [fontSize, setFontSizeState] = useState<'Small' | 'Medium' | 'Large'>('Medium');
  const [arabicFont, setArabicFontState] = useState('Cairo');
  const [englishFont, setEnglishFontState] = useState('Inter');
  const [layoutStyle, setLayoutStyleState] = useState<'Compact' | 'Comfortable'>('Comfortable');
  const [customColors, setCustomColorsState] = useState<ColorTheme | undefined>(undefined);

  const applyThemeVariables = (colors: ColorTheme) => {
    if (typeof window === 'undefined') return;
    const docEl = document.documentElement;

    // Apply resolved mode class
    if (colors.mode === 'Light') {
      docEl.classList.add('light');
      docEl.classList.remove('dark');
      docEl.style.colorScheme = 'light';
    } else {
      docEl.classList.add('dark');
      docEl.classList.remove('light');
      docEl.style.colorScheme = 'dark';
    }

    // Set CSS color variables at :root level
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
  };

  const applyTheme = (
    newTheme: Theme,
    primary: string,
    size: 'Small' | 'Medium' | 'Large',
    arFont: string,
    enFont: string,
    layout: 'Compact' | 'Comfortable',
    customColorsData?: ColorTheme
  ) => {
    if (typeof window === 'undefined') return;
    const docEl = document.documentElement;

    // Resolve system mode if requested
    let resolvedMode: 'Dark' | 'Light' = 'Dark';
    if (newTheme === 'System') {
      resolvedMode = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'Dark' : 'Light';
    } else {
      resolvedMode = newTheme === 'Light' ? 'Light' : 'Dark';
    }

    // Apply colors
    if (customColorsData) {
      // Overwrite the mode with resolved mode if preset is dynamic
      const finalColors = { ...customColorsData, mode: resolvedMode };
      applyThemeVariables(finalColors);
    } else {
      // Fallback presets
      const fallbackPreset = resolvedMode === 'Light' ? THEME_PRESETS['Blue Professional (Light)'] : THEME_PRESETS['Dark Premium'];
      applyThemeVariables(fallbackPreset);
    }

    // Font size
    let fontSizePx = '14px';
    if (size === 'Small') fontSizePx = '12px';
    else if (size === 'Large') fontSizePx = '16px';
    docEl.style.setProperty('--font-size-base', fontSizePx);

    // Fonts
    docEl.style.setProperty('--font-arabic', `'${arFont}', sans-serif`);
    docEl.style.setProperty('--font-english', `'${enFont}', sans-serif`);

    // Spacing
    docEl.setAttribute('data-layout-density', layout.toLowerCase());

    // Save locally
    localStorage.setItem('theme-mode', newTheme);
    localStorage.setItem('theme-primary', primary);
    localStorage.setItem('theme-size', size);
    localStorage.setItem('theme-ar-font', arFont);
    localStorage.setItem('theme-en-font', enFont);
    localStorage.setItem('theme-layout', layout);
    if (customColorsData) {
      localStorage.setItem('theme-custom-colors', JSON.stringify(customColorsData));
    } else {
      localStorage.removeItem('theme-custom-colors');
    }
  };

  const refreshTheme = async () => {
    if (typeof window !== 'undefined' && window.location.pathname === '/login') {
      return;
    }
    try {
      const res = await fetch('/api/settings');
      if (!res.ok) return;
      const data = await res.json();
      const settings = data.settings || {};

      const newTheme = (settings['Theme Mode'] as Theme) || 'Dark';
      const primary = settings['Primary Color'] || '#14b8a6';
      const size = (settings['Font Size'] as 'Small' | 'Medium' | 'Large') || 'Medium';
      const arFont = settings['Arabic Font'] || 'Cairo';
      const enFont = settings['English Font'] || 'Inter';
      const layout = (settings['Layout Style'] as 'Compact' | 'Comfortable') || 'Comfortable';

      let parsedCustom: ColorTheme | undefined = undefined;
      const customStr = settings['Theme Colors Custom'];
      if (customStr) {
        try {
          parsedCustom = JSON.parse(customStr);
        } catch (e) {
          console.error('Failed to parse custom colors JSON:', e);
        }
      }

      setThemeState(newTheme);
      setPrimaryColorState(primary);
      setFontSizeState(size);
      setArabicFontState(arFont);
      setEnglishFontState(enFont);
      setLayoutStyleState(layout);
      setCustomColorsState(parsedCustom);

      applyTheme(newTheme, primary, size, arFont, enFont, layout, parsedCustom);
    } catch (err) {
      console.error('Failed to load theme from API settings:', err);
    }
  };

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    applyTheme(newTheme, primaryColor, fontSize, arabicFont, englishFont, layoutStyle, customColors);
  };

  const setPrimaryColor = (color: string) => {
    setPrimaryColorState(color);
    applyTheme(theme, color, fontSize, arabicFont, englishFont, layoutStyle, customColors);
  };

  const setFontSize = (size: 'Small' | 'Medium' | 'Large') => {
    setFontSizeState(size);
    applyTheme(theme, primaryColor, size, arabicFont, englishFont, layoutStyle, customColors);
  };

  const setArabicFont = (font: string) => {
    setArabicFontState(font);
    applyTheme(theme, primaryColor, fontSize, font, englishFont, layoutStyle, customColors);
  };

  const setEnglishFont = (font: string) => {
    setEnglishFontState(font);
    applyTheme(theme, primaryColor, fontSize, arabicFont, font, layoutStyle, customColors);
  };

  const setLayoutStyle = (layout: 'Compact' | 'Comfortable') => {
    setLayoutStyleState(layout);
    applyTheme(theme, primaryColor, fontSize, arabicFont, englishFont, layout, customColors);
  };

  const setCustomColors = (colors: ColorTheme | undefined) => {
    setCustomColorsState(colors);
    applyTheme(theme, primaryColor, fontSize, arabicFont, englishFont, layoutStyle, colors);
  };

  // Synchronous initialization on mount
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/login') {
      return;
    }
    const cachedTheme = (localStorage.getItem('theme-mode') as Theme) || 'Dark';
    const cachedPrimary = localStorage.getItem('theme-primary') || '#14b8a6';
    const cachedSize = (localStorage.getItem('theme-size') as 'Small' | 'Medium' | 'Large') || 'Medium';
    const cachedArFont = localStorage.getItem('theme-ar-font') || 'Cairo';
    const cachedEnFont = localStorage.getItem('theme-en-font') || 'Inter';
    const cachedLayout = (localStorage.getItem('theme-layout') as 'Compact' | 'Comfortable') || 'Comfortable';
    const cachedCustomStr = localStorage.getItem('theme-custom-colors');
    
    let cachedCustomColors: ColorTheme | undefined = undefined;
    if (cachedCustomStr) {
      try {
        cachedCustomColors = JSON.parse(cachedCustomStr);
      } catch (e) {
        console.error('Failed to parse cached custom colors:', e);
      }
    }

    setThemeState(cachedTheme);
    setPrimaryColorState(cachedPrimary);
    setFontSizeState(cachedSize);
    setArabicFontState(cachedArFont);
    setEnglishFontState(cachedEnFont);
    setLayoutStyleState(cachedLayout);
    setCustomColorsState(cachedCustomColors);

    applyTheme(cachedTheme, cachedPrimary, cachedSize, cachedArFont, cachedEnFont, cachedLayout, cachedCustomColors);
    
    // Asynchronous database update check
    refreshTheme();
  }, []);

  // Listen to system preferences changes (prefers-color-scheme)
  useEffect(() => {
    if (typeof window === 'undefined' || window.location.pathname === '/login') {
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemThemeChange = () => {
      const currentTheme = localStorage.getItem('theme-mode') || 'Dark';
      if (currentTheme === 'System') {
        const cachedSize = (localStorage.getItem('theme-size') as any) || 'Medium';
        const cachedArFont = localStorage.getItem('theme-ar-font') || 'Cairo';
        const cachedEnFont = localStorage.getItem('theme-en-font') || 'Inter';
        const cachedLayout = (localStorage.getItem('theme-layout') as any) || 'Comfortable';
        const cachedCustomStr = localStorage.getItem('theme-custom-colors');
        const cachedCustom = cachedCustomStr ? JSON.parse(cachedCustomStr) : undefined;
        
        applyTheme('System', '#14b8a6', cachedSize, cachedArFont, cachedEnFont, cachedLayout, cachedCustom);
      }
    };
    
    // Standard event listener register
    media.addEventListener('change', handleSystemThemeChange);
    
    // Listen to local hot-reload notifications
    const handleThemeChangedEvent = () => {
      refreshTheme();
    };
    window.addEventListener('themeChanged', handleThemeChangedEvent);

    return () => {
      media.removeEventListener('change', handleSystemThemeChange);
      window.removeEventListener('themeChanged', handleThemeChangedEvent);
    };
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        primaryColor,
        setPrimaryColor,
        fontSize,
        setFontSize,
        arabicFont,
        setArabicFont,
        englishFont,
        setEnglishFont,
        layoutStyle,
        setLayoutStyle,
        refreshTheme,
        customColors,
        setCustomColors
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
