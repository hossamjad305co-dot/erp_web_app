import { useState, useEffect, useRef, useCallback, CSSProperties } from 'react';

export function useActiveIndicator(
  activeTab: string,
  sidebarCollapsed: boolean,
  collapsedCategories: Record<string, boolean>,
  pinnedTabs: string[],
  recentTabs: string[],
  showMobileSidebar?: boolean
) {
  const [desktopIndicatorStyle, setDesktopIndicatorStyle] = useState<CSSProperties>({ opacity: 0 });
  const [mobileIndicatorStyle, setMobileIndicatorStyle] = useState<CSSProperties>({ opacity: 0 });
  const desktopContainerRef = useRef<HTMLDivElement>(null);
  const mobileContainerRef = useRef<HTMLDivElement>(null);

  const updateIndicators = useCallback(() => {
    // 1. Desktop indicator
    if (desktopContainerRef.current) {
      const activeEl = desktopContainerRef.current.querySelector('.sidebar-link.active-link') as HTMLElement;
      if (activeEl) {
        setDesktopIndicatorStyle({
          transform: `translateY(${activeEl.offsetTop}px)`,
          height: `${activeEl.offsetHeight}px`,
          opacity: 1
        });
      } else {
        setDesktopIndicatorStyle({ opacity: 0 });
      }
    }

    // 2. Mobile indicator
    if (mobileContainerRef.current) {
      const activeEl = mobileContainerRef.current.querySelector('.sidebar-link.active-link') as HTMLElement;
      if (activeEl) {
        setMobileIndicatorStyle({
          transform: `translateY(${activeEl.offsetTop}px)`,
          height: `${activeEl.offsetHeight}px`,
          opacity: 1
        });
      } else {
        setMobileIndicatorStyle({ opacity: 0 });
      }
    }
  }, [desktopContainerRef, mobileContainerRef]);

  useEffect(() => {
    // Run after DOM settles
    const timer = setTimeout(updateIndicators, 50);
    return () => clearTimeout(timer);
  }, [activeTab, sidebarCollapsed, collapsedCategories, pinnedTabs, recentTabs, showMobileSidebar, updateIndicators]);

  useEffect(() => {
    window.addEventListener('resize', updateIndicators);
    return () => window.removeEventListener('resize', updateIndicators);
  }, [updateIndicators]);

  return {
    desktopIndicatorStyle,
    mobileIndicatorStyle,
    desktopContainerRef,
    mobileContainerRef,
    triggerUpdate: updateIndicators
  };
}
