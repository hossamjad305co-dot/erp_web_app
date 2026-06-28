import { cache } from 'react';
import { headers } from 'next/headers';
import { DbService } from './db-interface';
import { SqliteDbService } from './sqlite-service';
import { PostgresDbService } from './postgres-service';
import { initializeDatabase } from './init-db';
import { validateConfig } from '../config';

// Validate config during module load
validateConfig();

// Singleton instance fallback for offline scripts, migrations, tests, and non-request contexts
const singletonDbService = process.env.DB_TYPE === 'postgres'
  ? new PostgresDbService()
  : new SqliteDbService();

// React request-scoped instantiation. Scopes the database instance to the lifecycle of a single request.
export const getRequestDb = cache(() => {
  validateConfig();
  const dbType = process.env.DB_TYPE || 'sqlite';
  if (dbType === 'postgres') {
    return new PostgresDbService();
  } else {
    return new SqliteDbService();
  }
});

// Exported Proxy that routes calls to the request-scoped instance (if in a request) or singleton fallback (if not)
export const dbService = new Proxy({} as DbService, {
  get(target, prop, receiver) {
    let activeDb: DbService;
    try {
      // headers() will throw an error if called outside Next.js request context (e.g., in standalone scripts/tests)
      headers();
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
