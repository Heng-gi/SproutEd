import test from "node:test";
import assert from "node:assert/strict";
import {branchAncestors, branchContext, courseDocumentIds, courseLearningEvidence, courseMemory, tutorMemory, weaknessCandidates} from "../src/learningMemory.js";
import {pageIndex, uniqueExerciseDrafts, parseGeneratedExercises, structureImportedQuestion} from "../src/practiceAutomation.js";
import {retrieveCourse} from "../server/retrieval.ts";
import {searchQuestions} from "../server/question-search.ts";
import {defaultRetrieval} from "../src/modelSettings.js";

test("branch context inherits only the active ancestor path and disregards stale summaries", () => {
  const messages = [{role:"user", text:"A fact in the thread"}];
  const root = {id:"root", course:"A", title:"Root", messages, branchSummary:{count:1, text:"Earlier decision"}};
  const parent = {id:"parent", course:"A", title:"Parent", parent:"root", messages, branchSummary:{count:0, text:"Old summary"}};
  const child = {id:"child", course:"A", parent:"parent", messages:[]};
  const family = [root, parent, child, {id:"sibling", course:"A", parent:"parent", messages}];
  assert.deepEqual(branchContext(branchAncestors(family, child)), {
    parent:{title:"Parent", summary:messages}, earlier:[{title:"Root", summary:"Earlier decision"}],
  });
  assert.deepEqual(branchAncestors(family, {...child, course:"B"}), []);
  root.trash = true;
  assert.deepEqual(branchAncestors(family, child).map(item => item.id), ["parent"]);
});

test("document scope includes explicit course attachments and SQL applies it before retrieving passages", async () => {
  const document = (id, course = "A", extra = {}) => ({id, course, ...extra});
  const turns = [{documents:[{id:"added"}, {id:"other", text:"explicit snapshot"}, {id:"hidden"}]}];
  assert.deepEqual(courseDocumentIds({doc:"main", course:"A"}, turns, [
    document("main"), document("added"), document("unrelated"), document("other", "B"), document("hidden", "A", {archived:true}),
  ]), ["main", "added"]);
  const requests = [];
  const pool = {execute:async (sql, args) => {
    requests.push({sql, args});
    return requests.length === 1 ? [[{course_id:"user:A"}]] :
      [[{chunk_id:"c", chunk_index:0, page_number:3, content:"Relational joins", title:"Slides"}]];
  }};
  const rows = await retrieveCourse(pool, "user", "A", "joins", defaultRetrieval, {}, {}, ["main", "added"]);
  assert.match(requests[1].sql, /d\.document_id IN \(\?,\?\)/);
  assert.deepEqual(requests[1].args, ["user:A", "user", "user", "user:main", "user:added"]);
  assert.equal(rows[0].page, 3);
  requests.length = 0;
  assert.deepEqual(await retrieveCourse(pool, "user", "A", "joins", defaultRetrieval, {}, {}, []), []);
  assert.equal(requests.length, 1);
});

test("graded mistakes become evidence-backed suggestions and only accepted active-course topics become memory", () => {
  const state = {exercises:[{id:"q", course:"A", prompt:"Explain a join", knowledgeIds:["k"]}],
    knowledge:[{id:"k", course:"A", name:"Join"}], practice:[
      {id:"other", course:"B", updatedAt:4, results:[{id:"q", score:0}]},
      {id:"unscored", course:"A", updatedAt:3, results:[{id:"q", score:null}]},
      {id:"failed", course:"A", updatedAt:2, results:[{id:"q", score:0}]},
    ]};
  const [candidate] = weaknessCandidates(state, "A");
  assert.equal(candidate.attempts, 1);
  assert.deepEqual(candidate.evidence, [{session:"failed", question:"q", prompt:"Explain a join"}]);
  assert.deepEqual(courseMemory(state, {id:"A"}), []);
  const course = {id:"A", memoryDecisions:{k:"accepted"}};
  assert.equal(courseMemory(state, course)[0].label, "Join");
  assert.deepEqual(courseMemory(state, {...course, memoryEnabled:false}), []);
  state.practice.push({id:"passed", course:"A", updatedAt:5, results:[{id:"q", score:100}]});
  assert.deepEqual(courseMemory(state, course), []);
});

test("upload indexes keep slide numbers and review dedup preserves SQL variants", () => {
  assert.deepEqual(pageIndex(["第一张", "", "第三张"]), {text:"第一张\n\n第三张\n\n",
    pageStarts:[{page:1, start:0}, {page:3, start:5}]});
  assert.equal(pageIndex(["x".repeat(150002), "Late-page keyword"]).pageStarts[1].start, 150004);
  assert.ok(pageIndex(["x".repeat(150002), "Late-page keyword"]).text.endsWith("Late-page keyword\n\n"));
  assert.deepEqual(uniqueExerciseDrafts([{prompt:" SELECT a + b "}, {prompt:"SELECT a - b"}], [{prompt:"select a+b"}]),
    [{prompt:"SELECT a - b"}]);
  const input = JSON.stringify([{prompt:"Choose the index", answer:"B+ tree", options:["Tree","Array","List","Heap"], correctIndex:0},
    {prompt:"Broken", answer:"No", options:["A","A","B","C"], correctIndex:0}]);
  assert.equal(parseGeneratedExercises(input, 2, "Multiple choice").length, 1);
  const imported = {prompt:"Which index handles a range?\nA. Hash\nB. B-tree\nC. Heap\nD. Stack", explanation:"答案：B。支持范围查找。"};
  assert.equal(structureImportedQuestion(imported).answer, 1);
  assert.equal(structureImportedQuestion({...imported, explanation:"B、C"}).answer, undefined);
});

test("learning memory scopes evidence to the course and active document, and honors learner edits", () => {
  const course = {id:"A", name:"Databases", masteryNotes:{k:{status:"established", note:"Review edge cases"}}};
  const state = {courses:[course, {id:"B", name:"Other"}],
    settings:{learningProfile:{preferences:"", learned:{preferences:"old", understanding:"Examples first"}}},
    documents:[{id:"d", course:"A", name:"Document", lastReadAt:5}, {id:"blocked", course:"B", name:"Other doc", lastReadAt:10}],
    chats:[{course:"A", doc:"d", title:"First", messages:[{role:"assistant"}], learningConclusion:"A key point"},
      {course:"A", doc:"unattached", title:"Second", messages:[{role:"assistant"}], learningConclusion:"Unrelated"}],
    knowledge:[{id:"k", course:"A", name:"Joins", docs:["d"]}],
    exercises:[{id:"q", course:"A", prompt:"Why does the join duplicate rows?", knowledgeIds:["k"], difficulty:"Hard"}],
    practice:[{id:"s", course:"A", results:[{id:"q", score:50, feedback:"Discuss cardinality."}]}]};
  const {mastery, documents} = courseLearningEvidence(state, "A");
  assert.deepEqual(documents.map(doc => doc.id), ["d"]);
  assert.equal(mastery[0].status, "established");
  assert.equal(mastery[0].evidence[0].feedback, "Discuss cardinality.");
  const scoped = tutorMemory(state, course, "Joins", {documents:["d"]});
  assert.deepEqual(scoped.profile, {understanding:"Examples first"});
  assert.deepEqual(scoped.conclusions.map(item => item.title), ["First"]);
  assert.equal(scoped.knowledge[0].learnerAssessment, true);
});

test("online sources use the submitted search terms and reject untrusted hosts and duplicate links", async () => {
  const found = await searchQuestions("数据库 索引", "zh", new AbortController().signal, "fixture", async (url, options) => {
    assert.equal(url.origin, "https://api.search.brave.com");
    assert.equal(url.searchParams.get("q"), "数据库 索引");
    assert.equal(options.headers["X-Subscription-Token"], "fixture");
    assert.equal(options.redirect, "error");
    return Response.json({web:{results:[
      {url:"https://ocw.mit.edu/exams#q1", title:"Exam"},
      {url:"https://ocw.mit.edu/exams#q2"},
      {url:"https://ocw.mit.edu.invalid/exams"},
      {url:"https://ocw.mit.edu@unrelated.invalid/exams"},
      {url:"https://www.neea.edu.cn/materials"},
    ]}});
  });
  assert.deepEqual(found.map(item => [item.url, item.publisher]), [
    ["https://ocw.mit.edu/exams", "MIT OpenCourseWare"],
    ["https://www.neea.edu.cn/materials", "教育部教育考试院"],
  ]);
});
