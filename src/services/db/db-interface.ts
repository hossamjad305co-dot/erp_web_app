export interface DbService {
  initialize(): Promise<void>;
  query<T>(sql: string, params?: any[]): Promise<T[]>;
  execute(sql: string, params?: any[]): Promise<{ lastID?: number | string; rowsAffected: number }>;
  beginTransaction(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  backup(backupName: string): Promise<string>;
  restore(backupFilePath: string): Promise<void>;
}
