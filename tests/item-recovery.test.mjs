import test from "node:test";
import assert from "node:assert/strict";
import {knowledgeIsAvailable, markItems, purgeItems, restoreItems} from "../src/itemRecovery.js";
import {project} from "../server/records.ts";
import {workspace as hydrateWorkspace} from "../server/workspace.ts";

test("knowledge follows its remaining document and conversation sources", () => {
  const point = {id:"k", course:"c", docs:["d"], chats:["chat"]};
  const standalone = {id:"personal", course:"c", docs:[], chats:[]};
  const state = {
    courses:[{id:"c"}], documents:[{id:"d",course:"c"}],
    chats:[{id:"chat",course:"c",doc:"d",messages:[]}], highlights:[], knowledge:[point, standalone],
  };
  markItems(state,"documents",["d"],"trash","doc",false);
  assert.equal(knowledgeIsAvailable(state, point),true);
  markItems(state,"chats",["chat"],"trash","chat");
  assert.equal(knowledgeIsAvailable(state, point),false);
  assert.equal(knowledgeIsAvailable(state, standalone),true);
  restoreItems(state,"documents","d");
  assert.equal(knowledgeIsAvailable(state, point),true);
  markItems(state,"documents",["d"],"trash","doc",false);
  purgeItems(state,[{kind:"documents",id:"d"},{kind:"chats",id:"chat"}]);
  assert.deepEqual(state.knowledge,[standalone]);
});

function workspace() {
  return {courses:[{id:"c"}],documents:[{id:"d",course:"c"}],chats:[
    {id:"root",doc:"d",course:"c"}, {id:"child",parent:"root",doc:"d",course:"c"},
    {id:"earlier",parent:"root",doc:"d",course:"c",trash:true,trashBatch:"old"}]};
}

test("restoring a nested chat restores its batch but preserves an earlier deletion", () => {
  const db = workspace();
  markItems(db,"documents",["d"],"trash","new");
  restoreItems(db,"chats","child");
  assert.equal(db.documents[0].trash,false);
  assert.deepEqual(db.chats.map(c => c.trash),[false,false,true]);
});

test("a document can be removed without removing its discussions", () => {
  const db = workspace();
  markItems(db,"documents",["d"],"trash","one",false);
  assert.ok(db.documents[0].trash);
  assert.equal(db.chats[0].trash,undefined);
});

test("restoring a course preserves the archived state preceding its deletion", () => {
  const db = workspace();
  markItems(db,"chats",["child"],"archived","first");
  markItems(db,"courses",["c"],"trash","second");
  restoreItems(db,"courses","c");
  assert.ok(db.chats[1].archived);
  assert.equal(db.chats[1].trash,false);
  assert.ok(db.chats[2].trash);
});

test("restoring a course does not resurrect a folder deleted before the course even with identical timestamps", () => {
  const now = Date.parse("2026-12-01T16:00:00.123Z");
  const projected = project({
    courses:[{id:"c1", name:"DB", trash:true, deletedAt:now, trashBatch:"b1"}],
    folderNames:{c1:["Kept"]},
    documents:[], chats:[], highlights:[], knowledge:[], exercises:[], practice:[], questions:[],
    summaries:{}, drafts:{}, recent:[], settings:{}, lastOpened:{},
  }, "u1", now);
  const tables = Object.fromEntries(Object.entries(projected).map(([name, map]) => [name, [...map.values()]]));
  // Simulate a folder deleted earlier in the same millisecond as the course deletion.
  tables.folders.push({folder_id:"f-removed", course_id:"c1", name:"RemovedBeforeCourse", deleted_at:tables.courses[0].deleted_at});
  const loaded = hydrateWorkspace(tables, {});
  assert.deepEqual(loaded.folderNames.c1, ["Kept"]);
});
