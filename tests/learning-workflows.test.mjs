import test from "node:test";
import assert from "node:assert/strict";
import {branchAncestors, branchContext, courseMemoryEnabled, courseDocumentIds, courseInventory, courseLearningEvidence, courseMemory, tutorMemory, weaknessCandidates, workspaceInventory} from "../src/learningMemory.js";
import {pageIndex, uniqueExerciseDrafts, parseGeneratedExercises, structureImportedQuestion} from "../src/practiceAutomation.js";
import {extractRequestedPages, retrieveCourse} from "../server/retrieval.ts";
import {extractInlineCitations} from "../src/citations.js";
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
  const courses = [{id:"A", memoryEnabled:false}, {id:"B"}];
  assert.equal(courseMemoryEnabled(courses, "B"), true);
  assert.equal(courseMemoryEnabled(courses, "A"), false);
  parent.branchSummary = {count:1, text:"Saved summary"};
  assert.deepEqual(branchContext(branchAncestors(family, child), false), {parent:{title:"Parent", summary:messages}});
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

test("explicit page queries pin exact page chunks, report missing pages, and inherit ancestor documents", async () => {
  assert.deepEqual(extractRequestedPages("第11页讲啥了"), [11]);
  assert.deepEqual(extractRequestedPages("请解读第 50 页和第51页"), [50, 51]);
  assert.deepEqual(extractRequestedPages("Explain slides 11-13 and p.20"), [11, 12, 13, 20]);

  const pool = {execute: async (sql) => {
    if (sql.includes("FROM courses")) return [[{course_id: "u:c1"}]];
    return [[
      {chunk_id: "c3", chunk_index: 0, page_number: 3, content: "第3页目录概览", title: "第1章 绪论.pptx"},
      {chunk_id: "c11", chunk_index: 1, page_number: 11, content: "关系模型与三维模式架构", title: "第1章 绪论.pptx"},
      {chunk_id: "c40", chunk_index: 2, page_number: 40, content: "数据仓库架构", title: "第1章 绪论.pptx"},
    ]];
  }};
  const hits11 = await retrieveCourse(pool, "u", "c1", "第11页讲啥了", defaultRetrieval, {}, {}, ["d1"]);
  assert.equal(hits11[0].page, 11);
  assert.match(hits11[0].text, /关系模型/);

  const hits50 = await retrieveCourse(pool, "u", "c1", "第50页讲啥了", defaultRetrieval, {}, {}, ["d1"]);
  assert.ok(hits50.some(p => p.document === "Retrieval Notice" && /\[50\]/.test(p.text)));

  // Child / grandchild inherits ancestor root doc
  const docs = [{id: "doc-root", course: "c1"}, {id: "doc-other", course: "c1"}];
  const ancestors = [{id: "p1", course: "c1", doc: null}, {id: "root", course: "c1", doc: "doc-root"}];
  assert.deepEqual(courseDocumentIds({id: "grand", course: "c1", doc: null}, [], docs, ancestors), ["doc-root"]);

  // Course and workspace inventory accurately count PPTX/PDF/PNG for overview questions
  const invState = {
    courses: [{id: "c1", name: "数据库"}],
    documents: [
      {id: "1", course: "c1", name: "第1章.pptx", type: "PPTX"},
      {id: "2", course: "c1", name: "第2章.pptx", type: "PPTX"},
      {id: "3", course: "c1", name: "实验.pdf", type: "PDF"},
    ],
    knowledge: [],
    exercises: [],
  };
  assert.equal(courseInventory(invState, "c1").byType.PPTX, 2);
  assert.equal(workspaceInventory(invState).totalDocuments, 3);
});

test("inline citation parser turns model and Chinese citations into compact clickable badges", () => {
  const docs = [{id: "doc-1", name: "第1章 绪论.pptx"}];
  const sample = "核心是数据仓库架构（来源：《第1章 绪论.pptx》第40页），并参考了[cite:第1章 绪论.pptx|p.11]。";
  const parsed = extractInlineCitations(sample, docs, "doc-1");
  assert.equal(parsed.citations.length, 2);
  assert.deepEqual(parsed.citations.map(c => [c.docId, c.page]), [["doc-1", 40], ["doc-1", 11]]);
  assert.match(parsed.text, /\[1\]\(#ail-cite-0\)/);
  assert.match(parsed.text, /\[2\]\(#ail-cite-1\)/);
});

test("multimodal vision + OCR dual-track sends images to vision models, skips for DeepSeek, and auto-falls back on 400", async () => {
  const {invokeModel, modelRequest, supportsVisionInput} = await import("../src/modelApi.js");
  const sampleImg = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
  const msgs = [{role: "user", content: "Explain this slide\n<document>\nscreenshot.jpg\nOCR text\n</document>", images: [sampleImg]}];

  assert.equal(supportsVisionInput("openai", "gpt-4o"), true);
  assert.equal(supportsVisionInput("anthropic", "claude-3-7-sonnet"), true);
  assert.equal(supportsVisionInput("gemini", "gemini-2.5-flash"), true);
  assert.equal(supportsVisionInput("openai", "deepseek-chat"), false);
  assert.equal(supportsVisionInput("openai", "deepseek-reasoner"), false);

  // OpenAI vision gets BOTH text + image_url
  const oaiReq = modelRequest({protocol: "openai", baseUrl: "https://api.openai.com/v1", auth: "bearer"}, {purpose: "chat", modelName: "gpt-4o"}, "k", msgs);
  assert.ok(Array.isArray(oaiReq.body.messages[0].content));
  assert.equal(oaiReq.body.messages[0].content[0].type, "text");
  assert.equal(oaiReq.body.messages[0].content[1].type, "image_url");

  // DeepSeek proactively receives pure text+OCR (no image_url)
  const dsReq = modelRequest({protocol: "openai", baseUrl: "https://api.deepseek.com/v1", auth: "bearer"}, {purpose: "chat", modelName: "deepseek-chat"}, "k", msgs);
  assert.equal(typeof dsReq.body.messages[0].content, "string");

  // Anthropic & Gemini receive native image blocks + text
  const claudeReq = modelRequest({protocol: "anthropic", baseUrl: "https://api.anthropic.com/v1", auth: "x-api-key"}, {purpose: "chat", modelName: "claude-3-7-sonnet"}, "k", msgs);
  assert.equal(claudeReq.body.messages[0].content[0].type, "image");
  const gemReq = modelRequest({protocol: "gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta", auth: "x-goog-api-key"}, {purpose: "chat", modelName: "gemini-2.5-flash"}, "k", msgs);
  assert.ok(gemReq.body.contents[0].parts.some(p => p.inlineData?.mimeType === "image/jpeg"));

  // Unrecognized custom model rejecting image_url with HTTP 400 automatically retries with text+OCR and succeeds
  const calls = [];
  const reply = await invokeModel(
    {protocol: "openai", baseUrl: "https://custom.example.test/v1", auth: "bearer"},
    {purpose: "chat", modelName: "my-custom-text-model"},
    "k",
    msgs,
    {
      fetcher: async (_url, opts) => {
        const body = JSON.parse(opts.body);
        calls.push(body.messages[0].content);
        if (Array.isArray(body.messages[0].content)) return new Response("bad", {status: 400});
        return Response.json({choices: [{message: {content: "OCR fallback answer"}}]});
      },
    },
  );
  assert.equal(calls.length, 2);
  assert.ok(Array.isArray(calls[0]));
  assert.equal(typeof calls[1], "string");
  assert.equal(reply, "OCR fallback answer");
});

test("keyless textbook search returns original pages",async()=>{
  const found=await searchQuestions("SQL exercises","en",new AbortController().signal,"",async url=>{
    assert.equal(url.hostname,"en.wikibooks.org");
    assert.equal(url.searchParams.get("srsearch"),"SQL exercises");
    return Response.json({query:{search:[{title:"SQL Exercises"}]}});
  });
  assert.equal(found[0].url,"https://en.wikibooks.org/wiki/SQL_Exercises");
});
