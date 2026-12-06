import type { SqlExecutor } from "./database-types.ts";
import type { ProjectedRow, ProjectedTables, StoredRow, StoredTables, WorkspaceTable } from "./workspace-types.ts";
import { isDeepStrictEqual } from "node:util";
import { keys, tableNames } from "./records.ts";
import { validKey, requireValue } from "./values.ts";

export { connectDatabase, dataDirectory, root, transaction } from "./connection.ts";

const userFields = new Set(["user_id", "owner_id", "created_by", "uploader_id"]);
const scoped = (col: string) => col.endsWith("_id") && !userFields.has(col) && col !== "model_id";
function sqlValue(user: string, col: string, val: unknown) {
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
function workspaceScope(table: WorkspaceTable, user: string) {
  const key = keys[table].split(" ")[0];
  return userFields.has(key)
    ? { clause: key + " = ?", value: user }
    : { clause: key + " LIKE ?", value: user + ":%" };
}

export async function removeWorkspace(conn: SqlExecutor, user: string) {
  // Replies can point to other messages in the same batch. Release that self-reference first.
  const messages = workspaceScope("messages", user);
  await conn.execute("UPDATE messages SET parent_message_id=NULL WHERE " + messages.clause +
    " AND parent_message_id IS NOT NULL", [messages.value]);
  for (const table of [...tableNames].reverse()) {
    const { clause, value } = workspaceScope(table, user);
    await conn.execute("DELETE FROM " + table + " WHERE " + clause, [value]);
  }
}

export async function readTables(conn: SqlExecutor, user: string): Promise<StoredTables> {
  const tables = {} as StoredTables;
  for (const table of tableNames) {
    const { clause, value } = workspaceScope(table, user);
    const [rows] = await conn.execute<StoredRow>(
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
const selfRefTables = new Set(["messages", "conversation_hierarchy", "folder_hierarchy"]);
const BATCH_INSERT_SIZE = 100;

async function insertBatch(conn: SqlExecutor, user: string, table: WorkspaceTable, rows: ProjectedRow[]) {
  if (!rows.length) return;
  if (rows.length === 1) return writeRow(conn, user, table, rows[0]);
  let start = 0;
  while (start < rows.length) {
    const fields = Object.keys(rows[start]);
    const signature = fields.join(",");
    const batch: ProjectedRow[] = [rows[start]];
    let cursor = start + 1;
    while (cursor < rows.length && batch.length < BATCH_INSERT_SIZE) {
      const nextFields = Object.keys(rows[cursor]);
      if (nextFields.join(",") !== signature) break;
      batch.push(rows[cursor]);
      cursor += 1;
    }
    const rowPlaceholder = "(" + fields.map(() => "?").join(",") + ")";
    const values: unknown[] = [];
    for (const row of batch) {
      for (const field of fields) values.push(sqlValue(user, field, row[field]));
    }
    await conn.execute(
      "INSERT INTO " + table + " (" + signature + ") VALUES " + batch.map(() => rowPlaceholder).join(","),
      values,
    );
    start = cursor;
  }
}
function where(table: WorkspaceTable, user: string, row: ProjectedRow) {
  const pk = keys[table].split(" ");
  return { clause: pk.map((k) => k + "=?").join(" AND "), values: pk.map((k) => sqlValue(user, k, row[k])) };
}
async function writeRow(conn: SqlExecutor, user: string, table: WorkspaceTable, row: ProjectedRow, previous?: ProjectedRow) {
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
export async function writeChanges(conn: SqlExecutor, user: string, before: ProjectedTables, after: ProjectedTables) {
  const pendingSoft: [WorkspaceTable, ReturnType<typeof where>][] = [];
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
  ] as const) {
    for (const [id, old] of before[table]) {
      const next = after[table].get(id);
      if (old.relation_type === type && next && next.relation_type !== type)
        await writeRow(conn, user, table, next, old);
    }
  }
  for (const table of tableNames) {
    const canBatch = !softTables.has(table) && !selfRefTables.has(table);
    const pendingInserts: ProjectedRow[] = [];
    for (const [id, row] of after[table]) {
      const old = before[table].get(id);
      if (isDeepStrictEqual(old, row)) continue;
      if (canBatch && !old) {
        pendingInserts.push(row);
      } else {
        if (pendingInserts.length) {
          await insertBatch(conn, user, table, pendingInserts);
          pendingInserts.length = 0;
        }
        await writeRow(conn, user, table, row, old);
      }
    }
    if (pendingInserts.length) await insertBatch(conn, user, table, pendingInserts);
  }
  for (const [table, match] of pendingSoft)
    await conn.execute("UPDATE " + table + " SET deleted_at=CURRENT_TIMESTAMP(3) WHERE " + match.clause, match.values);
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
} as const satisfies Record<string, WorkspaceTable>;

export async function writePurge(conn: SqlExecutor, user: string, tables: StoredTables, before: ProjectedTables, after: ProjectedTables) {
  const idOf = (table: WorkspaceTable, row: ProjectedRow) => JSON.stringify(keys[table].split(" ").map(key => row[key]));
  const removed = Object.fromEntries(tableNames.map(table => [
    table, new Set([...before[table].keys()].filter(id => !after[table].has(id))),
  ])) as Record<WorkspaceTable, Set<string>>;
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
