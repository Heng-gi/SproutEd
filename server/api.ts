import { account, changePassword, changeUsername, deleteAccount, cookie, sessionUser, signingKey } from "./accounts.ts";
import { finishDocumentFiles, markDocumentFiles, resumeAccountFileCleanup } from "./account-files.ts";
import { project } from "./records.ts";
import { ApiError, errorCode, requireValue, validKey } from "./values.ts";
import { readTables, writeChanges, writePurge } from "./database.ts";
import { workspace } from "./workspace.ts";
import { applyWorkspaceChanges } from "../src/workspaceChanges.js";
import { searchHistory } from "./history.ts";
import {createAI} from "./ai.ts";
import {searchQuestions,questionPages} from "./question-search.ts";
import {createAISettings} from "./ai-settings.ts";
import {canUsePrivateModels} from "./model-network.ts";
import { transaction } from "./connection.ts";
import { usesOfficePreview } from "./office-preview.ts";
import { fileRequest, previewForDocument } from "./document-files.ts";
import { canScrubStorage, getStorageMetrics, runStorageScrub } from "./storage-metrics.ts";
import { queryTreeMemory, syncConversationTreeMemory } from "./treemem-store.ts";
import { json, respond } from "./http-json.ts";
import type { AccountResponse, ApiErrorResponse, ApiHandler, HealthResponse, SessionIdentity, SessionResponse, WorkspaceMutation, WorkspaceVersion } from "./api-contracts.ts";
import type { DatabasePool } from "./database-types.ts";

type WorkspaceRow = { workspace_version: string | number; last_mutation_id: string | null; preferences: unknown };
type OfficeDocument = { id: string; type: string; trash?: unknown; demo?: unknown };
type ApiOptions = { aiOptions?: { fetcher?: typeof fetch } };

export async function createApi(pool: DatabasePool, {aiOptions}: ApiOptions = {}): Promise<ApiHandler> {
  const key = await signingKey();
  await resumeAccountFileCleanup(pool);
  const aiSettings = createAISettings(pool, key);
  const runAI = createAI(pool, {...aiOptions, savedKey:aiSettings.key});
  const activeSearches = new Set<string>();
  return async function api(req, res) {
    try {
      const url = new URL(req.url || "/", "http://localhost"),
        route = url.pathname,
        method = req.method || "";
      if (
        !["GET", "HEAD"].includes(method) &&
        req.headers.origin &&
        new URL(req.headers.origin).host !== req.headers.host
      )
        throw new ApiError(403, "请求来源与学习助手不一致");
      if (route === "/api/health" && method === "GET") {
        await pool.query("SELECT 1");
        return respond<HealthResponse>(res, 200, { status: "ok", database: "postgresql" });
      }
      if (["/api/register", "/api/login"].includes(route) && method === "POST") {
        const identity: SessionIdentity = await account(pool, route === "/api/login" ? "login" : "register", await json(req));
        res.setHeader("Set-Cookie", cookie(req, identity, key));
        return respond<AccountResponse>(res, 200, { id: identity.id, username: identity.username });
      }
      const identity: SessionIdentity | null = await sessionUser(pool, req, key);
      const user = identity?.id || null;
      if (route === "/api/session" && method === "GET")
        return respond<SessionResponse>(res, 200, { user, username: identity?.username || null });
      const expectedUser = req.headers["x-ailearner-user"];
      if (expectedUser && expectedUser !== user) throw new ApiError(401, "Please sign in again.");
      if (route === "/api/logout" && method === "POST") {
        res.setHeader("Set-Cookie", cookie(req, null, key));
        return respond(res, 200, { ok: true });
      }
      if (!identity || !user) throw new ApiError(401, "Please sign in again.");
      if (route === "/api/questions/search" && method === "POST") {
        if (activeSearches.has(user)) throw new ApiError(429, "A question search is already running.");
        const {query, language, readPages} = await json(req, 4096);
        const controller = new AbortController();
        res.once("close", () => controller.abort());
        activeSearches.add(user);
        try {
          const results=await searchQuestions(query, language, controller.signal);
          return respond(res,200,{results:readPages===true ? await questionPages(results,controller.signal) : results});
        } finally {
          activeSearches.delete(user);
        }
      }
      if (route === "/api/ai/settings" && method === "PUT") {
        const {config, revision, credential} = await json(req, 1024 * 1024);
        return respond(res, 200, await aiSettings.save(identity, {config, revision, credential}));
      }
      if (method === "POST" && ["/api/ai/chat", "/api/ai/test", "/api/ai/models"].includes(route)) {
        const controller = new AbortController();
        res.once("close", () => controller.abort());
        const input = await json(req, 4 * 1024 * 1024);
        return respond(res, 200, await runAI(route.split("/").at(-1), user, input, controller.signal, canUsePrivateModels(req)));
      }
      if (route === "/api/account" && method === "DELETE") {
        const {currentPassword, confirmed} = await json(req);
        const result = await deleteAccount(pool, identity, {currentPassword, confirmed});
        res.setHeader("Set-Cookie", cookie(req, null, key));
        return respond(res, result.filesPending ? 202 : 200, result);
      }
      if (route === "/api/account/username" && method === "POST") {
        const {username, previousUsername, currentPassword} = await json(req);
        return respond(res, 200, await changeUsername(pool, identity, {username, previousUsername, currentPassword}));
      }
      if (route === "/api/account/password" && method === "POST") {
        const {currentPassword, newPassword} = await json(req);
        const updated = await changePassword(pool, identity, {currentPassword, newPassword});
        res.setHeader("Set-Cookie", cookie(req, updated, key));
        return respond(res, 200, { ok: true });
      }
      const fileRoute = /^\/api\/files\/([^/]+)(\/preview)?$/.exec(route);
      if (fileRoute) return await fileRequest(pool, req, res, identity, fileRoute[1], Boolean(fileRoute[2]), url.searchParams.get("draftType"));
      if (route === "/api/history" && method === "GET")
        return respond(res, 200, { results: await searchHistory(pool, user, url.searchParams) });
      if (route === "/api/storage/metrics" && method === "GET")
        return respond(res, 200, await getStorageMetrics(pool, user));
      if (route === "/api/storage/scrub" && method === "POST") {
        if (!canScrubStorage(user)) throw new ApiError(403, "只有存储管理员可以执行全库巡检");
        return respond(res, 200, await runStorageScrub());
      }
      const treeMemRoute = /^\/api\/treemem\/([^/]+)$/.exec(route);
      if (treeMemRoute && method === "GET") {
        requireValue(validKey(treeMemRoute[1]), "对话编号无效");
        const q = (url.searchParams.get("q") || "").slice(0, 2000);
        const rawBudget = Number(url.searchParams.get("budget") || 1200);
        const tokenBudget = Number.isFinite(rawBudget) ? Math.min(8000, Math.max(200, Math.round(rawBudget))) : 1200;
        const includeSiblings = url.searchParams.get("siblings") !== "0";
        const result = await queryTreeMemory(pool, user, treeMemRoute[1], q, { tokenBudget, includeSiblings });
        if (!result) throw new ApiError(404, "未找到该层级对话记忆节点");
        return respond(res, 200, result);
      }
      if (route === "/api/workspace" && method === "GET") {
        const value = await transaction(pool, async (conn) => {
          const [[u]] = await conn.execute<WorkspaceRow>(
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
        }, {consistentRead: true});
        return respond(res, 200, value);
      }
      if (route === "/api/workspace" && method === "PATCH") {
        const body = await json(req);
        requireValue(typeof body.version === "number" && Number.isSafeInteger(body.version) &&
          typeof body.mutation === "string" && /^[\da-f-]{36}$/i.test(body.mutation), "缺少保存版本或请求编号");
        const { version, mutation, changes }: WorkspaceMutation = {
          version: body.version, mutation: body.mutation, changes: body.changes,
        };
        let fileCleanup: Awaited<ReturnType<typeof markDocumentFiles>> = null;
        let newOffice: OfficeDocument[] = [];
        const result = await transaction<WorkspaceVersion>(pool, async (conn) => {
          const [[u]] = await conn.execute<WorkspaceRow>(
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
          const originalDocuments: OfficeDocument[] = prior.documents;
          const originalDocumentIds = new Set(originalDocuments.map(doc => doc.id));
          const before = project(prior, user, now);
          try {
            requireValue(Array.isArray(changes), "工作区变更格式无效");
            for (const c of changes)
              if (
                c?.remove &&
                ["courses", "documents", "chats", "practice", "exercises", "knowledge"].includes(c.group)
              )
                throw new Error("请使用归档或回收站");
            applyWorkspaceChanges(prior, changes);
          } catch (error) {
            throw new ApiError(422, error instanceof Error ? error.message : "工作区变更无效");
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
            const documents: OfficeDocument[] = prior.documents;
            const remaining = new Set(documents.map(doc => doc.id));
            fileCleanup = await markDocumentFiles(user, mutation, originalDocuments.filter(doc => !remaining.has(doc.id)).map(doc => doc.id));
          } else {
            await writeChanges(conn, user, before, after);
            const documents: OfficeDocument[] = prior.documents;
            newOffice = documents.filter(doc => !originalDocumentIds.has(doc.id) && !doc.trash && !doc.demo && usesOfficePreview(doc.type));
          }
          await syncConversationTreeMemory(conn, user, prior);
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
      const code = errorCode(e);
      const issue = e instanceof ApiError ? e : null;
      let status = issue?.status || 500,
        message = issue?.message || "数据库请求失败";
      if (code === "23505") {
        status = 409;
        message = "记录已存在或违反唯一约束";
      } else if (["23503", "23514", "22001", "23502", "22003"].includes(code || "")) {
        status = 422;
        message = "关联对象、字段长度或记录约束不符合设计";
      }
      if (status >= 500)
        console.error("Database request failed", req.method, req.url?.split("?")[0], code || (e instanceof Error ? e.name : "UnknownError"));
      if (!res.destroyed) respond<ApiErrorResponse>(res, status, { error: message, ...(issue?.values ? {values:issue.values} : {}) });
    }
  };
}
