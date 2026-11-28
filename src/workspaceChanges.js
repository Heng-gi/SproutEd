import {purgeItems} from "./itemRecovery.js";

const collections = ["courses", "documents", "chats", "knowledge", "highlights", "exercises", "practice"];
const maps = ["folderNames", "drafts", "summaries", "lastOpened", "settings"];
const equal = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const goodKey = (key) =>
  typeof key === "string" &&
  key.length > 0 &&
  key.length <= 128 &&
  !["__proto__", "constructor", "prototype"].includes(key);

export function workspaceChanges(previous, next) {
  const changes = [];
  for (const group of collections) {
    const before = new Map((previous[group] || []).map((x) => [x.id, x]));
    for (const row of next[group] || []) {
      const old = before.get(row.id);
      before.delete(row.id);
      if (!old) {
        changes.push({ group, id: row.id, set: row });
        continue;
      }
      if (equal(old, row)) continue;
      const set = {},
        unset = [];
      for (const key of Object.keys(row)) if (!equal(row[key], old[key])) set[key] = row[key];
      for (const key of Object.keys(old)) if (!(key in row)) unset.push(key);
      if (Object.keys(set).length || unset.length) changes.push({ group, id: row.id, set, unset });
    }
    for (const id of before.keys()) changes.push({ group, id, remove: true });
  }
  for (const group of maps) {
    const old = previous[group] || {},
      value = next[group] || {};
    for (const key of new Set([...Object.keys(old), ...Object.keys(value)])) {
      if (!equal(old[key], value[key]))
        changes.push(key in value ? { group, id: key, value: value[key] } : { group, id: key, remove: true });
    }
  }
  if (!equal(previous.questions, next.questions)) changes.push({ group: "questions", value: next.questions });
  return changes;
}

export function applyWorkspaceChanges(state, changes) {
  if (!Array.isArray(changes) || changes.length > 20000) throw new Error("工作区变更格式无效");
  for (const change of changes) {
    if (!change || typeof change !== "object") throw new Error("工作区变更无效");
    const { group, id } = change;
    if (group === "purge" && changes.length === 1) {
      purgeItems(state, change.entries);
    } else if (group === "questions") {
      if (!Array.isArray(change.value) || !change.value.every(goodKey)) throw new Error("收藏记录无效");
      state.questions = change.value;
    } else if (maps.includes(group) && goodKey(id)) {
      state[group] ||= {};
      if (change.remove) delete state[group][id];
      else state[group][id] = change.value;
    } else if (collections.includes(group) && goodKey(id)) {
      state[group] ||= [];
      const idx = state[group].findIndex((row) => row.id === id);
      if (change.remove) {
        if (idx >= 0) state[group].splice(idx, 1);
      } else {
        if (!change.set || typeof change.set !== "object" || Array.isArray(change.set))
          throw new Error("记录格式无效");
        const row = { ...(state[group][idx] || {}), ...change.set, id };
        for (const key of change.unset || []) {
          if (!goodKey(key) || key === "id") throw new Error("字段无效");
          delete row[key];
        }
        if (idx < 0) state[group].push(row);
        else state[group][idx] = row;
      }
    } else throw new Error("工作区字段无效");
  }
  return state;
}
