import { createReadStream } from "node:fs";
import { mkdir, stat, unlink, link, open } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import { randomUUID, createHash } from "node:crypto";
import path from "node:path";
import { account, changePassword, changeUsername, deleteAccount, cookie, sessionUser, signingKey } from "./accounts.mjs";
import { finishDocumentFiles, markDocumentFiles, resumeAccountFileCleanup } from "./account-files.mjs";
import { project } from "./records.mjs";
import { ApiError, validKey, requireValue } from "./values.mjs";
import { dataDirectory, readTables, transaction, writeChanges, writePurge } from "./database.mjs";
import { workspace } from "./workspace.mjs";
import { applyWorkspaceChanges } from "../src/workspaceChanges.js";
import { searchHistory } from "./history.mjs";
import {createAI} from "./ai.mjs";
import {createAISettings} from "./ai-settings.mjs";
import {canUsePrivateModels} from "./model-network.mjs";
import {officePreview, officePreviewPath, usesOfficePreview} from "./office-preview.mjs";

function respond(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(data));
}
async function json(req, limit = 16 * 1024 * 1024) {
  if (!req.headers["content-type"]?.startsWith("application/json")) throw new ApiError(415, "请求需要 JSON 格式");
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new ApiError(413, "请求内容过大");
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {}
  throw new ApiError(400, "JSON 格式错误");
}
// Creating or publishing an original must not race deletion. No database lock is held during transfer.
function withActiveUpload(pool, identity, work) {
  return transaction(pool, async conn => {
    const [[account]] = await conn.execute(
      "SELECT user_id FROM users WHERE user_id=? AND session_version=? FOR SHARE",
      [identity.id, identity.session_version]);
    if (!account) throw new ApiError(401, "Please sign in again.");
    return work(conn);
  });
}
function previewForDocument(pool, user, id, type, options, identity) {
  const file = path.join(dataDirectory, "files", user, id);
  return officePreview(file, type, work => transaction(pool, async conn => {
    if (identity) {
      const [[account]] = await conn.execute("SELECT user_id FROM users WHERE user_id=? AND session_version=? FOR SHARE",
        [user, identity.session_version]);
      if (!account) throw new ApiError(404, "The original document file is missing.");
    }
    const [[doc]] = await conn.execute(
      "SELECT d.document_id FROM documents d JOIN folders f ON d.folder_id=f.folder_id JOIN courses c ON f.course_id=c.course_id WHERE d.document_id=? AND c.owner_id=? AND d.deleted_at IS NULL AND c.deleted_at IS NULL FOR SHARE",
      [user + ":" + id, user]);
    if (!doc && identity) {
      const [[registered]] = await conn.execute("SELECT document_id FROM documents WHERE document_id=? FOR SHARE",
        [user + ":" + id]);
      if (!registered && await stat(file).then(() => true, () => false)) return work();
    }
    if (!doc) throw new ApiError(404, "The original document file is missing.");
    await work();
  }), options);
}

async function fileRequest(pool, req, res, identity, id, preview = false, draftType = null) {
  requireValue(validKey(id), "文件编号无效");
  const user = identity.id;
  const dir = path.join(dataDirectory, "files", user),
    file = path.join(dir, id);
  const findDocument = async (conn = pool) => {
    const [[doc]] = await conn.execute(
      "SELECT d.file_type, (d.deleted_at IS NOT NULL OR c.deleted_at IS NOT NULL) AS unavailable FROM documents d JOIN folders f ON d.folder_id=f.folder_id JOIN courses c ON f.course_id=c.course_id WHERE d.document_id=? AND c.owner_id=?",
      [user + ":" + id, user],
    );
    return doc;
  };
  if (!preview && req.method === "DELETE") {
    await transaction(pool, async conn => {
      const [[account]] = await conn.execute("SELECT user_id FROM users WHERE user_id=? AND session_version=? FOR UPDATE", [user, identity.session_version]);
      if (!account) throw new ApiError(401, "Please sign in again.");
      const [[record]] = await conn.execute("SELECT document_id FROM documents WHERE document_id=?", [user + ":" + id]);
      if (record) throw new ApiError(409, "This file is already part of the course.");
      await unlink(file).catch(error => { if (error.code !== "ENOENT") throw error; });
      await unlink(officePreviewPath(file)).catch(error => { if (error.code !== "ENOENT") throw error; });
    });
    return respond(res, 200, {ok:true});
  }
  if (preview ? !["GET", "POST"].includes(req.method) : req.method === "POST") throw new ApiError(405, "请求方法无效");
  if (req.method === "GET" || preview) {
    const doc = await findDocument();
    if (doc?.unavailable || (!doc && !(preview && usesOfficePreview(draftType) && await stat(file).then(() => true, () => false))))
      throw new ApiError(404, "The original document file is missing.");
    const previewResult = preview ? await previewForDocument(pool, user, id, doc?.file_type || draftType,
      {retry:req.method === "POST"}, doc ? undefined : identity) : {file};
    if (previewResult.status) return respond(res, 202, {status:previewResult.status});
    const result = previewResult.file;
    const info = await stat(result).catch(() => null);
    if (!info) throw new ApiError(404, "The original document file is missing.");
    res.writeHead(200, {
      "Content-Type": preview || doc?.file_type === "PDF" ? "application/pdf" : "application/octet-stream",
      "Content-Length": info.size,
      "Content-Disposition": "attachment",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    });
    await pipeline(createReadStream(result), res);
    return;
  }
  if (req.method !== "PUT") throw new ApiError(405, "请求方法无效");
  const limit = 64 * 1024 * 1024;
  if (Number(req.headers["content-length"]) > limit) throw new ApiError(413, "单份文件最多 64 MB");
  const tmp = path.join(dir, "." + randomUUID()),
    incoming = createHash("sha256");
  let bytes = 0;
  let handle;
  try {
    const existing = await withActiveUpload(pool, identity, async conn => {
      const [[record]] = await conn.execute("SELECT document_id,deleted_at FROM documents WHERE document_id=? AND uploader_id=?", [user + ":" + id, user]);
      if (record?.deleted_at) throw new ApiError(409, "请先从回收站恢复文档");
      await mkdir(dir, { recursive: true, mode: 0o700 });
      handle = await open(tmp, "wx", 0o600);
      return Boolean(record);
    });
    await pipeline(
      req,
      new Transform({
        transform(chunk, _, done) {
          bytes += chunk.length;
          if (bytes > limit) return done(new ApiError(413, "单份文件最多 64 MB"));
          incoming.update(chunk);
          done(null, chunk);
        },
      }),
      handle.createWriteStream(),
    );
    await withActiveUpload(pool, identity, async conn => {
      if (existing) {
        const [[record]] = await conn.execute("SELECT document_id FROM documents WHERE document_id=? AND uploader_id=? AND deleted_at IS NULL", [user + ":" + id, user]);
        if (!record) throw new ApiError(409, "文档已移除");
      }
      try {
        await link(tmp, file);
      } catch (e) {
        if (e.code !== "EEXIST") throw e;
        const hash = createHash("sha256");
        for await (const chunk of createReadStream(file)) hash.update(chunk);
        if (hash.digest("hex") !== incoming.digest("hex")) throw new ApiError(409, "这个编号已保存了另一份文件");
      }
    });
    respond(res, 200, { bytes });
  } finally {
    await handle?.close();
    await unlink(tmp).catch(() => {});
  }
}
export async function createApi(pool, {aiOptions} = {}) {
  const key = await signingKey();
  await resumeAccountFileCleanup(pool);
  const aiSettings = createAISettings(pool, key);
  const runAI = createAI(pool, {...aiOptions, savedKey:aiSettings.key});
  return async function api(req, res) {
    try {
      const url = new URL(req.url, "http://localhost"),
        route = url.pathname,
        method = req.method;
      if (
        !["GET", "HEAD"].includes(method) &&
        req.headers.origin &&
        new URL(req.headers.origin).host !== req.headers.host
      )
        throw new ApiError(403, "请求来源与学习助手不一致");
      if (route === "/api/health" && method === "GET") {
        await pool.query("SELECT 1");
        return respond(res, 200, { status: "ok", database: "mysql" });
      }
      if (["/api/register", "/api/login"].includes(route) && method === "POST") {
        const identity = await account(pool, route.split("/").pop(), await json(req));
        res.setHeader("Set-Cookie", cookie(req, identity, key));
        return respond(res, 200, { id: identity.id, username: identity.username });
      }
      const identity = await sessionUser(pool, req, key);
      const user = identity?.id || null;
      if (route === "/api/session" && method === "GET")
        return respond(res, 200, { user, username: identity?.username || null });
      const expectedUser = req.headers["x-ailearner-user"];
      if (expectedUser && expectedUser !== user) throw new ApiError(401, "Please sign in again.");
      if (route === "/api/logout" && method === "POST") {
        res.setHeader("Set-Cookie", cookie(req, null, key));
        return respond(res, 200, { ok: true });
      }
      if (!user) throw new ApiError(401, "Please sign in again.");
      if (route === "/api/ai/settings" && method === "PUT")
        return respond(res, 200, await aiSettings.save(identity, await json(req, 1024 * 1024)));
      if (method === "POST" && ["/api/ai/chat", "/api/ai/test", "/api/ai/models"].includes(route)) {
        const controller = new AbortController();
        res.once("close", () => controller.abort());
        const input = await json(req, 1024 * 1024);
        return respond(res, 200, await runAI(route.split("/").at(-1), user, input, controller.signal, canUsePrivateModels(req)));
      }
      if (route === "/api/account" && method === "DELETE") {
        const result = await deleteAccount(pool, identity, await json(req));
        res.setHeader("Set-Cookie", cookie(req, null, key));
        return respond(res, result.filesPending ? 202 : 200, result);
      }
      if (route === "/api/account/username" && method === "POST")
        return respond(res, 200, await changeUsername(pool, identity, await json(req)));
      if (route === "/api/account/password" && method === "POST") {
        const updated = await changePassword(pool, identity, await json(req));
        res.setHeader("Set-Cookie", cookie(req, updated, key));
        return respond(res, 200, { ok: true });
      }
      const fileRoute = /^\/api\/files\/([^/]+)(\/preview)?$/.exec(route);
      if (fileRoute) return await fileRequest(pool, req, res, identity, fileRoute[1], Boolean(fileRoute[2]), url.searchParams.get("draftType"));
      if (route === "/api/history" && method === "GET")
        return respond(res, 200, { results: await searchHistory(pool, user, url.searchParams) });
      if (route === "/api/workspace" && method === "GET") {
        const value = await transaction(pool, async (conn) => {
          const [[u]] = await conn.execute(
            "SELECT workspace_version,last_mutation_id,preferences FROM users WHERE user_id=?",
            [user],
          );
          if (!u) throw new ApiError(401, "请重新登录");
          return {
            version: Number(u.workspace_version),
            lastMutation: u.last_mutation_id,
            state: workspace(await readTables(conn, user), u.preferences),
            ai: await aiSettings.snapshot(conn, user),
          };
        });
        return respond(res, 200, value);
      }
      if (route === "/api/workspace" && method === "PATCH") {
        const { version, mutation, changes } = await json(req);
        let fileCleanup;
        let newOffice = [];
        requireValue(
          Number.isSafeInteger(version) && /^[\da-f-]{36}$/i.test(mutation || ""),
          "缺少保存版本或请求编号",
        );
        const result = await transaction(pool, async (conn) => {
          const [[u]] = await conn.execute(
            "SELECT workspace_version,last_mutation_id,preferences FROM users WHERE user_id=? FOR UPDATE",
            [user],
          );
          if (!u) throw new ApiError(401, "请重新登录");
          if (u.last_mutation_id === mutation) return { version: Number(u.workspace_version) };
          if (Number(u.workspace_version) !== version)
            throw new ApiError(409, "另一窗口已保存更改，请重新载入后再试");
          const tables = await readTables(conn, user);
          const prior = workspace(tables, u.preferences),
            now = Date.now();
          const originalDocuments = prior.documents;
          const originalDocumentIds = new Set(originalDocuments.map(doc => doc.id));
          const before = project(prior, user, now);
          try {
            for (const c of changes)
              if (
                c.remove &&
                ["courses", "documents", "chats", "practice", "exercises", "knowledge"].includes(c.group)
              )
                throw new Error("请使用归档或回收站");
            applyWorkspaceChanges(prior, changes);
          } catch (error) {
            throw new ApiError(422, error.message);
          }
          let after;
          try {
            after = project(prior, user, now);
          } catch (e) {
            if (e instanceof ApiError) throw e;
            throw new ApiError(422, "数据结构与课程设计不符");
          }
          if (changes.length === 1 && changes[0].group === "purge") {
            await writePurge(conn, user, tables, before, after);
            const remaining = new Set(prior.documents.map(doc => doc.id));
            fileCleanup = await markDocumentFiles(user, mutation, originalDocuments.filter(doc => !remaining.has(doc.id)).map(doc => doc.id));
          } else {
            await writeChanges(conn, user, before, after);
            newOffice = prior.documents.filter(doc => !originalDocumentIds.has(doc.id) && !doc.trash && !doc.demo && usesOfficePreview(doc.type));
          }
          await conn.execute(
            "UPDATE users SET workspace_version=workspace_version+1,last_mutation_id=?,preferences=? WHERE user_id=?",
            [mutation, JSON.stringify(prior.settings), user],
          );
          return { version: version + 1 };
        });
        if (fileCleanup) await finishDocumentFiles(pool, fileCleanup, user);
        for (const doc of newOffice.slice(0, 16))
          void previewForDocument(pool, user, doc.id, doc.type, {warm:true}).catch(() => {});
        return respond(res, 200, result);
      }
      throw new ApiError(404, "接口不存在");
    } catch (e) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      let status = e.status || 500,
        message = e.status ? e.message : "数据库请求失败";
      if (e.code === "ER_DUP_ENTRY") {
        status = 409;
        message = "记录已存在或违反唯一约束";
      } else if (
        [
          "ER_NO_REFERENCED_ROW_2",
          "ER_ROW_IS_REFERENCED_2",
          "ER_CHECK_CONSTRAINT_VIOLATED",
          "ER_DATA_TOO_LONG",
          "ER_BAD_NULL_ERROR",
          "WARN_DATA_TRUNCATED",
        ].includes(e.code)
      ) {
        status = 422;
        message = "关联对象、字段长度或记录约束不符合设计";
      }
      if (status >= 500)
        console.error("Database request failed", req.method, req.url?.split("?")[0], e.code || e.name);
      if (!res.destroyed) respond(res, status, { error: message, ...(e.values && {values:e.values}) });
    }
  };
}
