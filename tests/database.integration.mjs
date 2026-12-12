import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import http from "node:http";
import { readFile, stat, rm, mkdir, writeFile, readdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import path from "node:path";
import { connectDatabase, dataDirectory, removeWorkspace, transaction } from "../server/database.ts";
import { createApi } from "../server/api.ts";
import { markAccountFiles, resumeAccountFileCleanup } from "../server/account-files.ts";
import { keys, tableNames } from "../server/records.ts";
import { workspaceChanges } from "../src/workspaceChanges.js";
import { defaultSheet, clipping, generateSheet } from "../src/sheetContent.js";
import { legacySeed } from "../src/legacyExamples.js";
import { cleanAccountExamples } from "../server/example-cleanup.ts";
import { markItems, restoreItems } from "../src/itemRecovery.js";

test("browser API and the PostgreSQL workspace", async (t) => {
  const modelCalls = [];
  const modelBase = "https://models.example.test/v1";
  const pool = await connectDatabase(),
    handler = await createApi(pool, {aiOptions:{
      fetcher:async (url, options) => {
        assert.equal(options.redirect, "error");
        if (options.headers.Authorization !== "Bearer fixture-model-key") return new Response(null, {status:401});
        const route = new URL(url).pathname;
        const body = options.body ? JSON.parse(options.body) : null;
        modelCalls.push({route, body});
        if (route.endsWith("/models")) return Response.json({data:[{id:"test-chat"}]});
        if (route.endsWith("/embeddings")) {
          const inputs = Array.isArray(body.input) ? body.input : [body.input];
          return Response.json({data:inputs.map((text, index) => ({
            index, embedding:text.includes("索引") || text.includes("B+ Tree") ? [1, 0] : [0, 1],
          }))});
        }
        if (route.endsWith("/rerank")) return Response.json({results:body.documents.map((_, index) => ({index, relevance_score: index + 1}))});
        if (body.messages?.[0]?.content?.startsWith("Build a dense, real exam cheat sheet"))
          return Response.json({choices:[{message:{content:JSON.stringify({items:[{title:"SQL",text:"One row",source:1}]})}}]});
        return Response.json({choices:[{message:{content:"Test response"}}]});
      },
    }}),
    server = http.createServer(handler);
  await new Promise((ok, fail) => server.once("error", fail).listen(0, "127.0.0.1", ok));
  const base = "http://127.0.0.1:" + server.address().port + "/api/";
  const people = [];
  const uniqueUsername = () => "同学_" + randomUUID().slice(0, 13);
  async function req(route, method = "GET", body, who) {
    const response = await fetch(base + route, {
      method,
      headers: {
        ...(who && { Cookie: who.cookie }),
        ...(who?.expectedUser && {"X-AILearner-User":who.expectedUser}),
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const result = await response.json();
    return { status: response.status, result, cookie: response.headers.get("Set-Cookie")?.split(";")[0] };
  }
  async function register(previousWorkspace, username = uniqueUsername()) {
    const login = { username, password: randomUUID() };
    const r = await req("register", "POST", { ...login, previousWorkspace });
    assert.equal(r.status, 200, JSON.stringify(r.result));
    const person = { ...login, id: r.result.id, cookie: r.cookie };
    people.push(person);
    return person;
  }
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    try {
      for (const u of people) {
        await transaction(pool, async conn => {
          await removeWorkspace(conn, u.id);
          await conn.execute("DELETE FROM users WHERE user_id=?", [u.id]);
        });
        await rm(path.join(dataDirectory, "files", u.id), {recursive:true, force:true});
      }
    } finally {
      await pool.end();
    }
  });
  const first = await register(legacySeed),
    second = await register(legacySeed);
  async function snapshot(u = first) {
    const r = await req("workspace", "GET", undefined, u);
    assert.equal(r.status, 200, JSON.stringify(r.result));
    return r.result;
  }
  async function change(fn) {
    const before = await snapshot(),
      after = structuredClone(before.state);
    fn(after);
    const packet = {
      version: before.version,
      mutation: randomUUID(),
      changes: workspaceChanges(before.state, after),
    };
    const res = await req("workspace", "PATCH", packet, first);
    return { res, packet, before };
  }
  const pass = (res) => assert.equal(res.status, 200, JSON.stringify(res.result));
  await t.test("save extracted NUL characters without moving offsets and read repaired worksheet text",async()=>{
    const {res}=await change(s=>s.documents.push({...s.documents[0],id:"repaired-text",name:"Practice.txt",type:"TXT",demo:false,
      text:"ABC\u0000DEF",pageStarts:[],generatedText:true}));
    assert.equal(res.status,200,JSON.stringify(res.result));
    const restored=(await snapshot()).state.documents.find(d=>d.id==="repaired-text");
    assert.equal(restored.text,"ABC DEF");
    const file=await fetch(base+"files/repaired-text",{headers:{Cookie:first.cookie}});
    assert.equal(await file.text(),"ABC DEF");
  });
  await t.test("new accounts start with one SQL example, empty visits and separate changes", async () => {
    const a = await register();
    const b = await register();
    const before = await snapshot(a);
    const state = before.state;
    assert.deepEqual(state.courses.map(c => c.id), ["database"]);
    assert.equal(state.documents.length, 1);
    assert.match(state.documents[0].text, /SELECT name FROM Student/);
    assert.equal(state.chats.length, 1);
    assert.match(state.chats[0].title, /^Example/);
    assert.equal(state.chats[0].doc, state.documents[0].id);
    assert.equal(state.knowledge.length, 1);
    assert.deepEqual(state.knowledge[0].chats, [state.chats[0].id]);
    assert.deepEqual(state.practice, []);
    assert.deepEqual(state.recent, []);
    assert.deepEqual(state.lastOpened, {});
    assert.deepEqual(state.drafts, {});
    const next = structuredClone(state);
    const own = {id:randomUUID(), course:"database", doc:"sql", title:randomUUID(),
      messages:[{role:"user", text:"My own question"}]};
    next.chats.push(own);
    pass(await req("workspace", "PATCH", {version:before.version, mutation:randomUUID(),
      changes:workspaceChanges(state, next)}, a));
    assert.deepEqual((await snapshot(b)).state.chats.map(c => c.id), [state.chats[0].id]);
    assert.equal((await req("history?q="+own.title, "GET", undefined, a)).result.results[0].id, own.id);
    assert.deepEqual((await req("history?q="+own.title, "GET", undefined, b)).result.results, []);
  });
  await t.test("cheat sheets round-trip by course, reject unrelated sources and survive source removal", async () => {
    const owner = await register(), outsider = await register();
    let current = await snapshot(owner);
    const patch = changes=>req("workspace", "PATCH", {version:current.version,mutation:randomUUID(),changes}, owner);
    const next = structuredClone(current.state);
    const sheet = {...defaultSheet, columns:2, sources:["sql"], rows:[
      clipping("Keep my handout excerpt",{docId:"sql",page:1}),
      clipping("Keep the answer",{chatId:"database-example-chat",messageIndex:1}),
    ]};
    next.courses[0].cheatSheet = sheet;
    next.courses.push({id:"other",name:"Other course"});
    pass(await patch(workspaceChanges(current.state,next)));
    current = await snapshot(owner);
    assert.deepEqual(current.state.courses.find(c=>c.id==="database").cheatSheet,sheet);
    assert.equal((await snapshot(outsider)).state.courses[0].cheatSheet,undefined);
    const invalid = [{group:"courses",id:"other",set:{cheatSheet:sheet}}];
    assert.equal((await patch(invalid)).status,422);
    const trashed = structuredClone(current.state);
    markItems(trashed,"documents",["sql"],"trash","sheet-trash",false);
    pass(await patch(workspaceChanges(current.state,trashed)));
    current = await snapshot(owner);
    pass(await patch([{group:"purge",entries:[{kind:"documents",id:"sql"}]}]));
    const saved=(await snapshot(owner)).state.courses.find(c=>c.id==="database").cheatSheet;
    assert.deepEqual(saved.sources,[]);
    assert.equal(saved.rows[0].docId,undefined);
    assert.equal(saved.rows[0].text,"Keep my handout excerpt");
    assert.equal(saved.rows[1].chatId,"database-example-chat");
  });
  await t.test("matching conversations stay private and image previews survive a workspace reload", async () => {
    const previewUrl = "data:image/jpeg;base64," + "A".repeat(270000);
    for (const label of ["Alice", "Bob"]) {
      const account = await register();
      const before = await snapshot(account);
      const next = structuredClone(before.state);
      next.chats.push({id:"matching", course:"database", title:"Shared title", messages:[
        {role:"user", text:label, documents:[{id:"image", name:"sample.jpg", isImage:true, text:"OCR", previewUrl}]},
        {role:"assistant", text:"OK"},
      ]});
      pass(await req("workspace", "PATCH", {version:before.version, mutation:randomUUID(),
        changes:workspaceChanges(before.state, next)}, account));
      const [[node]] = await pool.query("SELECT l0_content FROM conversation_memory_nodes WHERE conversation_id=?", [account.id + ":matching"]);
      assert.ok(node.l0_content.includes("Q: " + label));
      const chat = (await snapshot(account)).state.chats.find(item => item.id === "matching");
      assert.equal(chat.messages[0].documents[0].previewUrl, previewUrl);
    }
  });
  await t.test("old examples retire once and protect real annotations and the quoted document", async () => {
    const old = structuredClone(legacySeed);
    old.highlights.push({id:"student-note", doc:"sql", page:1, text:"SQL", note:"Keep my note", chats:[]});
    old.recent = [{course:"parallel", doc:"mpi", chat:"chat-mpi", time:1700000000000}];
    const annotated = await register(old);
    const orig = (await snapshot(annotated)).state;
    const moves = ["trash/parallel", "trash/os"];
    assert.deepEqual(await cleanAccountExamples(pool, annotated.id, false), moves);
    assert.deepEqual(await cleanAccountExamples(pool, annotated.id, true), moves);
    const after = (await snapshot(annotated)).state;
    assert.deepEqual(after.documents.find(d => d.id === "sql"), orig.documents.find(d => d.id === "sql"));
    assert.deepEqual(after.highlights.find(h => h.id === "student-note"), orig.highlights.find(h => h.id === "student-note"));
    assert.deepEqual(after.recent, []);
    assert.deepEqual(await cleanAccountExamples(pool, annotated.id, true), []);
    const untouched = await register(legacySeed);
    assert.deepEqual(await cleanAccountExamples(pool, untouched.id, true), [...moves, "replace/database"]);
    const fresh = (await snapshot(untouched)).state;
    assert.equal(fresh.chats.filter(c => !c.trash).length, 1);
    assert.equal(fresh.documents.find(d => d.id === "sql").type, "TXT");
    assert.deepEqual(await cleanAccountExamples(pool, untouched.id, true), []);
  });
  await t.test("schema, account isolation and restorable login", async () => {
    pass(await req("health"));
    assert.deepEqual((await req("health")).result, {status:"ok", database:"postgresql"});
    const [tables] = await pool.query("SELECT tablename FROM pg_tables WHERE schemaname = current_schema()");
    for (const name of ["users", "rag_chunk_embeddings", "rag_vector_cache", "conversation_memory_nodes", "workspace_ai_settings", ...tableNames])
      assert.ok(
        tables.some((t) => Object.values(t)[0] === name),
        name,
      );
    assert.equal(tableNames.length + 5, 42);
    {
      const restarted = await connectDatabase();
      try {
        const [migrations] = await restarted.query("SELECT version FROM ailearner_migrations");
        assert.equal(migrations.filter(row => row.version === "001_schema.sql").length, 1);
        const [vecCols] = await restarted.query(
          "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'rag_chunk_embeddings'",
        );
        const vecColNames = vecCols.map(c => c.column_name);
        assert.ok(vecColNames.includes("embedding_fp16") && vecColNames.includes("embedding_bq"));
        assert.ok(!vecColNames.includes("embedding"), "legacy FP32 column should be removed in greenfield schema");
        assert.ok(!vecColNames.includes("dimensions"), "redundant dimensions column should be normalized out (BCNF)");
        const [removedLeft] = await restarted.query(`
          SELECT table_name, column_name FROM information_schema.columns
          WHERE table_schema = current_schema()
            AND (table_name, column_name) IN (
              ('conversation_documents','primary_flag'),
              ('conversation_highlights','origin_flag'),
              ('knowledge_points','active_name'),
              ('rag_chunk_embeddings','dimensions'),
              ('rag_vector_cache','dimensions'),
              ('question_attempts','is_correct')
            )
        `);
        assert.equal(removedLeft.length, 0, "all BCNF-normalized redundant columns should be absent");
        const [partialIdx] = await restarted.query(`
          SELECT indexname FROM pg_indexes
          WHERE schemaname = current_schema()
            AND indexname IN ('conversation_documents_one_primary','conversation_highlights_one_origin','knowledge_points_active_name')
        `);
        assert.equal(partialIdx.length, 3, "BCNF partial unique indexes should exist");
        const [attemptView] = await restarted.query(
          "SELECT table_name FROM information_schema.views WHERE table_schema = current_schema() AND table_name = 'question_attempts_v'",
        );
        assert.equal(attemptView.length, 1, "question_attempts_v view should exist");
        const [[extension]] = await restarted.query("SELECT extname FROM pg_extension WHERE extname = 'vector'");
        assert.equal(extension.extname, "vector");
      } finally { await restarted.end(); }
    }
    assert.equal((await req("workspace")).status, 401);
    const good = await req("login", "POST", { username: first.username, password: first.password });
    pass(good);
    assert.notEqual(first.id, second.id);
    const s = (await snapshot()).state;
    assert.ok(s.chats.some((c) => c.id === "child-mpi" && c.parent === "chat-mpi"));
    assert.equal(s.exercises.length, 3);
  });
  await t.test("authenticated model calls, course isolation, keyword and hybrid retrieval cache", async () => {
    const owner = await register(), outsider = await register();
    const before = await snapshot(owner);
    const state = structuredClone(before.state);
    const ownCourse = state.courses[0].id;
    state.courses.push({id:"other-course", name:"Other course", description:""});
    state.documents.push(
      {id:"rag-index", course:ownCourse, type:"TXT", name:"数据库索引", text:"索引使用 B+ Tree 组织记录。"},
      {id:"rag-second", course:ownCourse, type:"TXT", name:"索引练习", text:"数据库索引可降低查询成本。"},
      {id:"rag-archived", course:ownCourse, type:"TXT", name:"已归档索引", text:"旧索引 OLD_SECRET", archived:true},
      {id:"rag-outside", course:"other-course", type:"TXT", name:"其他课程索引", text:"课程索引 OUTSIDE_SECRET"},
    );
    pass(await req("workspace", "PATCH", {version:before.version, mutation:randomUUID(),
      changes:workspaceChanges(before.state, state)}, owner));

    const connection = {id:"provider", provider:"custom", name:"Test provider", baseUrl:modelBase, protocol:"openai", auth:"bearer"};
    const model = purpose => ({connection, key:"fixture-model-key", model:{purpose, modelName:"test-" + purpose}});
    const chat = model("chat");
    assert.equal((await req("ai/test", "POST", chat)).status, 401);
    pass(await req("ai/test", "POST", {...chat, connection:{...connection, baseUrl:"https://custom-models.example.test/compatible-mode/v1"}}, owner));
    const rejected = await req("ai/test", "POST", {...chat, key:"incorrect-test-key"}, owner);
    assert.equal(rejected.status, 422);
    assert.equal(rejected.result.values.status, 401);
    assert.deepEqual((await req("ai/test", "POST", model("embedding"), owner)).result, {result:{dimensions:2}});
    assert.deepEqual((await req("ai/models", "POST", chat, owner)).result.result.map(item => item.modelName), ["test-chat"]);

    const models = ["chat", "embedding", "rerank"].map(purpose => ({
      ...model(purpose).model, id:purpose, label:purpose, connectionId:connection.id,
    }));
    const config = {connections:[connection], models, chatModelId:"chat",
      retrieval:{embeddingModelId:"embedding", rerankModelId:"rerank", mode:"hybrid"}};
    const packet = {config, revision:0, credential:{connectionId:connection.id, key:chat.key}};
    assert.equal((await req("ai/settings", "PUT", packet)).status, 401);
    const saved = await req("ai/settings", "PUT", packet, owner);
    pass(saved);
    assert.deepEqual(saved.result.keyIds, [connection.id]);
    assert.equal((await req("ai/settings", "PUT", packet, owner)).status, 409);
    const [[stored]] = await pool.execute("SELECT credentials FROM workspace_ai_settings WHERE user_id=?", [owner.id]);
    assert.match(stored.credentials.provider, /^[\w-]+\.[\w-]+\.[\w-]+$/);
    assert.doesNotMatch(JSON.stringify(stored), /fixture-model-key/);
    const freshLogin = await req("login", "POST", {username:owner.username, password:owner.password});
    pass(freshLogin);
    const restored = await snapshot({cookie:freshLogin.cookie});
    assert.deepEqual(restored.ai, saved.result);
    assert.deepEqual((await snapshot(outsider)).ai.keyIds, []);
    const savedTarget = purpose => ({connection, model:model(purpose).model});
    pass(await req("ai/test", "POST", savedTarget("chat"), {cookie:freshLogin.cookie}));
    assert.equal((await req("ai/test", "POST", savedTarget("chat"), outsider)).status, 422);
    assert.equal((await req("ai/test", "POST", {...savedTarget("chat"), connection:{
      ...connection, baseUrl:"https://another.example.test/v1"}}, owner)).status, 422);

    const query = "数据库索引如何工作？";
    const runChat = (mode, who = owner, courseId = ownCourse, policy = {}, documents) => req("ai/chat", "POST", {
      ...(who === owner ? savedTarget("chat") : chat), messages:[{role:"user", content:query}],
      retrieval:{...(courseId===null ? {scope:"workspace"} : {courseId}), query, documents, policy:{mode, minScore:0.1, ...policy},
        embedding:who === owner ? savedTarget("embedding") : model("embedding"),
        rerank:who === owner ? savedTarget("rerank") : model("rerank")},
    }, who);
    assert.equal((await runChat("keyword", outsider, "other-course")).status, 404);
    modelCalls.length = 0;
    pass(await runChat("keyword"));
    assert.ok(!modelCalls.some(call => call.route.endsWith("/embeddings")));
    assert.ok(modelCalls.some(call => call.route.endsWith("/rerank")));
    const prompt = modelCalls.at(-1).body.messages.at(-1).content;
    assert.match(prompt, /索引使用 B\+ Tree/);
    assert.doesNotMatch(prompt, /OLD_SECRET|OUTSIDE_SECRET/);
    pass(await runChat("keyword",owner,null,{minScore:0,topN:8,topK:8}));
    const wholeLibrary=modelCalls.at(-1).body.messages.at(-1).content;
    assert.match(wholeLibrary,/OUTSIDE_SECRET/);
    assert.doesNotMatch(wholeLibrary,/OLD_SECRET/);
    pass(await runChat("keyword",outsider,null,{minScore:0,topN:8,topK:8}));
    assert.doesNotMatch(modelCalls.at(-1).body.messages.at(-1).content,/OUTSIDE_SECRET/);
    pass(await runChat("keyword", owner, ownCourse, {}, ["absent"]));
    assert.equal(modelCalls.at(-1).body.messages.at(-1).content, query);
    pass(await runChat("keyword", owner, ownCourse, {}, ["rag-index"]));
    assert.match(modelCalls.at(-1).body.messages.at(-1).content, /索引使用 B\+ Tree/);

    modelCalls.length = 0;
    pass(await runChat("hybrid"));
    assert.equal(modelCalls.filter(call => Array.isArray(call.body?.input)).length, 1);
    const [[{total}]] = await pool.execute("SELECT COUNT(*) total FROM rag_chunk_embeddings WHERE chunk_id LIKE ?", [owner.id + ":%"]);
    assert.equal(total, 3);
    modelCalls.length = 0;
    pass(await runChat("hybrid", owner, ownCourse, {vectorWeight:1, minScore:0.9}));
    assert.equal(modelCalls.filter(call => Array.isArray(call.body?.input)).length, 0);
    assert.match(modelCalls.at(-1).body.messages.at(-1).content, /索引使用 B\+ Tree/);

    const edited = await snapshot(owner);
    const next = structuredClone(edited.state);
    next.documents.find(doc => doc.id === "rag-index").text = "更新后的数据库索引定义。";
    pass(await req("workspace", "PATCH", {version:edited.version, mutation:randomUUID(),
      changes:workspaceChanges(edited.state, next)}, owner));
    modelCalls.length = 0;
    pass(await runChat("hybrid"));
    assert.deepEqual(modelCalls.find(call => Array.isArray(call.body?.input))?.body.input, ["更新后的数据库索引定义。"]);
    await pool.execute("DELETE FROM document_chunks WHERE document_id=?", [owner.id + ":rag-index"]);
    const [[after]] = await pool.execute("SELECT COUNT(*) total FROM rag_chunk_embeddings WHERE chunk_id LIKE ?", [owner.id + ":%"]);
    assert.equal(after.total, total - 1);
    assert.doesNotMatch(JSON.stringify(await snapshot(owner)), /fixture-model-key|model_fingerprint/);
    const changed = await req("ai/settings", "PUT", {revision:saved.result.revision, config:{...config,
      connections:[{...connection, baseUrl:"https://alternative.example.test/v1"}]}}, owner);
    pass(changed);
    assert.deepEqual(changed.result.keyIds, []);
    assert.equal((await req("ai/test", "POST", savedTarget("chat"), owner)).status, 422);
    const savedAgain = await req("ai/settings", "PUT", {...packet, revision:changed.result.revision}, owner);
    pass(savedAgain);
    // Verify live TreeMem prefix injection for both draft follow-ups (parentId) and storage metrics without FP32 column
    const tmRes = await req("ai/chat", "POST", {
      ...savedTarget("chat"),
      messages: [{role: "user", content: "Follow-up on SQL SELECT"}],
      treeMemory: {parentId: "database-example-chat", query: "SELECT name FROM Student"},
    }, owner);
    pass(tmRes);
    const tmSystem = modelCalls.at(-1).body.messages.find(m => m.role === "system" && m.content.includes("[TreeMem-Prefix:"));
    assert.ok(tmSystem, "expected TreeMem-Prefix system message for draft child branch");
    const generated = await generateSheet({sources:[{docId:"sql",page:1,text:"One row"}],topics:[],language:"en",
      signal:new AbortController().signal, ask:async messages=>{
        const reply = await req("ai/chat","POST",{...savedTarget("chat"),messages},owner);
        pass(reply);
        return reply.result.result;
      }});
    assert.equal(generated[0].docId,"sql");
    assert.equal(generated[0].text,"One row");
    const metricsRes = await req("storage/metrics", "GET", undefined, owner);
    pass(metricsRes);
    assert.ok(metricsRes.result.treeMemory.activeNodes >= 1);
    assert.equal(metricsRes.result.canScrub, false);
    assert.equal(metricsRes.result.objectStorage.lastScrub, null);
    assert.equal((await req("storage/scrub", "POST", {user:owner.id}, owner)).status, 403);
    const setMemory = async enabled => {
      const before = await snapshot(owner);
      const next = structuredClone(before.state);
      next.courses.find(c => c.id === "database").memoryEnabled = enabled;
      pass(await req("workspace", "PATCH", {version:before.version, mutation:randomUUID(),
        changes:workspaceChanges(before.state, next)}, owner));
    };
    await setMemory(false);
    assert.equal((await req("treemem/database-example-chat", "GET", undefined, owner)).status, 404);
    pass(await req("ai/chat", "POST", {...savedTarget("chat"), messages:[{role:"user", content:"Follow-up"}],
      treeMemory:{parentId:"database-example-chat", query:"SELECT"}}, owner));
    assert.doesNotMatch(JSON.stringify(modelCalls.at(-1).body.messages), /TreeMem-/);
    await setMemory(true);
    pass(await req("treemem/database-example-chat", "GET", undefined, owner));
    pass(await req("account", "DELETE", {currentPassword:owner.password, confirmed:true}, owner));
    const [[deletedSettings]] = await pool.execute("SELECT COUNT(*) total FROM workspace_ai_settings WHERE user_id=?", [owner.id]);
    assert.equal(deletedSettings.total, 0);
  });
  await t.test("permanent deletion is scoped to Trash and preserves surviving quotes and courses", async () => {
    const owner = await register(), other = await register();
    let current = await snapshot(owner);
    const course = current.state.courses[0].id;
    const kept = structuredClone(current.state);
    kept.courses.push({id:"personal", name:"Personal course"});
    kept.documents.push({id:"own-file", course, type:"TXT", name:"Source", text:"Quote from source"});
    kept.highlights.push({id:"own-mark", doc:"own-file", page:1, text:"Quote from source", chats:["keep-chat"], note:"My note"});
    kept.chats.push({id:"keep-chat", course, doc:"own-file", title:"Keep this conversation", originHighlightId:"own-mark",
      messages:[{id:"keep-message", role:"user", text:"Question", refs:[{id:"own-mark",doc:"own-file",text:"Quote from source"}],
        documents:[{id:"own-file",name:"Source"}]}]});
    kept.knowledge.push({id:"orphan", course, name:"Source concept", docs:["own-file"], chats:[]});
    const patch = async (changes, who = owner, version = current.version) => req("workspace", "PATCH", {version,mutation:randomUUID(),changes}, who);
    pass(await patch(workspaceChanges(current.state, kept)));
    const file = path.join(dataDirectory,"files",owner.id,"own-file");
    await mkdir(path.dirname(file),{recursive:true});
    await writeFile(file,"Quote from source");
    current = await snapshot(owner);
    const purge = entries => [{group:"purge",entries}];
    assert.equal((await patch(purge([{kind:"documents",id:"own-file"}]))).status,422);
    const trashed = structuredClone(current.state);
    markItems(trashed,"documents",["own-file"],"trash","trash-source",false);
    pass(await patch(workspaceChanges(current.state, trashed)));
    current = await snapshot(owner);
    pass(await patch(purge([{kind:"documents",id:"own-file"}])));
    await assert.rejects(stat(file),{code:"ENOENT"});
    current = await snapshot(owner);
    const chat = current.state.chats.find(item => item.id === "keep-chat");
    assert.equal(chat.doc,null);
    assert.equal(chat.messages[0].refs[0].text,"Quote from source");
    assert.equal(chat.messages[0].refs[0].doc,null);
    assert.equal(chat.messages[0].documents,undefined);
    assert.ok(!current.state.knowledge.some(item => item.id === "orphan"));
    const courseTrash = structuredClone(current.state);
    markItems(courseTrash,"courses",[course,"personal"],"trash","trash-courses");
    pass(await patch(workspaceChanges(current.state, courseTrash)));
    current = await snapshot(owner);
    pass(await patch(purge([{kind:"courses",id:course},{kind:"courses",id:"personal"}])));
    assert.deepEqual((await snapshot(owner)).state.courses,[]);
    assert.equal((await snapshot(other)).state.courses.length,1);
    const [[result]] = await pool.execute("SELECT COUNT(*) AS total FROM courses WHERE owner_id=?",[owner.id]);
    assert.equal(result.total,0);
  });
  await t.test("username login, current identity and password rotation across sessions", async () => {
    const who = second;
    const login = (username, password) => req("login", "POST", {username, password});
    const change = (currentPassword, newPassword) => req("account/password", "POST", {currentPassword, newPassword}, who);
    const oldPassword = who.password;
    const details = await req("session", "GET", undefined, who);
    assert.deepEqual(details.result, {user:who.id, username:who.username});
    const [[row]] = await pool.execute("SELECT email FROM users WHERE user_id=?", [who.id]);
    assert.equal(row.email, null);
    pass(await login("  " + who.username.toUpperCase() + "  ", oldPassword));
    assert.equal((await req("register","POST",{username:who.username.toUpperCase(),password:randomUUID()})).status,409);
    assert.equal((await req("register","POST",{username:"someone@test.invalid",password:randomUUID()})).status,422);
    assert.equal((await req("workspace","GET",undefined,{...first, expectedUser:who.id})).status,401);
    const before = await snapshot(who);
    const otherDevice = await login(who.username, oldPassword);
    pass(otherDevice);
    assert.equal((await change("incorrect",randomUUID())).status,422);
    assert.equal((await change(oldPassword,"short")).status,422);
    assert.equal((await change(oldPassword,oldPassword)).status,422);
    pass(await req("workspace","GET",undefined,{cookie:otherDevice.cookie}));

    const passwords = [randomUUID(), randomUUID()];
    const results = await Promise.all(passwords.map(next=>change(oldPassword,next)));
    assert.deepEqual(results.map(r=>r.status).sort(),[200,401]);
    const accepted = results.findIndex(r=>r.status===200);
    const stale = {cookie:who.cookie};
    who.cookie = results[accepted].cookie;
    who.password = passwords[accepted];
    assert.deepEqual((await req("session","GET",undefined,stale)).result,{user:null,username:null});
    assert.equal((await req("workspace","GET",undefined,{cookie:otherDevice.cookie})).status,401);
    assert.equal((await login(who.username,oldPassword)).status,401);
    pass(await login(who.username,who.password));
    assert.deepEqual((await req("session","GET",undefined,who)).result,details.result);
    assert.deepEqual((await snapshot(who)).state,before.state);
    assert.equal((await req("session","GET",undefined,first)).result.user,first.id);
  });

  await t.test("original file, text chunks and independent recent document and chat", async () => {
    const upload = await fetch(base + "files/reading", {
      method: "PUT",
      body: "student relations",
      headers: { Cookie: first.cookie },
    });
    assert.equal(upload.status, 200);
    const { res, packet } = await change((s) => {
      s.documents.push({
        id: "reading",
        name: "reading.txt",
        type: "TXT",
        course: "database",
        folder: "Uncategorized",
        pages: 8,
        page: 3,
        text: "student relations",
        position: { page: 3, scrollTop: 180, visited: true },
        lastReadAt: 1700000000000,
      });
      s.lastOpened = {
        document: { id: "reading", at: 1700000000000 },
        conversation: { id: "chat-mpi", at: 1700000001000 },
      };
    });
    pass(res);
    pass(await req("workspace", "PATCH", packet, first));
    const s = (await snapshot()).state;
    assert.equal(s.documents.find((d) => d.id === "reading").position.scrollTop, 180);
    assert.equal(s.lastOpened.conversation.id, "chat-mpi");
    pass(
      (
        await change((s) => {
          s.lastOpened.document = { id: "mpi2", at: 1700000002000 };
        })
      ).res,
    );
    assert.deepEqual((await snapshot()).state.lastOpened.conversation, { id: "chat-mpi", at: 1700000001000 });
    assert.equal(
      await (await fetch(base + "files/reading", { headers: { Cookie: first.cookie } })).text(),
      "student relations",
    );
    assert.equal((await fetch(base + "files/reading", { headers: { Cookie: second.cookie } })).status, 404);
    assert.equal(
      (await snapshot(second)).state.documents.some((d) => d.id === "reading"),
      false,
    );
  });
  const rename = (person, username, overrides = {}) => req("account/username", "POST", {
    previousUsername: person.username, username, currentPassword: person.password, ...overrides,
  }, person);
  await t.test("renaming an account preserves its workspace, active sessions and original email login", async () => {
    const who = first, old = who.username;
    const login = (name) => req("login", "POST", {username: name, password: who.password});
    const other = await login(old);
    pass(other);
    const before = await snapshot(who);
    assert.equal(before.state.documents.find(d => d.id === "reading").position.scrollTop, 180);
    const legacyEmail = who.id + "@example.invalid";
    await pool.execute("UPDATE users SET email=? WHERE user_id=?", [legacyEmail, who.id]);

    const suffix = randomUUID().slice(0, 8);
    const newName = "小林_A" + suffix;
    assert.equal((await req("account/username", "POST", {username: newName, currentPassword: who.password})).status, 401);
    assert.equal((await rename({...who, expectedUser: second.id}, newName)).status, 401);
    assert.equal((await rename(who, newName, {currentPassword: "incorrect"})).status, 422);
    for (const invalid of ["", "同学@示例", "林".repeat(33)])
      assert.equal((await rename(who, invalid)).status, 422);
    assert.equal((await rename(who, second.username.toUpperCase())).status, 409);
    assert.equal((await req("session", "GET", undefined, who)).result.username, old);

    const changed = await rename(who, "  小林_Ａ" + suffix + "  ");
    pass(changed);
    assert.equal(changed.result.username, newName);
    pass(await rename(who, newName)); // Retry after a lost reply with the original form values.
    assert.equal((await rename(who, uniqueUsername())).status, 409); // A stale form cannot undo the rename.
    who.username = newName;
    for (const device of [who, other]) {
      assert.deepEqual((await req("session", "GET", undefined, device)).result, {user: who.id, username: newName});
    }
    assert.equal((await login(old)).status, 401);
    const fresh = await login(newName.toLowerCase());
    pass(fresh);
    assert.equal(fresh.result.id, who.id);
    assert.deepEqual(await snapshot(fresh), before);
    assert.equal((await login(legacyEmail)).result.username, newName);
    const [[row]] = await pool.execute("SELECT display_name FROM users WHERE user_id=?", [who.id]);
    assert.equal(row.display_name, newName);

    await pool.execute("UPDATE users SET display_name=? WHERE user_id=?", ["独立昵称", who.id]);
    pass(await rename(who, newName.toLowerCase()));
    who.username = newName.toLowerCase();
    const [[updated]] = await pool.execute("SELECT username,display_name FROM users WHERE user_id=?", [who.id]);
    assert.deepEqual({...updated}, {username: who.username, display_name: "独立昵称"});
  });
  await t.test("two accounts choosing the same new username have one winner", async () => {
    const name = uniqueUsername();
    const contenders = [first, second];
    const results = await Promise.all(contenders.map(who => rename(who, name)));
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    for (const [i, who] of contenders.entries()) {
      if (results[i].status === 200) who.username = name;
      assert.deepEqual((await req("session", "GET", undefined, who)).result, {user: who.id, username: who.username});
    }
  });
  await t.test("a single origin reused by two chats, a different context, and message citations", async () => {
    const { res } = await change((s) => {
      const parent = {
        id: "parent",
        course: "database",
        doc: "reading",
        parent: null,
        title: "Lecture",
        createdAt: 1700000000000,
        messages: [{ id: "reply", role: "assistant", text: "student relations", createdAt: 1700000000000 }],
      };
      s.chats.push(parent);
      for (const id of ["first-branch", "second-branch"])
        s.chats.push({
          id,
          course: "database",
          doc: "reading",
          parent: "parent",
          title: id,
          originHighlightId: "message-mark",
          createdAt: 1700000001000,
          messages: [
            {
              id: "m-" + id,
              role: "user",
              text: "Explain the example",
              createdAt: 1700000001000,
              refs: [
                {
                  id: "message-mark",
                  chat: "parent",
                  doc: "reading",
                  messageIndex: 0,
                  text: "student",
                  start: 0,
                  end: 7,
                },
              ],
            },
          ],
        });
      s.highlights.push(
        {
          id: "message-mark",
          chat: "parent",
          doc: "reading",
          page: 3,
          messageIndex: 0,
          text: "student",
          start: 0,
          end: 7,
          chats: ["first-branch", "second-branch"],
          note: "review this",
        },
        {
          id: "document-mark",
          doc: "reading",
          page: 3,
          text: "relations",
          start: 8,
          end: 17,
          chats: ["first-branch"],
        },
      );
      s.knowledge.find((k) => k.id === "k6").chats = ["first-branch"];
    });
    pass(res);
    const [links] = await pool.execute(
      "SELECT relation_type FROM conversation_highlights WHERE conversation_id LIKE ? AND highlight_id=?",
      [first.id + ":%", first.id + ":message-mark"],
    );
    assert.deepEqual(
      links.map((x) => x.relation_type),
      ["origin", "origin"],
    );
    const [[h]] = await pool.execute("SELECT document_id,message_id FROM highlights WHERE highlight_id=?", [
      first.id + ":message-mark",
    ]);
    assert.equal(h.document_id, null);
    assert.equal(h.message_id, first.id + ":reply");
    const [[ctx]] = await pool.execute(
      "SELECT relation_type FROM conversation_highlights WHERE conversation_id=? AND highlight_id=?",
      [first.id + ":first-branch", first.id + ":document-mark"],
    );
    assert.equal(ctx.relation_type, "context");
    const s = (await snapshot()).state;
    assert.equal(s.highlights.find((h) => h.id === "message-mark").note, "review this");
    assert.equal(s.chats.find((c) => c.id === "second-branch").parent, "parent");
    const result = await req(
      "history?knowledge=k6&q=example&from=1699999999000&through=1700000002000",
      "GET",
      undefined,
      first,
    );
    pass(result);
    assert.deepEqual(
      result.result.results.map((x) => x.id),
      ["first-branch"],
    );
    assert.deepEqual(
      (await req("history?knowledge=k6&q=example&from=1800000000000", "GET", undefined, first)).result.results,
      [],
    );
    const [[mark]] = await pool.execute("SELECT highlight_id FROM highlights WHERE highlight_id=?", [
      first.id + ":message-mark",
    ]);
    await assert.rejects(
      pool.execute("UPDATE highlights SET document_id=? WHERE highlight_id=?", [
        first.id + ":reading",
        mark.highlight_id,
      ]),
      { code: "23514" },
    );
    await assert.rejects(
      pool.execute(
        "UPDATE conversation_highlights SET relation_type='origin' WHERE conversation_id=? AND highlight_id=?",
        [first.id + ":first-branch", first.id + ":document-mark"],
      ),
      { code: "23505" },
    );
  });
  await t.test("rollback, stale tabs, keeping quotes when a highlight is removed", async () => {
    const bad = await change((s) => {
      s.courses.find((x) => x.id === "database").name = "not committed";
      s.chats.find((x) => x.id === "first-branch").parent = "child-mpi";
    });
    assert.equal(bad.res.status, 422);
    assert.equal((await snapshot()).version, bad.before.version);
    assert.notEqual((await snapshot()).state.courses.find((x) => x.id === "database").name, "not committed");
    const cycle = await change((s) => {
      s.chats.find((x) => x.id === "parent").parent = "first-branch";
    });
    assert.equal(cycle.res.status, 422);
    const ok = await change((s) => {
      s.highlights = s.highlights.filter((h) => h.id !== "message-mark");
    });
    pass(ok.res);
    assert.equal((await req("workspace", "PATCH", { ...ok.packet, mutation: randomUUID() }, first)).status, 409);
    const s = (await snapshot()).state;
    assert.equal(
      s.highlights.some((h) => h.id === "message-mark"),
      false,
    );
    assert.equal(s.chats.find((c) => c.id === "first-branch").messages[0].refs[0].text, "student");
  });
  await t.test("folder deletion, course trash and restore preserve documents, notes and questions", async () => {
    pass(
      (
        await change((s) => {
          s.folderNames.parallel = s.folderNames.parallel.filter((name) => name !== "Lectures");
          for (const d of s.documents)
            if (d.course === "parallel" && d.folder === "Lectures") d.folder = "Uncategorized";
          s.highlights.find((h) => h.id === "h1").note = "Keep this note through restore";
          s.lastOpened.document = { id: "mpi", at: 1700000005000 };
          markItems(s, "courses", ["parallel"], "trash", "test-course-batch");
        })
      ).res,
    );
    const gone = (await snapshot()).state;
    assert.equal(gone.courses.find((c) => c.id === "parallel").trash, true);
    assert.equal(gone.lastOpened.document, undefined);
    const [[removedQuestions]] = await pool.execute(
      "SELECT COUNT(*) AS n FROM questions WHERE course_id=? AND deleted_at IS NOT NULL",
      [first.id + ":parallel"],
    );
    assert.equal(removedQuestions.n, 3);
    pass((await change((s) => restoreItems(s, "courses", "parallel"))).res);
    const back = (await snapshot()).state;
    assert.equal(back.documents.find((d) => d.id === "mpi").folder, "Uncategorized");
    assert.ok(!back.folderNames.parallel.includes("Lectures"));
    assert.equal(back.exercises.length, 3);
    assert.equal(back.highlights.find((h) => h.id === "h1").note, "Keep this note through restore");
  });
  await t.test("course exercises, saved questions, objective scoring and mistake records", async () => {
    const { res } = await change((s) => {
      s.questions = ["q1"];
      s.practice.push({
        id: "session",
        course: "parallel",
        startedAt: 1700000000000,
        updatedAt: 1700000002000,
        results: [{ id: "q1", answer: 0, score: 100 }],
      });
    });
    pass(res);
    const s = (await snapshot()).state;
    assert.equal(s.practice[0].results[0].score, 0);
    assert.deepEqual(s.questions, ["q1"]);
    const [[row]] = await pool.execute("SELECT status FROM mistake_records WHERE user_id=?", [first.id]);
    assert.equal(row.status, "active");
    pass(
      (
        await change((s) => {
          s.practice.push({
            id: "repeat",
            course: "parallel",
            updatedAt: 1700000005000,
            results: [{ id: "q1", answer: 1, score: 100 }],
          });
        })
      ).res,
    );
    const [[again]] = await pool.execute("SELECT status FROM mistake_records WHERE user_id=?", [first.id]);
    assert.equal(again.status, "mastered");
    const imported = {id:"imported-exercise", course:"parallel", prompt:"Compare the two rows.", explanation:"The keys differ.", answerOrigin:"source",
      setId:"imported-set", setName:"Imported", source:"Worksheet.pdf", sourceDocumentId:"exercise-source", sourcePage:3};
    const provenance = {sourceUrl:"https://ocw.mit.edu/exams", publisher:"MIT OpenCourseWare", retrievedAt:1700000000000,
      model:"fixture-chat", referenceIds:[imported.id]};
    pass((await change(state => {
      const course = state.courses.find(row => row.id === "parallel");
      course.autoExercises = false;
      course.memoryDecisions = {fixture:"accepted"};
      course.learningNotes = "Review which columns a projection keeps.";
      course.masteryNotes = {fixture:{status:"review", note:"Practice with NULLs."}};
      state.settings.learningProfile = {preferences:"Examples first."};
      state.summaries.parallel = [{id:"fixture-summary", text:"An editable summary."}];
      state.documents.push({id:imported.sourceDocumentId, course:"parallel", type:"PDF", name:imported.source,
        text:"Page one\n\nPage three\n\n", pageStarts:[{page:1,start:0},{page:3,start:10}], exerciseScan:{state:"reviewed"},
        fullTextIndexed:true, summaryPending:true, studyStatus:"studying"});
      state.exercises.push(imported);
      state.practice.push({id:"written-session", course:"parallel", updatedAt:1700000006000,
        results:[{id:imported.id, answer:"One key is missing.", score:50, feedback:"**Check** both keys."}]});
      state.exercises.push({id:"generated-provenance", course:"parallel", prompt:"Write a new query.", explanation:"Use SELECT.",
        answerOrigin:"generated", sourceType:"generated", provenance});
    })).res);
    const updated = (await snapshot()).state;
    const saved = updated.exercises.find(q => q.id === imported.id);
    assert.equal(saved.sourceDocumentId, imported.sourceDocumentId);
    assert.equal(saved.sourcePage, 3);
    assert.equal(saved.explanation, imported.explanation);
    assert.equal(saved.answerOrigin, "source");
    assert.deepEqual(updated.exercises.find(q => q.id === "generated-provenance").provenance, provenance);
    assert.deepEqual(updated.courses.find(row => row.id === "parallel").memoryDecisions, {fixture:"accepted"});
    assert.equal(updated.courses.find(row => row.id === "parallel").autoExercises, false);
    assert.equal(updated.courses.find(row => row.id === "parallel").masteryNotes.fixture.status, "review");
    assert.equal(updated.courses.find(row => row.id === "parallel").learningNotes, "Review which columns a projection keeps.");
    assert.equal(updated.settings.learningProfile.preferences, "Examples first.");
    assert.equal(updated.summaries.parallel[0].text, "An editable summary.");
    const studyDoc = updated.documents.find(row => row.id === imported.sourceDocumentId);
    assert.equal(studyDoc.exerciseScan.state, "reviewed");
    assert.equal(studyDoc.studyStatus, "studying");
    assert.equal(studyDoc.fullTextIndexed, true);
    assert.equal(studyDoc.summaryPending, true);
    assert.deepEqual(updated.practice.find(row => row.id === "written-session").results[0],
      {id:imported.id, answer:"One key is missing.", score:50, feedback:"**Check** both keys."});
    const [chunks] = await pool.execute("SELECT page_number FROM document_chunks WHERE document_id=? ORDER BY chunk_index",
      [first.id + ":" + imported.sourceDocumentId]);
    assert.deepEqual(chunks.map(chunk => Number(chunk.page_number)), [1, 3]);
    pass((await change(state => {
      state.exercises.find(q => q.id === "q1").removedAt = Date.now();
      state.questions = [];
    })).res);
    const removed = (await snapshot()).state;
    assert.ok(removed.exercises.find(q => q.id === "q1").removedAt);
    assert.deepEqual(removed.questions, []);
    assert.ok(removed.practice.some(p => p.id === "session" && p.results.some(r => r.id === "q1" && r.score === 0)));
    const uploaded = await fetch(base + "files/abandoned-draft", {method:"PUT", headers:{Cookie:first.cookie}, body:"Temporary draft"});
    assert.equal(uploaded.status, 200);
    pass(await req("files/abandoned-draft", "DELETE", undefined, first));
    await assert.rejects(stat(path.join(dataDirectory, "files", first.id, "abandoned-draft")), {code:"ENOENT"});
    assert.equal((await req("files/reading", "DELETE", undefined, first)).status, 409);
  });
  await t.test("self-deletion requires password and confirmation, erases only the owner and frees the username", async () => {
    pass((await change(s => {
      s.chats.find(c => c.id === "first-branch").messages[0].parentId = "reply";
      markItems(s, "courses", ["parallel"], "trash", "retired");
    })).res);
    const before = await snapshot(first), other = await snapshot(second);
    const directory = path.join(dataDirectory, "files", first.id);
    const sameNameFile = await fetch(base + "files/reading", {method:"PUT", headers:{Cookie:second.cookie}, body:"Other original"});
    assert.equal(sameNameFile.status, 200);
    // Recovery after a rollback must discard the marker and keep the user's files.
    await markAccountFiles(first.id);
    await resumeAccountFileCleanup(pool);
    assert.equal(await readFile(path.join(directory, "reading"), "utf8"), "student relations");

    const body = {currentPassword:first.password, confirmed:true};
    const erase = (who, params = body) => req("account", "DELETE", params, who);
    assert.equal((await erase(undefined)).status, 401);
    assert.equal((await erase({...first, expectedUser:second.id})).status, 401);
    assert.equal((await erase(first, {...body, currentPassword:randomUUID()})).status, 422);
    assert.equal((await erase(first, {...body, confirmed:false})).status, 422);
    assert.deepEqual(await snapshot(first), before);
    const anotherSession = await req("login", "POST", {username:first.username, password:first.password});
    pass(anotherSession);
    const done = await erase(first);
    pass(done);
    assert.deepEqual(done.result, {filesPending:false});
    assert.equal(done.cookie, "ail_session=");
    assert.equal((await req("workspace", "GET", undefined, {cookie:anotherSession.cookie})).status, 401);
    assert.equal((await erase(first)).status, 401);
    assert.equal((await req("login", "POST", {username:first.username,password:first.password})).status, 401);
    await assert.rejects(stat(directory), {code:"ENOENT"});
    for (const table of ["users", ...tableNames]) {
      const key = table === "users" ? "user_id" : keys[table].split(" ")[0];
      const [[{n}]] = await pool.execute("SELECT COUNT(*) n FROM " + table + " WHERE " +
        key + (key === "user_id" ? "=?" : " LIKE ?"), [key === "user_id" ? first.id : first.id + ":%"]);
      assert.equal(n, 0, table);
    }
    assert.deepEqual(await snapshot(second), other);
    assert.equal(await readFile(path.join(dataDirectory, "files", second.id, "reading"), "utf8"), "Other original");
    const fresh = await register(undefined, first.username);
    assert.notEqual(fresh.id, first.id);
    assert.deepEqual((await snapshot(fresh)).state.chats.map(c => c.id), ["database-example-chat"]);
    assert.equal((await req("workspace", "GET", undefined, first)).status, 401);
    // A committed deletion interrupted before file removal is resumed on server startup.
    await mkdir(directory);
    await writeFile(path.join(directory, "original"), "pending test file");
    await markAccountFiles(first.id);
    await resumeAccountFileCleanup(pool);
    await assert.rejects(stat(directory), {code:"ENOENT"});
    assert.deepEqual(await snapshot(second), other);
  });
  await t.test("an in-flight upload cannot recreate a deleted workspace", async () => {
    const who = await register();
    const directory = path.join(dataDirectory, "files", who.id);
    const upload = http.request(base + "files/in-flight", {
      method:"PUT", headers:{Cookie:who.cookie, "Content-Length":2},
    });
    const result = new Promise((resolve, reject) => {
      upload.on("error", reject);
      upload.on("response", response => { response.resume(); resolve(response.statusCode); });
    });
    try {
      upload.write("a");
      let staged = false;
      for (let i = 0; i < 100 && !staged; i++) {
        staged = (await readdir(directory).catch(() => [])).some(name => name.startsWith("."));
        if (!staged) await delay(10);
      }
      assert.ok(staged);
      const done = await req("account", "DELETE", {currentPassword:who.password, confirmed:true}, who);
      assert.ok([200,202].includes(done.status));
      upload.end("b");
      assert.equal(await result, 401);
      await resumeAccountFileCleanup(pool);
      await assert.rejects(stat(directory), {code:"ENOENT"});
    } finally { upload.destroy(); }
  });
});
