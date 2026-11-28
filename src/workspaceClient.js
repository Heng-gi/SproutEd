import { uid } from "./uid.js";
import { applyWorkspaceChanges, workspaceChanges } from "./workspaceChanges.js";
import {documentMime} from "./studyContext.js";

async function request(path, options, user) {
  const headers = new Headers(options.headers);
  if (user) headers.set("X-AILearner-User", user);
  const res = await fetch("/api/" + path, { ...options, headers, credentials: "same-origin", cache: "no-store" });
  if (user && res.status === 401 && typeof window !== "undefined")
    window.dispatchEvent(new CustomEvent("ailearner-session-invalid", {detail:user}));
  return res;
}

export async function api(path, options = {}, user) {
  const res = await request(path, options, user);
  if (!res.headers.get("content-type")?.includes("application/json")) throw new Error("学习助手后端未连接");
  const data = await res.json();
  if (!res.ok) {
    const error = new Error(data.error || "保存失败");
    error.status = res.status;
    error.values = data.values;
    throw error;
  }
  return data;
}
export const jsonOptions = (method, body) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
export async function uploadOriginal(id, file, user, signal) {
  if (file.size > 64 * 1024 * 1024) throw new Error("单份文件最多 64 MB");
  return api("files/" + encodeURIComponent(id), { method: "PUT", body: file, signal }, user);
}
export const discardUpload = (id, user) => api("files/" + encodeURIComponent(id), {method:"DELETE"}, user);
export async function downloadOriginal(doc, user, signal) {
  const response = await request("files/" + encodeURIComponent(doc.id), {signal}, user);
  if (!response.ok) return null;
  return new File([await response.blob()], doc.originalName || doc.name, {
    type: documentMime(doc.type),
  });
}
export async function downloadDocumentPreview(doc, user, signal, onStatus, retry, draft = false) {
  const path = "files/" + encodeURIComponent(doc.id) + "/preview" + (draft ? "?draftType=" + encodeURIComponent(doc.type) : "");
  let method = retry ? "POST" : "GET";
  while (true) {
    const response = await request(path, {method, signal}, user);
    if (response.status === 404) return null;
    if (response.status === 202) {
      const {status} = await response.json();
      onStatus?.(status);
      method = "GET";
      await new Promise(resolve => setTimeout(resolve, 1000));
      signal.throwIfAborted();
      continue;
    }
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || "The document preview could not be loaded.");
    }
    if (!response.headers.get("content-type")?.includes("application/pdf"))
      throw new Error("The document preview could not be loaded.");
    return new File([await response.blob()], (doc.name || "preview") + ".pdf", {type:"application/pdf"});
  }
}

export const foldedHistoryKey = user => "ailearner-folded-history:" + user;

export function clearDeletedAccountCache(user) {
  try { sessionStorage.removeItem("ailearner-pending-" + user); } catch {}
  try { localStorage.removeItem("ailearner-models-" + user); } catch {}
  try { localStorage.removeItem(foldedHistoryKey(user)); } catch {}
}

export class WorkspaceClient {
  constructor(user, snapshot, onStatus) {
    this.user = user;
    this.key = "ailearner-pending-" + user;
    this.onStatus = onStatus;
    this.version = snapshot.version;
    this.queue = JSON.parse(sessionStorage.getItem(this.key) || "[]");
    const ack = this.queue.findIndex((e) => e.mutation === snapshot.lastMutation);
    if (ack >= 0) this.queue.splice(0, ack + 1);
    this.state = snapshot.state;
    const restored = structuredClone(this.state);
    try {
      for (const e of this.queue) applyWorkspaceChanges(restored, e.changes);
      this.state = restored;
    } catch {
      this.failed = new Error("Another tab changed these items. Reload the workspace before trying again.");
      this.failed.status = 409;
      this.onStatus({message:this.failed.message, conflict:true});
    }
    this.ai = snapshot.ai || {config:null, revision:0, keyIds:[]};
    this.state.ai = this.ai.config;
    if (!this.state.ai) {
      try { this.state.ai = JSON.parse(localStorage.getItem("ailearner-models-" + user) || "null"); } catch {}
    }
    this.sentState = this.state;
    this.persist();
  }
  persist() {
    try {
      if (this.queue.length) sessionStorage.setItem(this.key, JSON.stringify(this.queue));
      else sessionStorage.removeItem(this.key);
    } catch {
      this.onStatus({ message: "暂存空间不足，请保持页面打开直到保存完成。" });
    }
  }
  enqueue(next) {
    if (this.discarded) return;
    const previous = this.sentState;
    this.sentState = next;
    const changes = workspaceChanges(this.tail ? this.tailBase : previous, next);
    if (this.tail) {
      if (changes.length) this.tail.changes = changes;
      else {
        this.queue.pop();
        this.tail = null;
        this.tailBase = null;
      }
    } else {
      if (!changes.length) return;
      this.tailBase = previous;
      this.tail = {
        version: this.queue.length ? this.queue.at(-1).version + 1 : this.version,
        mutation: uid(),
        changes,
      };
      this.queue.push(this.tail);
    }
    this.persist();
    if (!this.timer && !this.running && !this.failed) this.timer = setTimeout(() => this.flush(), 60);
  }
  purge(current, entries) {
    if (this.failed) throw this.failed;
    if (this.discarded) throw new Error("Please sign in again.");
    this.enqueue(current);
    const next = structuredClone(this.sentState);
    const changes = [{group:"purge", entries}];
    applyWorkspaceChanges(next, changes);
    this.sentState = next;
    this.tail = null;
    this.tailBase = null;
    this.queue.push({version:this.queue.length ? this.queue.at(-1).version + 1 : this.version, mutation:uid(), changes});
    this.persist();
    void this.flush();
    return next;
  }
  flush() {
    clearTimeout(this.timer);
    this.timer = null;
    if (this.running || this.failed || !this.queue.length) return this.running;
    this.running = this.drain().finally(() => {
      this.running = null;
    });
    return this.running;
  }
  async drain() {
    this.onStatus({ saving: true });
    try {
      while (this.queue.length) {
        const packet = this.queue[0];
        // Keep a sent packet identical if the reply is lost and it needs a retry.
        if (this.tail === packet) {
          this.tail = null;
          this.tailBase = null;
        }
        const result = await api("workspace", jsonOptions("PATCH", packet), this.user);
        if (this.discarded) return;
        this.version = result.version;
        this.queue.shift();
        this.persist();
      }
      this.onStatus({});
    } catch (error) {
      if (this.discarded) return;
      this.failed = error;
      this.onStatus({ message: error.message, conflict: error.status === 409 });
    }
  }
  discardDeletedAccount() {
    this.discarded = true;
    clearTimeout(this.timer);
    this.queue = [];
    this.tail = null;
    this.tailBase = null;
    clearDeletedAccountCache(this.user);
  }
  retry() {
    this.failed = null;
    return this.flush();
  }
  exportPending() {
    const u = URL.createObjectURL(
      new Blob([JSON.stringify(this.sentState, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = u;
    a.download = "AILearner-待保存工作区.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  }
}
