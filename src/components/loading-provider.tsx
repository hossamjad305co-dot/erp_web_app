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
  const taskTimers = useRef<Set<NodeJS.Timeout>>(new Set());

  // Clean up all timers on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (transitionTimer.current) clearTimeout(transitionTimer.current);
      taskTimers.current.forEach(t => clearTimeout(t));
      taskTimers.current.clear();
    };
  }, []);

  const showLoading = (v: 'fullscreen' | 'content' = 'fullscreen') => {
    setVariant(v);
    activeTasks.current += 1;
    setIsLoading(true);
    setShouldRender(true);

    // Hard fallback timer to guarantee loader clears under any condition
    const maxTimeout = v === 'fullscreen' ? 5000 : 1200;
    const timer = setTimeout(() => {
      hideLoading();
    }, maxTimeout);
    taskTimers.current.add(timer);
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
      }, 400); // Allow fade-out transition to complete
      return () => clearTimeout(timer);
    }
  }, [isLoading, shouldRender]);

  const registerLoadingTask = (id?: string, v: 'fullscreen' | 'content' = 'content') => {
    setVariant(v);
    activeTasks.current += 1;
    setIsLoading(true);
    setShouldRender(true);
    
    // Safe fallback timeout (1200ms for content navigation, 5000ms for initial boot)
    const maxTimeout = v === 'fullscreen' ? 5000 : 1200;
    let resolved = false;
    let timer: NodeJS.Timeout;

    const resolve = () => {
      if (!resolved) {
        resolved = true;
        hideLoading();
      }
    };

    timer = setTimeout(() => {
      taskTimers.current.delete(timer);
      resolve();
    }, maxTimeout);

    taskTimers.current.add(timer);

    return () => {
      clearTimeout(timer);
      taskTimers.current.delete(timer);
      resolve();
    };
  };

  const startTransition = (cb: () => void) => {
    setVariant('content');
    
    // Register the transition as an auto-timeout task (950ms target)
    const resolveTransition = registerLoadingTask('transition', 'content');
    
    cb();
    
    if (transitionTimer.current) clearTimeout(transitionTimer.current);
    transitionTimer.current = setTimeout(() => {
      resolveTransition();
    }, 950);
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
