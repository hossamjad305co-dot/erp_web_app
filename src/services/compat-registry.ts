// src/services/compat-registry.ts
// Compatibility registry recording the migration coverage status of legacy routes.

export interface CompatRoute {
  path: string;
  isMigrated: boolean;
  notes: string;
}

export const COMPAT_REGISTRY: Record<string, CompatRoute> = {
  '/api/auth/login': {
    path: '/api/auth/login',
    isMigrated: true,
    notes: 'Uses global users table. Fully compatible.'
  },
  '/api/accounts': {
    path: '/api/accounts',
    isMigrated: false,
    notes: 'Fallback queries legacy account_code. Scoped compatibility views map results.'
  },
  '/api/reports/trial-balance': {
    path: '/api/reports/trial-balance',
    isMigrated: false,
    notes: 'Preserves legacy natural primary keys. Fully active.'
  }
};

export function getCompatRoute(path: string): CompatRoute | undefined {
  return COMPAT_REGISTRY[path];
}
