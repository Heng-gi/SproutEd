import type { DatabasePool } from "./database-types.ts";
import { requireValue, validKey } from "./values.ts";
export async function searchHistory(pool: DatabasePool, user: string, params: URLSearchParams) {
  const term = (params.get("q") || "").trim();
  requireValue(term.length <= 1000, "关键词过长");
  const clauses = ["c.created_by=?", "c.deleted_at IS NULL", "co.deleted_at IS NULL"],
    args = [user];
  if (params.get("archived") !== "1") clauses.push("c.archived_at IS NULL", "co.archived_at IS NULL");
  for (const [param, sql] of [
    ["course", "c.course_id=?"],
    [
      "knowledge",
      "EXISTS (SELECT 1 FROM conversation_knowledge k WHERE k.conversation_id=c.conversation_id AND k.knowledge_id=?)",
    ],
  ]) {
    if (params.get(param)) {
      requireValue(validKey(params.get(param)), "筛选编号无效");
      clauses.push(sql);
      args.push(user + ":" + params.get(param));
    }
  }
  for (const [param, op] of [
    ["from", ">="],
    ["through", "<="],
  ])
    if (params.has(param)) {
      const date = new Date(Number(params.get(param)));
      requireValue(Number.isFinite(date.valueOf()), "日期无效");
      clauses.push("m.created_at " + op + " ?");
      args.push(date.toISOString().slice(0, 23).replace("T", " "));
    }
  const matches = (column: string) => "strpos(lower(" + column + "),lower(?))>0";
  if (term) {
    const ids = params.getAll("title").slice(0, 250);
    requireValue(ids.every(validKey), "对话编号无效");
    let titleClause = "";
    if (ids.length) titleClause = " OR c.conversation_id IN (" + ids.map(() => "?").join(",") + ")";
    clauses.push("(" + matches("c.title") + " OR " + matches("m.content") + titleClause + ")");
    args.push(term, term, ...ids.map((id) => user + ":" + id));
  }
  const order = term ? "(" + matches("m.content") + ") DESC NULLS LAST, " : "";
  if (term) args.push(term);
  const [rows] = await pool.execute<{conversation_id: string; seq: number; created_at: string}>(
    "SELECT c.conversation_id, m.seq, m.created_at FROM conversations c JOIN courses co ON co.course_id=c.course_id JOIN messages m ON m.conversation_id=c.conversation_id WHERE " +
      clauses.join(" AND ") +
      " ORDER BY " +
      order +
      "m.created_at DESC,m.seq ASC",
    args,
  );
  const result = new Map<string, {id: string; index: number; time: number}>();
  for (const row of rows)
    if (!result.has(row.conversation_id))
      result.set(row.conversation_id, {
        id: row.conversation_id.slice(user.length + 1),
        index: row.seq,
        time: Date.parse(row.created_at.replace(" ", "T") + "Z"),
      });
  return [...result.values()];
}
