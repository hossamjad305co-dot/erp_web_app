// src/components/theme-provider.tsx
'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

type Theme = 'Light' | 'Dark';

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
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('Dark');
  const [primaryColor, setPrimaryColorState] = useState('#0d1117');
  const [fontSize, setFontSizeState] = useState<'Small' | 'Medium' | 'Large'>('Medium');
  const [arabicFont, setArabicFontState] = useState('Cairo');
  const [englishFont, setEnglishFontState] = useState('Inter');
  const [layoutStyle, setLayoutStyleState] = useState<'Compact' | 'Comfortable'>('Comfortable');

  const applyTheme = (
    newTheme: Theme,
    primary: string,
    size: 'Small' | 'Medium' | 'Large',
    arFont: string,
    enFont: string,
    layout: 'Compact' | 'Comfortable'
  ) => {
    if (typeof window === 'undefined') return;
    const docEl = document.documentElement;

    // Apply class
    if (newTheme === 'Light') {
      docEl.classList.add('light');
      docEl.classList.remove('dark');
      docEl.style.colorScheme = 'light';
    } else {
      docEl.classList.add('dark');
      docEl.classList.remove('light');
      docEl.style.colorScheme = 'dark';
    }

    // Primary color
    docEl.style.setProperty('--color-primary', primary);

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
  };

  const refreshTheme = async () => {
    try {
      const res = await fetch('/api/settings');
      if (!res.ok) return;
      const data = await res.json();
      const settings = data.settings || {};

      const newTheme = (settings['Theme Mode'] as Theme) || 'Dark';
      const primary = settings['Primary Color'] || '#0d1117';
      const size = (settings['Font Size'] as 'Small' | 'Medium' | 'Large') || 'Medium';
      const arFont = settings['Arabic Font'] || 'Cairo';
      const enFont = settings['English Font'] || 'Inter';
      const layout = (settings['Layout Style'] as 'Compact' | 'Comfortable') || 'Comfortable';

      setThemeState(newTheme);
      setPrimaryColorState(primary);
      setFontSizeState(size);
      setArabicFontState(arFont);
      setEnglishFontState(enFont);
      setLayoutStyleState(layout);

      applyTheme(newTheme, primary, size, arFont, enFont, layout);
    } catch (err) {
      console.error('Failed to load theme from API settings:', err);
    }
  };

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    applyTheme(newTheme, primaryColor, fontSize, arabicFont, englishFont, layoutStyle);
  };

  const setPrimaryColor = (color: string) => {
    setPrimaryColorState(color);
    applyTheme(theme, color, fontSize, arabicFont, englishFont, layoutStyle);
  };

  const setFontSize = (size: 'Small' | 'Medium' | 'Large') => {
    setFontSizeState(size);
    applyTheme(theme, primaryColor, size, arabicFont, englishFont, layoutStyle);
  };

  const setArabicFont = (font: string) => {
    setArabicFontState(font);
    applyTheme(theme, primaryColor, fontSize, font, englishFont, layoutStyle);
  };

  const setEnglishFont = (font: string) => {
    setEnglishFontState(font);
    applyTheme(theme, primaryColor, fontSize, arabicFont, font, layoutStyle);
  };

  const setLayoutStyle = (layout: 'Compact' | 'Comfortable') => {
    setLayoutStyleState(layout);
    applyTheme(theme, primaryColor, fontSize, arabicFont, englishFont, layout);
  };

  // Synchronous initialization on mount
  useEffect(() => {
    const cachedTheme = (localStorage.getItem('theme-mode') as Theme) || 'Dark';
    const cachedPrimary = localStorage.getItem('theme-primary') || '#0d1117';
    const cachedSize = (localStorage.getItem('theme-size') as 'Small' | 'Medium' | 'Large') || 'Medium';
    const cachedArFont = localStorage.getItem('theme-ar-font') || 'Cairo';
    const cachedEnFont = localStorage.getItem('theme-en-font') || 'Inter';
    const cachedLayout = (localStorage.getItem('theme-layout') as 'Compact' | 'Comfortable') || 'Comfortable';

    setThemeState(cachedTheme);
    setPrimaryColorState(cachedPrimary);
    setFontSizeState(cachedSize);
    setArabicFontState(cachedArFont);
    setEnglishFontState(cachedEnFont);
    setLayoutStyleState(cachedLayout);

    applyTheme(cachedTheme, cachedPrimary, cachedSize, cachedArFont, cachedEnFont, cachedLayout);
    
    // Asynchronous database update check
    refreshTheme();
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
        refreshTheme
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
