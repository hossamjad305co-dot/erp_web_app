import { workUnitAsyncStorage } from 'next/dist/server/app-render/work-unit-async-storage.external';
import { after } from 'next/server';
import { DbService } from './db-interface';
import { PostgresDbService } from './postgres-service';
import { initializeDatabase } from './init-db';

// Singleton instance fallback for offline scripts, migrations, tests, and non-request contexts
const singletonDbService = new PostgresDbService();

// Scopes the database instance to the lifecycle of a single request.
const requestDbInstances = new WeakMap<any, PostgresDbService>();

export function getRequestDb(): PostgresDbService {
  let store: any = null;
  try {
    store = workUnitAsyncStorage.getStore();
  } catch {
    // ignore
  }

  if (!store) {
    return singletonDbService;
  }

  let instance = requestDbInstances.get(store);
  if (!instance) {
    instance = new PostgresDbService();
    requestDbInstances.set(store, instance);

    try {
      after(async () => {
        const inst = requestDbInstances.get(store);
        if (inst) {
          await inst.cleanupTransaction();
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

let initPromise: Promise<void> | null = null;

// Safe wrapper to ensure database is created and seeded before executing queries
export async function getDb(): Promise<DbService> {
  if (!initPromise) {
    initPromise = (async () => {
      try {
        await initializeDatabase();
      } catch (err) {
        initPromise = null; // reset to retry on next request
        console.error('Database initialization failed:', err);
        throw err;
      }
    })();
  }
  await initPromise;
  return dbService;
}
