import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import path from "node:path";
import pg from "pg";

// PGlite has a single connection. Reserve it for each entire transaction,
// including the database migrations, while standalone queries wait their turn.
export async function createPool(directory) {
  const db = await PGlite.create(path.join(directory, "postgres"), {
    extensions: { vector },
    parsers: { 17: pg.types.getTypeParser(17), 20: Number, 1700: Number, 1114: value => value },
  });
  await db.exec("SET timezone='UTC'; SET datestyle='ISO,YMD'");
  let tail = Promise.resolve();
  async function connect() {
    const previous = tail;
    let release;
    tail = new Promise(done => { release = done; });
    await previous;
    return {
      release,
      async query(sql, params) {
        if (!params && sql.includes(";")) return (await db.exec(sql)).at(-1);
        return db.query(sql, params);
      },
    };
  }
  return {
    connect,
    on() {}, // No network or idle client events.
    async query(sql, params) {
      const client = await connect();
      try { return await client.query(sql, params); }
      finally { client.release(); }
    },
    async end() { await tail; await db.close(); },
  };
}
