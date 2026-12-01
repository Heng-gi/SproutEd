export interface SqlExecutor {
  execute<Row extends object = Record<string, unknown>>(sql: string, values?: readonly unknown[]): Promise<[Row[]]>;
  query<Row extends object = Record<string, unknown>>(sql: string, values?: readonly unknown[]): Promise<[Row[]]>;
}

export interface DatabaseConnection extends SqlExecutor {
  beginTransaction(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  release(): void;
}

export interface DatabasePool extends SqlExecutor {
  getConnection(): Promise<DatabaseConnection>;
  end(): Promise<void>;
}
