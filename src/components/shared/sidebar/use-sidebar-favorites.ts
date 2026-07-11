import { useState, useEffect, MouseEvent } from 'react';

export function useSidebarFavorites() {
  const [pinnedTabs, setPinnedTabs] = useState<string[]>(['dashboard']);
  const [recentTabs, setRecentTabs] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedPinned = localStorage.getItem('alrazzaq-pinned-tabs');
      if (savedPinned) {
        try {
          setPinnedTabs(JSON.parse(savedPinned));
        } catch (e) {
          console.error('Failed to parse pinned tabs:', e);
        }
      }
      const savedRecent = localStorage.getItem('alrazzaq-recent-tabs');
      if (savedRecent) {
        try {
          setRecentTabs(JSON.parse(savedRecent));
        } catch (e) {
          console.error('Failed to parse recent tabs:', e);
        }
      }
    }
  }, []);

  const togglePinTab = (e: MouseEvent, tab: string) => {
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
    if (nextRecent.length > 4) {
      nextRecent = nextRecent.slice(0, 4);
    }
    setRecentTabs(nextRecent);
    localStorage.setItem('alrazzaq-recent-tabs', JSON.stringify(nextRecent));
  };

  return {
    pinnedTabs,
    recentTabs,
    togglePinTab,
    addRecentTab
  };
}
