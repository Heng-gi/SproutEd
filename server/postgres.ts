import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import type { Pool, PoolClient } from "pg";
import type { DatabasePool, SqlExecutor } from "./database-types.ts";

const typeParsers = new Map<number, (value: string) => unknown>([
  [pg.types.builtins.TIMESTAMP, value => value],
  [pg.types.builtins.INT8, Number],
  [pg.types.builtins.NUMERIC, Number],
]);

function executor(client: Pool | PoolClient): SqlExecutor {
  async function query<Row extends object>(sql: string, values: readonly unknown[] = []): Promise<[Row[]]> {
    // Translate application parameter markers into PostgreSQL's numbered parameters.
    let position = 0;
    const text = sql.replace(/'(?:''|[^'])*'|\?/g, token => token === "?" ? "$" + (++position) : token);
    const result = await client.query<Row>(text, [...values]);
    return [result.rows];
  }

  return { query, execute: query };
}

async function migrate(pool: Pool, directory: string) {
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    await connection.query("SELECT pg_advisory_xact_lock(1862575884)");
    await connection.query("CREATE TABLE IF NOT EXISTS ailearner_migrations (version TEXT PRIMARY KEY)");
    const prior = await connection.query<{version: string}>("SELECT version FROM ailearner_migrations");
    const applied = new Set(prior.rows.map(row => row.version));
    const files = (await readdir(directory)).filter(file => /^\d+_.+\.sql$/.test(file)).sort();
    for (const file of files) {
      if (applied.has(file)) continue;
      await connection.query(await readFile(path.join(directory, file), "utf8"));
      await connection.query("INSERT INTO ailearner_migrations (version) VALUES ($1)", [file]);
    }
    // Earlier cache keys could reuse another conversation's text. Recompute from
    // the owner's messages once, under the same lock and transaction as schema upgrades.
    const repair = "002_rebuild_scoped_conversation_memory";
    if (!applied.has(repair)) {
      const {readTables} = await import("./database.ts");
      const {workspace} = await import("./workspace.ts");
      const {syncConversationTreeMemory} = await import("./treemem-store.ts");
      const conn = executor(connection);
      const [owners] = await conn.query<{user_id: string; preferences: unknown}>(`
        SELECT user_id, preferences FROM users u
        WHERE EXISTS (SELECT 1 FROM conversation_memory_nodes n WHERE n.owner_id = u.user_id)
        ORDER BY user_id FOR UPDATE
      `);
      for (const {user_id, preferences} of owners) {
        const state = workspace(await readTables(conn, user_id), preferences);
        await syncConversationTreeMemory(conn, user_id, state);
      }
      await connection.query("INSERT INTO ailearner_migrations (version) VALUES ($1)", [repair]);
    }
    await connection.query("COMMIT");
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function connectPostgres(root: string, env: NodeJS.ProcessEnv): Promise<DatabasePool> {
  const connectionString = env.POSTGRES_URL;
  if (connectionString && !["postgres:", "postgresql:"].includes(new URL(connectionString).protocol)) {
    throw new Error("POSTGRES_URL must use postgres:// or postgresql://.");
  }
  const pool: Pool = env.SPROUTED_EMBEDDED === "1"
    ? await (await import(new URL("../scripts/windows/database.mjs", import.meta.url).href)).createPool(env.AILEARNER_DATA_DIR)
    : new pg.Pool({
    ...(connectionString ? {connectionString} : {
      host: env.POSTGRES_HOST || "127.0.0.1",
      port: Number(env.POSTGRES_PORT || 5432),
      database: env.POSTGRES_DB || "ailearner",
      user: env.POSTGRES_USER || "ailearner",
      password: env.POSTGRES_PASSWORD,
    }),
    max: 8,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5000,
    options: "-c timezone=UTC -c datestyle=ISO,YMD -c statement_timeout=30000",
    types: {
      getTypeParser(oid, format) {
        return typeParsers.get(oid) ?? pg.types.getTypeParser(oid, format);
      },
    },
  });
  pool.on("error", (error: Error) => console.error("PostgreSQL idle connection lost", error.name));
  try {
    await migrate(pool, path.join(root, "db", "postgres"));
  } catch (error) {
    await pool.end();
    throw error;
  }
  return {
    ...executor(pool),
    async getConnection() {
      const client = await pool.connect();
      return {
        ...executor(client),
        beginTransaction: async () => { await client.query("BEGIN"); },
        commit: async () => { await client.query("COMMIT"); },
        rollback: async () => { await client.query("ROLLBACK"); },
        release: () => client.release(),
      };
    },
    end: () => pool.end(),
  };
}
