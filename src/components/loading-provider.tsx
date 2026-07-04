'use client';

import React, { createContext, useContext, useState, useRef, useEffect } from 'react';
import LoadingOverlay from './loading-overlay';

interface LoadingContextType {
  isLoading: boolean;
  variant: 'fullscreen' | 'content';
  setVariant: (v: 'fullscreen' | 'content') => void;
  showLoading: (v?: 'fullscreen' | 'content') => void;
  hideLoading: () => void;
  startTransition: (cb: () => void) => void;
  registerLoadingTask: (id?: string, v?: 'fullscreen' | 'content') => () => void;
}

const LoadingContext = createContext<LoadingContextType>({
  isLoading: false,
  variant: 'fullscreen',
  setVariant: () => {},
  showLoading: () => {},
  hideLoading: () => {},
  startTransition: () => {},
  registerLoadingTask: () => () => {},
});

export const useLoading = () => useContext(LoadingContext);

export const LoadingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [shouldRender, setShouldRender] = useState(false);
  const [variant, setVariant] = useState<'fullscreen' | 'content'>('fullscreen');
  const activeTasks = useRef(0);
  const transitionTimer = useRef<NodeJS.Timeout | null>(null);

  const showLoading = (v: 'fullscreen' | 'content' = 'fullscreen') => {
    setVariant(v);
    activeTasks.current += 1;
    setIsLoading(true);
    setShouldRender(true);
  };

  const hideLoading = () => {
    activeTasks.current = Math.max(0, activeTasks.current - 1);
    if (activeTasks.current === 0) {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isLoading && shouldRender) {
      const timer = setTimeout(() => {
        if (activeTasks.current === 0) {
          setShouldRender(false);
        }
      }, 600); // Allow fade-out transition to complete
      return () => clearTimeout(timer);
    }
  }, [isLoading, shouldRender]);

  const registerLoadingTask = (id?: string, v: 'fullscreen' | 'content' = 'content') => {
    // If we register a task during active navigation/data fetching, set target variant
    setVariant(v);
    activeTasks.current += 1;
    setIsLoading(true);
    setShouldRender(true);
    
    let resolved = false;
    return () => {
      if (!resolved) {
        resolved = true;
        hideLoading();
      }
    };
  };

  const startTransition = (cb: () => void) => {
    // Ensure we trigger content variant for navigation/tab switches
    setVariant('content');
    const resolveTransition = registerLoadingTask('transition', 'content');
    cb();
    
    // Give 350ms for the target page components to mount and register their fetch tasks
    if (transitionTimer.current) clearTimeout(transitionTimer.current);
    transitionTimer.current = setTimeout(() => {
      resolveTransition();
    }, 350);
  };

  return (
    <LoadingContext.Provider value={{ 
      isLoading, 
      variant, 
      setVariant, 
      showLoading, 
      hideLoading, 
      startTransition, 
      registerLoadingTask 
    }}>
      {children}
      {shouldRender && variant === 'fullscreen' && <LoadingOverlay variant="fullscreen" isVisible={isLoading} />}
    </LoadingContext.Provider>
  );
};
