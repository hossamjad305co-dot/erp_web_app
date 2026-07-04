'use client';

import React, { createContext, useContext, useState, useRef, useEffect } from 'react';
import LoadingOverlay from './loading-overlay';

interface LoadingContextType {
  isLoading: boolean;
  showLoading: () => void;
  hideLoading: () => void;
  startTransition: (cb: () => void) => void;
  registerLoadingTask: (id?: string) => () => void;
}

const LoadingContext = createContext<LoadingContextType>({
  isLoading: false,
  showLoading: () => {},
  hideLoading: () => {},
  startTransition: () => {},
  registerLoadingTask: () => () => {},
});

export const useLoading = () => useContext(LoadingContext);

export const LoadingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [shouldRender, setShouldRender] = useState(false);
  const activeTasks = useRef(0);
  const transitionTimer = useRef<NodeJS.Timeout | null>(null);

  const showLoading = () => {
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

  // Effect to clean up/unmount the overlay DOM element when fade-out finishes
  useEffect(() => {
    if (!isLoading && shouldRender) {
      const timer = setTimeout(() => {
        if (activeTasks.current === 0) {
          setShouldRender(false);
        }
      }, 600); // Wait for the 500ms CSS fade-out transition to complete
      return () => clearTimeout(timer);
    }
  }, [isLoading, shouldRender]);

  const registerLoadingTask = (id?: string) => {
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
    // Register a transition task to keep the loader active
    const resolveTransition = registerLoadingTask('transition');
    cb();
    
    // Give 350ms for the component to render, mount, and register its own loading tasks
    if (transitionTimer.current) clearTimeout(transitionTimer.current);
    transitionTimer.current = setTimeout(() => {
      resolveTransition();
    }, 350);
  };

  return (
    <LoadingContext.Provider value={{ isLoading, showLoading, hideLoading, startTransition, registerLoadingTask }}>
      {children}
      {shouldRender && <LoadingOverlay isVisible={isLoading} />}
    </LoadingContext.Provider>
  );
};
