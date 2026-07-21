// src/services/storage/index.ts
import { StorageProvider } from './storage-interface';
import { LocalStorageProvider } from './local-storage';
import { SupabaseStorageProvider } from './supabase-storage';

let activeProvider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (activeProvider) return activeProvider;

  // Read provider configuration from env
  const providerType = process.env.STORAGE_PROVIDER || 'local';

  if (providerType === 'supabase' && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    activeProvider = new SupabaseStorageProvider();
  } else {
    activeProvider = new LocalStorageProvider();
  }

  return activeProvider;
}

export * from './storage-interface';
