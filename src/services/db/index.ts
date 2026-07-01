import { workUnitAsyncStorage } from 'next/dist/server/app-render/work-unit-async-storage.external';
import { after } from 'next/server';
import { DbService } from './db-interface';
import { PostgresDbService } from './postgres-service';
import { initializeDatabase } from './init-db';

// Singleton instance fallback for offline scripts, migrations, tests, and non-request contexts
const singletonDbService = new PostgresDbService();

const requestDbInstances = new Map<string, PostgresDbService>();

// Scopes the database instance to the lifecycle of a single request.
export function getRequestDb(): PostgresDbService {
  let requestId: string | null = null;
  try {
    const store: any = workUnitAsyncStorage.getStore();
    if (store && store.headers) {
      requestId = store.headers.get('x-request-id');
    }
  } catch {
    // ignore
  }

  if (!requestId) {
    return singletonDbService;
  }

  let instance = requestDbInstances.get(requestId);
  if (!instance) {
    instance = new PostgresDbService();
    requestDbInstances.set(requestId, instance);

    try {
      after(async () => {
        const inst = requestDbInstances.get(requestId!);
        if (inst) {
          await inst.cleanupTransaction();
          requestDbInstances.delete(requestId!);
        }
      });
    } catch {
      // after() might not be supported in some environments (e.g. static generation)
    }
  }

  return instance;
}

// Exported Proxy that routes calls to the request-scoped instance (if in a request) or singleton fallback (if not)
export const dbService = new Proxy({} as DbService, {
  get(target, prop, receiver) {
    let activeDb: DbService;
    try {
      const store = workUnitAsyncStorage.getStore();
      if (!store) throw new Error('Outside request context');
      activeDb = getRequestDb();
    } catch {
      // Fallback for migrations, tests, cron tasks, or seeding scripts outside request context
      activeDb = singletonDbService;
    }

    const value = Reflect.get(activeDb, prop, receiver);
    if (typeof value === 'function') {
      return value.bind(activeDb);
    }
    return value;
  }
});

let isInitialized = false;

// Safe wrapper to ensure database is created and seeded before executing queries
export async function getDb(): Promise<DbService> {
  if (!isInitialized) {
    try {
      await initializeDatabase();
      isInitialized = true;
    } catch (err) {
      console.error('Database initialization failed:', err);
    }
  }
  return dbService;
}
