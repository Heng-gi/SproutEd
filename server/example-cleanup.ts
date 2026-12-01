import type { DatabasePool } from "./database-types.ts";
import type { KnowledgeItem, StoredTables, WorkspaceItem, WorkspaceState } from "./workspace-types.ts";
import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";
import { seed } from "../src/data.js";
import { markItems } from "../src/itemRecovery.js";
import { legacySeed } from "../src/legacyExamples.js";
import { matchingKnowledge } from "../src/studyContext.js";
import { prepareSeed, project } from "./records.ts";
import { workspace } from "./workspace.ts";
import { readTables, transaction, writeChanges } from "./database.ts";

function storedTemplate(template: unknown, user: string, now: number) {
  const prepared = prepareSeed(template, now);
  const rows = Object.fromEntries(Object.entries(project(prepared, user, now)).map(
    ([name, records]) => [name, [...records.values()]]));
  return workspace(rows as StoredTables, prepared.settings);
}

const byId = (a: WorkspaceItem, b: WorkspaceItem) => a.id.localeCompare(b.id);
const groups = ["courses", "documents", "chats", "knowledge", "exercises", "highlights", "practice"] as const;
function courseRecords(state: WorkspaceState, id: string) {
  const inCourse = (item: {course: string}) => item.course === id;
  const records = {
    courses: state.courses.filter(c => c.id === id),
    documents: state.documents.filter(inCourse),
    chats: state.chats.filter(inCourse),
    knowledge: state.knowledge.filter(inCourse),
    exercises: state.exercises.filter(inCourse),
    practice: state.practice.filter(inCourse),
  };
  const docs = new Set(records.documents.map(d => d.id));
  const chats = new Set(records.chats.map(c => c.id));
  const questions = new Set(records.exercises.map(q => q.id));
  const highlights = state.highlights.filter(h => (h.doc && docs.has(h.doc)) || (h.chat && chats.has(h.chat)) || h.chats.some(c => chats.has(c)));
  return {
    ...records, highlights, drafts:Object.fromEntries(Object.entries(state.drafts).filter(([key]) => chats.has(key))),
    saved:state.questions.filter(q => questions.has(q)), folders:state.folderNames[id] || [],
    summaries:state.summaries[id] || [],
  };
}

// Ignore passive visits only. A new annotation, changed title, draft or exercise protects the whole course.
function comparable(state: WorkspaceState, id: string) {
  const records = structuredClone(courseRecords(state, id));
  for (const key of groups) {
    records[key].sort(byId);
    for (const item of records[key]) {
      const fields = item as unknown as Record<string, unknown>;
      for (const name of ["createdAt", "updatedAt"]) delete fields[name];
      if (key === "documents") {
        for (const field of ["page", "position", "lastReadAt", "lastChunkId", "openedAt"]) delete fields[field];
      }
      if (key === "chats") {
        delete fields.lastOpenedAt;
        for (const m of (item as WorkspaceState["chats"][number]).messages) delete m.createdAt;
      }
      for (const key of ["docs", "chats", "related", "knowledgeIds"]) {
        const values = fields[key];
        if (Array.isArray(values)) values.sort();
      }
    }
  }
  // Opening an old sample chat attached matching topics automatically. These links stay with the course in Trash.
  if (id === "parallel") {
    for (const chat of records.chats) {
      const text = chat.messages.map(m => m.text).join("\n");
      for (const topic of matchingKnowledge(records.knowledge, text) as KnowledgeItem[])
        topic.chats = (topic.chats || []).filter(chatId => chatId !== chat.id);
    }
  }
  records.folders.sort();
  records.saved.sort();
  return records;
}

export function cleanExamples(state: WorkspaceState, user: string, now: number) {
  const original = storedTemplate(legacySeed, user, now);
  const next = structuredClone(state);
  const actions = [];
  for (const id of ["parallel", "os", "database"]) {
    const course = state.courses.find(c => c.id === id);
    if (!course || course.trash || course.archived ||
        !isDeepStrictEqual(comparable(state, id), comparable(original, id))) continue;
    const old = courseRecords(state, id);
    if (id === "database") {
      const starter = courseRecords(storedTemplate(seed, user, now), id);
      // A user can import arbitrary ids. Never overwrite an id used outside the original course.
      if (groups.some(key => starter[key].some(item => next[key].some(x => x.id === item.id && !old[key].some(y => y.id === x.id))))) continue;
      for (const key of groups)
        Object.assign(next, {[key]: [...next[key].filter(x => !old[key].some(y => y.id === x.id)), ...starter[key]]});
      next.folderNames[id] = starter.folders;
      next.summaries[id] = starter.summaries;
      actions.push("replace/database");
    } else {
      markItems(next, "courses", [id], "trash", randomUUID());
      actions.push("trash/" + id);
    }
    next.recent = next.recent.filter(v => v.course !== id);
    if (old.documents.some(d => d.id === next.lastOpened.document?.id)) delete next.lastOpened.document;
    if (old.chats.some(c => c.id === next.lastOpened.conversation?.id)) delete next.lastOpened.conversation;
  }
  return {next, actions};
}

export async function cleanAccountExamples(pool: DatabasePool, user: string, apply: boolean) {
  return transaction(pool, async conn => {
    const [[account]] = await conn.execute("SELECT preferences FROM users WHERE user_id=? FOR UPDATE", [user]);
    const state = workspace(await readTables(conn, user), account.preferences);
    const now = Date.now();
    const {next, actions} = cleanExamples(state, user, now);
    if (apply && actions.length) {
      await writeChanges(conn, user, project(state, user, now), project(next, user, now));
      await conn.execute("UPDATE users SET workspace_version=workspace_version+1,last_mutation_id=NULL WHERE user_id=?", [user]);
    }
    return actions;
  });
}
