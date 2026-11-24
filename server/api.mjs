import { createReadStream } from "node:fs";
import { mkdir, stat, unlink, link, open } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import { randomUUID, createHash } from "node:crypto";
import path from "node:path";
import { account, changePassword, changeUsername, deleteAccount, cookie, sessionUser, signingKey } from "./accounts.mjs";
import { resumeAccountFileCleanup } from "./account-files.mjs";
import { project } from "./records.mjs";
import { ApiError, validKey, requireValue } from "./values.mjs";
import { dataDirectory, readTables, transaction, writeChanges } from "./database.mjs";
import { workspace } from "./workspace.mjs";
import { applyWorkspaceChanges } from "../src/workspaceChanges.js";
import { searchHistory } from "./history.mjs";

function respond(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(data));
}
async function json(req) {
  if (!req.headers["content-type"]?.startsWith("application/json")) throw new ApiError(415, "请求需要 JSON 格式");
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16 * 1024 * 1024) throw new ApiError(413, "工作区变更过大");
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
    return work();
  });
}
async function fileRequest(pool, req, res, identity, id) {
  requireValue(validKey(id), "文件编号无效");
  const user = identity.id;
  const dir = path.join(dataDirectory, "files", user),
    file = path.join(dir, id);
  if (req.method === "GET") {
    const [[doc]] = await pool.execute(
      "SELECT d.file_type FROM documents d JOIN folders f ON d.folder_id=f.folder_id JOIN courses c ON f.course_id=c.course_id WHERE d.document_id=? AND c.owner_id=? AND d.deleted_at IS NULL AND c.deleted_at IS NULL",
      [user + ":" + id, user],
    );
    if (!doc) throw new ApiError(404, "文件不存在");
    const info = await stat(file).catch(() => null);
    if (!info) throw new ApiError(404, "尚未保存这份文件的原件");
    res.writeHead(200, {
      "Content-Type": doc.file_type === "PDF" ? "application/pdf" : "application/octet-stream",
      "Content-Length": info.size,
      "Content-Disposition": "attachment",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    });
    await pipeline(createReadStream(file), res);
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
    await withActiveUpload(pool, identity, async () => {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      handle = await open(tmp, "wx", 0o600);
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
    await withActiveUpload(pool, identity, async () => {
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
export async function createApi(pool) {
  const key = await signingKey();
  await resumeAccountFileCleanup(pool);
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
      if (route.startsWith("/api/files/")) return await fileRequest(pool, req, res, identity, route.slice(11));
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
          };
        });
        return respond(res, 200, value);
      }
      if (route === "/api/workspace" && method === "PATCH") {
        const { version, mutation, changes } = await json(req);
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
          const prior = workspace(await readTables(conn, user), u.preferences),
            now = Date.now();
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
          await writeChanges(conn, user, before, after);
          await conn.execute(
            "UPDATE users SET workspace_version=workspace_version+1,last_mutation_id=?,preferences=? WHERE user_id=?",
            [mutation, JSON.stringify(prior.settings), user],
          );
          return { version: version + 1 };
        });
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
      respond(res, status, { error: message });
    }
  };
}
