export interface DbService {
  initialize(): Promise<void>;
  query<T>(sql: string, params?: unknown[], txClient?: any): Promise<T[]>;
  execute(sql: string, params?: unknown[], txClient?: any): Promise<{ lastID?: number | string; rowsAffected: number }>;
  beginTransaction(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  runInTransaction<T>(work: (db: DbService) => Promise<T>): Promise<T>;
  backup(backupName: string): Promise<string>;
  restore(backupFilePath: string): Promise<void>;
}
