import test from "node:test";
import assert from "node:assert/strict";
import {markItems, restoreItems} from "../src/itemRecovery.js";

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
