import mysql from "mysql2/promise";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir, readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { keys, tableNames } from "./records.mjs";
import { validKey, requireValue } from "./values.mjs";
import { migrateUsernames } from "./usernames.mjs";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const dataDirectory = process.env.AILEARNER_DATA_DIR || path.join(root, ".local");
export async function connectDatabase() {
  await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
  let config;
  if (process.env.MYSQL_URL) {
    const url = new URL(process.env.MYSQL_URL);
    if (url.protocol !== "mysql:") throw new Error("MYSQL_URL 需要以 mysql:// 开头");
    config = {
      host: url.hostname,
      port: Number(url.port || 3306),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.slice(1)),
    };
  } else if (process.env.MYSQL_HOST) {
    config = {
      host: process.env.MYSQL_HOST,
      port: Number(process.env.MYSQL_PORT || 3306),
      user: process.env.MYSQL_USER || "ailearner",
      password: process.env.MYSQL_PASSWORD,
      database: process.env.MYSQL_DATABASE || "ailearner",
    };
  } else {
    const conf = JSON.parse(
      await readFile(path.join(dataDirectory, "mysql-local.json"), "utf8").catch(() => {
        throw new Error("请先运行 npm run db:local，或在 .env 中配置已有的 MySQL。");
      }),
    );
    config = {
      socketPath: path.join(dataDirectory, "mysql.sock"),
      user: "ailearner",
      password: conf.password,
      database: process.env.MYSQL_DATABASE || "ailearner",
    };
  }
  const pool = mysql.createPool({
    ...config,
    connectionLimit: 6,
    dateStrings: true,
    timezone: "Z",
    charset: "utf8mb4",
    decimalNumbers: true,
  });
  pool.on("connection", (conn) => conn.query("SET SESSION time_zone = '+00:00'"));
  try {
    const ddl = await readFile(path.join(root, "db", "schema.sql"), "utf8");
    const conn = await pool.getConnection();
    try {
      const [[lock]] = await conn.query("SELECT GET_LOCK(CONCAT(DATABASE(),'.schema'),30) acquired");
      if (lock.acquired !== 1) throw new Error("数据库初始化正忙，请重试");
      for (const sql of ddl
        .split(/;\s*(?:\n|$)/)
        .map((s) => s.trim())
        .filter(Boolean))
        await conn.query(sql);
      await migrateUsernames(conn);
    } finally {
      await conn.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(),'.schema'))");
      conn.release();
    }
  } catch (e) {
    await pool.end();
    throw e;
  }
  return pool;
}
export async function transaction(pool, fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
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
const userFields = new Set(["user_id", "owner_id", "created_by", "uploader_id"]);
const scoped = (col) => col.endsWith("_id") && !userFields.has(col) && col !== "model_id";
function sqlValue(user, col, val) {
  if (val == null) return null;
  if (scoped(col)) {
    requireValue(validKey(val), "数据编号无效");
    return user + ":" + val;
  }
  if (userFields.has(col)) {
    requireValue(val === user, "用户归属不符");
    return val;
  }
  return typeof val === "object" ? JSON.stringify(val) : val;
}
function workspaceScope(table, user) {
  const key = keys[table].split(" ")[0];
  return userFields.has(key)
    ? { clause: key + " = ?", value: user }
    : { clause: key + " LIKE ?", value: user + ":%" };
}

export async function removeWorkspace(conn, user) {
  // Replies can point to other messages in the same batch. Release that self-reference first.
  const messages = workspaceScope("messages", user);
  await conn.execute("UPDATE messages SET parent_message_id=NULL WHERE " + messages.clause +
    " AND parent_message_id IS NOT NULL", [messages.value]);
  for (const table of [...tableNames].reverse()) {
    const { clause, value } = workspaceScope(table, user);
    await conn.execute("DELETE FROM " + table + " WHERE " + clause, [value]);
  }
}

export async function readTables(conn, user) {
  const tables = {};
  for (const table of tableNames) {
    const { clause, value } = workspaceScope(table, user);
    const [rows] = await conn.execute(
      "SELECT * FROM " + table + " WHERE " + clause, [value],
    );
    for (const row of rows)
      for (const [col, val] of Object.entries(row)) {
        if (val != null && scoped(col)) row[col] = val.slice(user.length + 1);
      }
    tables[table] = rows;
  }
  return tables;
}
const softTables = new Set([
  "courses",
  "folders",
  "documents",
  "conversations",
  "highlights",
  "notes",
  "knowledge_points",
  "questions",
  "practice_sessions",
]);
function where(table, user, row) {
  const pk = keys[table].split(" ");
  return { clause: pk.map((k) => k + "=?").join(" AND "), values: pk.map((k) => sqlValue(user, k, row[k])) };
}
async function writeRow(conn, user, table, row, previous) {
  const fields = Object.keys(row),
    pk = keys[table].split(" ");
  if (previous) {
    const changed = fields.filter((k) => !pk.includes(k) && !isDeepStrictEqual(row[k], previous[k]));
    if (!changed.length) return;
    const match = where(table, user, row);
    await conn.execute(
      "UPDATE " + table + " SET " + changed.map((k) => k + "=?").join(",") + " WHERE " + match.clause,
      [...changed.map((k) => sqlValue(user, k, row[k])), ...match.values],
    );
  } else {
    if (softTables.has(table)) {
      const match = where(table, user, row);
      const [[removed]] = await conn.execute(
        "SELECT deleted_at FROM " + table + " WHERE " + match.clause,
        match.values,
      );
      if (removed?.deleted_at) {
        const updates = fields.filter((k) => !pk.includes(k));
        await conn.execute(
          "UPDATE " + table + " SET " + updates.map((k) => k + "=?").join(",") + " WHERE " + match.clause,
          [...updates.map((k) => sqlValue(user, k, row[k])), ...match.values],
        );
        return;
      }
    }
    await conn.execute(
      "INSERT INTO " + table + " (" + fields.join(",") + ") VALUES (" + fields.map(() => "?").join(",") + ")",
      fields.map((k) => sqlValue(user, k, row[k])),
    );
  }
}
export async function writeChanges(conn, user, before, after) {
  const pendingSoft = [];
  for (const table of [...tableNames].reverse()) {
    for (const [id, row] of before[table])
      if (!after[table].has(id)) {
        const match = where(table, user, row);
        if (softTables.has(table)) pendingSoft.push([table, match]);
        else await conn.execute("DELETE FROM " + table + " WHERE " + match.clause, match.values);
      }
  }
  // Demote the old origin or primary before promoting another existing link.
  for (const [table, type] of [
    ["conversation_documents", "primary"],
    ["conversation_highlights", "origin"],
  ]) {
    for (const [id, old] of before[table]) {
      const next = after[table].get(id);
      if (old.relation_type === type && next && next.relation_type !== type)
        await writeRow(conn, user, table, next, old);
    }
  }
  for (const table of tableNames)
    for (const [id, row] of after[table]) {
      const old = before[table].get(id);
      if (!isDeepStrictEqual(old, row)) await writeRow(conn, user, table, row, old);
    }
  for (const [table, match] of pendingSoft)
    await conn.execute("UPDATE " + table + " SET deleted_at=UTC_TIMESTAMP(3) WHERE " + match.clause, match.values);
}

const purgeReferences = {
  course_id:"courses", folder_id:"folders", parent_folder_id:"folders",
  document_id:"documents", source_document_id:"documents", last_document_id:"documents",
  chunk_id:"document_chunks", last_chunk_id:"document_chunks",
  conversation_id:"conversations", parent_id:"conversations", last_conversation_id:"conversations",
  message_id:"messages", parent_message_id:"messages", source_message_id:"messages",
  highlight_id:"highlights", note_id:"notes",
  knowledge_id:"knowledge_points", source_knowledge_id:"knowledge_points", target_knowledge_id:"knowledge_points",
  question_id:"questions", source_id:"question_sources", answer_id:"question_answers",
  collection_id:"question_collections", session_id:"practice_sessions", latest_attempt_id:"question_attempts",
};

export async function writePurge(conn, user, tables, before, after) {
  const idOf = (table, row) => JSON.stringify(keys[table].split(" ").map(key => row[key]));
  const removed = Object.fromEntries(tableNames.map(table => [
    table, new Set([...before[table].keys()].filter(id => !after[table].has(id))),
  ]));
  // Old tombstones can still reference a record even when the workspace no longer shows them.
  let changed;
  do {
    changed = false;
    for (const table of tableNames) for (const row of tables[table]) {
      const id = idOf(table, row);
      if (removed[table].has(id) || after[table].has(id)) continue;
      if (Object.entries(purgeReferences).some(([column, parent]) => removed[parent].has(JSON.stringify([row[column]])))) {
        removed[table].add(id);
        changed = true;
      }
    }
  } while (changed);

  // Update surviving quotes, attachments, practice sources and recent pointers before deleting targets.
  for (const table of tableNames) for (const [id,row] of after[table]) {
    const previous = before[table].get(id);
    if (!isDeepStrictEqual(row, previous)) await writeRow(conn, user, table, row, previous);
  }
  for (const row of tables.messages) if (row.parent_message_id && removed.messages.has(idOf("messages", row))) {
    const match = where("messages", user, row);
    await conn.execute("UPDATE messages SET parent_message_id=NULL WHERE " + match.clause, match.values);
  }
  for (const table of [...tableNames].reverse()) for (const row of tables[table]) {
    if (!removed[table].has(idOf(table, row))) continue;
    const match = where(table, user, row);
    await conn.execute("DELETE FROM " + table + " WHERE " + match.clause, match.values);
  }
}
