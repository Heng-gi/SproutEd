import { uid } from "./uid.js";
import { applyWorkspaceChanges, workspaceChanges } from "./workspaceChanges.js";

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
    throw error;
  }
  return data;
}
export const jsonOptions = (method, body) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
export async function uploadOriginal(id, file, user) {
  if (file.size > 64 * 1024 * 1024) throw new Error("单份文件最多 64 MB");
  return api("files/" + encodeURIComponent(id), { method: "PUT", body: file }, user);
}
export async function downloadOriginal(doc, user) {
  const response = await request("files/" + encodeURIComponent(doc.id), {}, user);
  if (!response.ok) return null;
  return new File([await response.blob()], doc.originalName || doc.name, {
    type: doc.type === "PDF" ? "application/pdf" : "",
  });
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
    for (const e of this.queue) applyWorkspaceChanges(this.state, e.changes);
    this.state.ai = JSON.parse(localStorage.getItem("ailearner-models-" + user) || "null") || undefined;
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
    if (this.sentState.ai !== next.ai) {
      try {
        localStorage.setItem("ailearner-models-" + this.user, JSON.stringify(next.ai ?? null));
      } catch {}
    }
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
