// src/services/context-store.ts
import { AsyncLocalStorage } from 'async_hooks';
import { ActiveContext } from '../types/tenant';

// Core storage to hold the request-scoped tenant/company/user context
export const contextStorage = new AsyncLocalStorage<ActiveContext>();

export function getActiveContext(): ActiveContext | undefined {
  return contextStorage.getStore();
}
