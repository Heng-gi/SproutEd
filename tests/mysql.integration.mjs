import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHmac, scryptSync } from "node:crypto";
import http from "node:http";
import { readFile, stat, rm, mkdir, writeFile, readdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import path from "node:path";
import { connectDatabase, dataDirectory, removeWorkspace, transaction } from "../server/database.mjs";
import { createApi } from "../server/api.mjs";
import { account, sessionUser } from "../server/accounts.mjs";
import { markAccountFiles, resumeAccountFileCleanup } from "../server/account-files.mjs";
import { migrateUsernames } from "../server/usernames.mjs";
import { keys, tableNames } from "../server/records.mjs";
import { workspaceChanges } from "../src/workspaceChanges.js";
import { legacySeed } from "../src/legacyExamples.js";
import { cleanAccountExamples } from "../server/example-cleanup.mjs";
import { markItems, restoreItems } from "../src/itemRecovery.js";

test("browser API and the 34 MySQL tables", async (t) => {
  const pool = await connectDatabase(),
    handler = await createApi(pool),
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
    const [tables] = await pool.query("SHOW TABLES");
    for (const name of ["users", ...tableNames])
      assert.ok(
        tables.some((t) => Object.values(t)[0] === name),
        name,
      );
    assert.equal(tableNames.length + 1, 34);
    assert.equal((await req("workspace")).status, 401);
    const good = await req("login", "POST", { username: first.username, password: first.password });
    pass(good);
    assert.notEqual(first.id, second.id);
    const s = (await snapshot()).state;
    assert.ok(s.chats.some((c) => c.id === "child-mpi" && c.parent === "chat-mpi"));
    assert.equal(s.exercises.length, 3);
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

  await t.test("email accounts migrate once, including duplicate prefixes and pre-upgrade cookies", async () => {
    const conn = await pool.getConnection();
    const ids = [randomUUID(),randomUUID(),randomUUID()];
    const password = randomUUID(), salt = randomUUID();
    const passwordHash = salt + ":" + scryptSync(password,salt,64).toString("hex");
    try {
      // This table shadows users only on this connection.
      await conn.query("CREATE TEMPORARY TABLE users (user_id CHAR(36) PRIMARY KEY, email VARCHAR(254) NOT NULL UNIQUE, password_hash VARCHAR(255) NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL)");
      const emails = ["小林@example.invalid","小林@other.invalid","Ａlice+课@example.invalid"];
      for (const [i,id] of ids.entries()) {
        await conn.execute("INSERT INTO users VALUES(?,?,?,?,?)", [id,emails[i],passwordHash,"2020-01-0"+(i+1),"2020-01-02"]);
      }
      await migrateUsernames(conn);
      await migrateUsernames(conn);
      const [rows] = await conn.query("SELECT user_id,username,email,password_hash FROM users ORDER BY created_at");
      assert.deepEqual(rows.map(r=>r.username),["小林","小林_2","Alice_课"]);
      assert.deepEqual(rows.map(r=>r.user_id),ids);
      assert.deepEqual(rows.map(r=>r.email),emails);
      assert.ok(rows.every(r=>r.password_hash===passwordHash));
      assert.equal((await account(conn,"login",{username:"小林_2",password})).id,ids[1]);
      assert.equal((await account(conn,"login",{username:emails[0],password})).id,ids[0]);
      assert.equal((await account(conn,"login",{email:emails[1],password})).username,"小林_2");
      const token = ids[0]+"."+(Date.now()+60000), key = randomUUID();
      const oldRequest = {headers:{cookie:"ail_session="+token+"."+createHmac("sha256",key).update(token).digest("base64url")}};
      assert.equal((await sessionUser(conn,oldRequest,key)).id,ids[0]);
      await conn.execute("UPDATE users SET session_version=1 WHERE user_id=?",[ids[0]]);
      assert.equal(await sessionUser(conn,oldRequest,key),null);
    } finally {
      try {await conn.query("DROP TEMPORARY TABLE IF EXISTS users");} finally {conn.release();}
    }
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
      { code: "ER_CHECK_CONSTRAINT_VIOLATED" },
    );
    await assert.rejects(
      pool.execute(
        "UPDATE conversation_highlights SET relation_type='origin' WHERE conversation_id=? AND highlight_id=?",
        [first.id + ":first-branch", first.id + ":document-mark"],
      ),
      { code: "ER_DUP_ENTRY" },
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
