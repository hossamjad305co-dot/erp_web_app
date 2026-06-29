import { open, Database } from 'sqlite';
import path from 'path';
import fs from 'fs';
import { DbService } from './db-interface';

class Mutex {
  private queue: (() => void)[] = [];
  private locked = false;

  async acquire(): Promise<void> {
    if (!this.locked) {
      this.locked = true;
      return;
    }
    return new Promise<void>((resolve) => {
      this.queue.push(resolve);
    });
  }

  release(): void {
    if (this.queue.length > 0) {
      const next = this.queue.shift();
      if (next) next();
    } else {
      this.locked = false;
    }
  }
}

// Module-level connection reference to share the open database connection across request instances
let globalDb: Database | null = null;

export class SqliteDbService implements DbService {
  private static transactionMutex = new Mutex();
  private dbPath: string;
  private inTransaction = false;

  constructor() {
    // Resolve path to erp.db in the project root or AppData
    this.dbPath = process.env.DATABASE_URL || path.join(process.cwd(), 'erp.db');
  }

  async initialize(): Promise<void> {
    if (globalDb) return;

    // Ensure parent directory exists
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Lazy-load sqlite3 dynamically only when initializing SQLite db. 
    // This prevents Vercel build container from trying to link native sqlite3 binaries at build time.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sqlite3 = require('sqlite3');

    globalDb = await open({
      filename: this.dbPath,
      driver: sqlite3.Database,
    });

    // Enable foreign keys
    await globalDb.run('PRAGMA foreign_keys = ON;');
  }

  private getDb(): Database {
    if (!globalDb) {
      throw new Error('Database not initialized. Call initialize() first.');
    }
    return globalDb;
  }

  async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const db = this.getDb();
    return db.all<T[]>(sql, ...params);
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ lastID?: number | string; rowsAffected: number }> {
    const db = this.getDb();
    const result = await db.run(sql, ...params);
    return {
      lastID: result.lastID,
      rowsAffected: result.changes ?? 0,
    };
  }

  async beginTransaction(): Promise<void> {
    await SqliteDbService.transactionMutex.acquire();
    this.inTransaction = true;
    try {
      await this.execute('BEGIN TRANSACTION;');
    } catch (err) {
      this.inTransaction = false;
      SqliteDbService.transactionMutex.release();
      throw err;
    }
  }

  async commit(): Promise<void> {
    if (!this.inTransaction) return;
    try {
      await this.execute('COMMIT;');
    } finally {
      this.inTransaction = false;
      SqliteDbService.transactionMutex.release();
    }
  }

  async rollback(): Promise<void> {
    if (!this.inTransaction) return;
    try {
      await this.execute('ROLLBACK;');
    } finally {
      this.inTransaction = false;
      SqliteDbService.transactionMutex.release();
    }
  }

  async runInTransaction<T>(work: (db: DbService) => Promise<T>): Promise<T> {
    await this.beginTransaction();
    try {
      const result = await work(this);
      await this.commit();
      return result;
    } catch (err) {
      await this.rollback();
      throw err;
    }
  }

  async backup(backupName: string): Promise<string> {
    const backupDir = path.join(process.cwd(), 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${backupName}_${timestamp}.db`;
    const backupPath = path.join(backupDir, filename);

    // Copy SQLite file
    await fs.promises.copyFile(this.dbPath, backupPath);
    return backupPath;
  }

  async restore(backupFilePath: string): Promise<void> {
    if (!fs.existsSync(backupFilePath)) {
      throw new Error(`Backup file not found at ${backupFilePath}`);
    }

    // Close current connection
    if (globalDb) {
      await globalDb.close();
      globalDb = null;
    }

    // Copy backup file over active database
    await fs.promises.copyFile(backupFilePath, this.dbPath);

    // Re-initialize
    await this.initialize();
  }
}
