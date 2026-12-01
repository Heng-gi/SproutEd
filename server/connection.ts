import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir } from "node:fs/promises";
import { connectPostgres } from "./postgres.ts";
import type { DatabaseConnection, DatabasePool } from "./database-types.ts";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const dataDirectory = process.env.AILEARNER_DATA_DIR || path.join(root, ".local");
export async function connectDatabase(): Promise<DatabasePool> {
  await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
  return connectPostgres(root, process.env);
}
export async function transaction<Result>(pool: DatabasePool, fn: (conn: DatabaseConnection) => Promise<Result>,
  {consistentRead = false} = {}): Promise<Result> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    if (consistentRead) await conn.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
