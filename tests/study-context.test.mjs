import assert from "node:assert/strict";
import test from "node:test";
import {createImagePreviewUrl, maxPreviewLength, validImagePreview} from "../src/imagePreview.js";
import {highlightChoicesById, highlightSegments} from "../src/highlights.js";
import {excerpt, findDocumentMatch, linkKnowledge, matchingKnowledge, messageAttachment, parseKnowledge} from "../src/studyContext.js";

test("attachments retain a library reference only within their own course", () => {
  const source = {id:"sql", name:"SQL.txt", course:"databases", text:"Relational algebra"};
  assert.deepEqual(messageAttachment(source, "databases"), {id:"sql", name:"SQL.txt"});
  const copy = messageAttachment(source, "systems");
  assert.notEqual(copy.id, source.id);
  assert.deepEqual(copy, {id:copy.id, name:source.name, text:source.text});
  const local = {id:"local-id", name:"Notes.txt", text:"A local file"};
  assert.deepEqual(messageAttachment(local, "systems"), local);
});

test("a note has its own style and can share a passage with a citation", () => {
  const note = {id:"n", start:0, end:8, note:"Review", manual:false, chats:[]};
  const cited = {...note, chats:["chat"]};
  const chats = [{id:"chat", messages:[]}];
  assert.deepEqual(highlightSegments("Material", 0, [note], highlightChoicesById([note], chats)), [
    {text:"Material", ids:["n"], annotation:"note"},
  ]);
  assert.deepEqual(highlightSegments("Material", 0, [cited], highlightChoicesById([cited], chats)), [
    {text:"Material", ids:["n"], annotation:"combined"},
  ]);
  const highlight = {id:"h", start:4, end:8, manual:true, chats:[]};
  assert.deepEqual(highlightSegments("Material", 0, [note, highlight], highlightChoicesById([note, highlight], chats)), [
    {text:"Mate", ids:["n"], annotation:"note"},
    {text:"rial", ids:["n", "h"], annotation:"combined", count:2},
  ]);
});

test("suggestions normalize duplicate names and local matching respects term boundaries", () => {
  const concepts = parseKnowledge('[{"name":"  WAL ","description":"Write-ahead logging"},{"name":"wal"},{"name":"MPI"}]');
  assert.deepEqual(concepts.map(item => item.name), ["WAL", "MPI"]);
  assert.deepEqual(matchingKnowledge(concepts, "The wall is unrelated to MPI_Alltoallv."), []);
  assert.deepEqual(matchingKnowledge(concepts, "Consider (WAL) and MPI."), concepts);
  assert.throws(() => parseKnowledge('{"name":"WAL"}'));
});

test("a removed link stays suppressed during automatic association and can be manually restored", () => {
  const first = {id:"a", name:"WAL", course:"one", docs:["read"], chats:[]};
  const other = {id:"b", name:"WAL", course:"two", docs:[], chats:[]};
  const chat = {id:"chat", course:"one", ignoredKnowledge:["a", "wal"]};
  const state = {knowledge:[first, other], courses:[], chats:[chat]};
  const owner = {kind:"chats", id:chat.id};
  linkKnowledge(state, owner, [{name:"wal", automatic:true}]);
  assert.deepEqual(first.chats, []);
  linkKnowledge(state, owner, [{name:"WAL"}]);
  linkKnowledge(state, owner, [{name:"wal", automatic:true}]);
  assert.deepEqual(first.chats, ["chat"]);
  assert.deepEqual(first.docs, ["read"]);
  assert.deepEqual(other.chats, []);
  assert.deepEqual(chat.ignoredKnowledge, []);
});

test("document excerpts are bounded and include material from across the document", () => {
  const sample = excerpt("a".repeat(200) + "b".repeat(200) + "c".repeat(200), 100);
  assert.ok(sample.length <= 100);
  for (const text of ["aaa", "bbb", "ccc"]) assert.ok(sample.includes(text));
});

test("full-text document search locates the exact page even when earlier pages contain NFKC-expanding characters", () => {
  const p1 = "第Ⅳ章 数据库概论\n";
  const p2 = "第二页 事务与并发\n";
  const p3 = "第三页 索引结构 B+树 详解";
  const doc = {
    text: p1 + p2 + p3,
    pageStarts: [{page:1, start:0}, {page:2, start:p1.length}, {page:3, start:p1.length + p2.length}],
  };
  const hit = findDocumentMatch(doc, "B+树");
  assert.equal(hit?.page, 3);
  assert.ok(hit?.snippet.includes("B+树"));
});

test("image previews keep shrinking after both initial JPEG encodings exceed the storage limit", async () => {
  let closed = false;
  const widths = [];
  const canvas = {
    getContext:() => ({drawImage(){}}),
    toDataURL() {
      widths.push(this.width);
      return "data:image/jpeg;base64," + "A".repeat(this.width >= 1024 ? maxPreviewLength : 200000);
    },
  };
  globalThis.createImageBitmap = async () => ({width:2400, height:1800, close(){closed = true;}});
  globalThis.document = {createElement:() => canvas};
  try {
    const previewUrl = await createImagePreviewUrl({});
    assert.deepEqual(widths, [1024,1024,768]);
    assert.ok(validImagePreview(previewUrl));
    assert.equal(messageAttachment({id:"img", isImage:true, text:"photo", previewUrl}, "db").previewUrl, previewUrl);
    assert.ok(closed);
    assert.equal(canvas.width, 0);
    canvas.toDataURL = () => "data:,";
    assert.equal(await createImagePreviewUrl({}), null);
  } finally {
    delete globalThis.createImageBitmap;
    delete globalThis.document;
  }
});
