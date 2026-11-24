import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";
import { seed } from "../src/data.js";
import { markItems } from "../src/itemRecovery.js";
import { legacySeed } from "../src/legacyExamples.js";
import { matchingKnowledge } from "../src/studyContext.js";
import { prepareSeed, project } from "./records.mjs";
import { workspace } from "./workspace.mjs";
import { readTables, transaction, writeChanges } from "./database.mjs";

function storedTemplate(template, user, now) {
  const prepared = prepareSeed(template, now);
  const rows = Object.fromEntries(Object.entries(project(prepared, user, now)).map(
    ([name, records]) => [name, [...records.values()]]));
  return workspace(rows, prepared.settings);
}

const byId = (a, b) => a.id.localeCompare(b.id);
const groups = ["courses", "documents", "chats", "knowledge", "exercises", "highlights", "practice"];
function courseRecords(state, id) {
  const inCourse = item => item.course === id;
  const records = { courses:state.courses.filter(c => c.id === id) };
  for (const key of ["documents", "chats", "knowledge", "exercises", "practice"])
    records[key] = state[key].filter(inCourse);
  const docs = new Set(records.documents.map(d => d.id));
  const chats = new Set(records.chats.map(c => c.id));
  const questions = new Set(records.exercises.map(q => q.id));
  records.highlights = state.highlights.filter(h => docs.has(h.doc) || chats.has(h.chat) || h.chats.some(c => chats.has(c)));
  return {
    ...records, drafts:Object.fromEntries(Object.entries(state.drafts).filter(([key]) => chats.has(key))),
    saved:state.questions.filter(q => questions.has(q)), folders:state.folderNames[id] || [],
    summaries:state.summaries[id] || [],
  };
}

// Ignore passive visits only. A new annotation, changed title, draft or exercise protects the whole course.
function comparable(state, id) {
  const records = structuredClone(courseRecords(state, id));
  for (const key of groups) {
    records[key].sort(byId);
    for (const item of records[key]) {
      for (const name of ["createdAt", "updatedAt"]) delete item[name];
      if (key === "documents") {
        for (const field of ["page", "position", "lastReadAt", "lastChunkId", "openedAt"]) delete item[field];
      }
      if (key === "chats") {
        delete item.lastOpenedAt;
        for (const m of item.messages) delete m.createdAt;
      }
      for (const key of ["docs", "chats", "related", "knowledgeIds"]) item[key]?.sort();
    }
  }
  // Opening an old sample chat attached matching topics automatically. These links stay with the course in Trash.
  if (id === "parallel") {
    for (const chat of records.chats) {
      const text = chat.messages.map(m => m.text).join("\n");
      for (const topic of matchingKnowledge(records.knowledge, text))
        topic.chats = topic.chats.filter(chatId => chatId !== chat.id);
    }
  }
  records.folders.sort();
  records.saved.sort();
  return records;
}

export function cleanExamples(state, user, now) {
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
        next[key] = next[key].filter(x => !old[key].some(y => y.id === x.id)).concat(starter[key]);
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

export async function cleanAccountExamples(pool, user, apply) {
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
