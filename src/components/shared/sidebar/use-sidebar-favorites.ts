import { useState, MouseEvent } from 'react';

export function useSidebarFavorites() {
  const [pinnedTabs, setPinnedTabs] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('alrazzaq-pinned-tabs');
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (e) {
          console.error('Failed to parse pinned tabs:', e);
        }
      }
    }
    return ['dashboard'];
  });

  const [recentTabs, setRecentTabs] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('alrazzaq-recent-tabs');
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (e) {
          console.error('Failed to parse recent tabs:', e);
        }
      }
    }
    return [];
  });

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
