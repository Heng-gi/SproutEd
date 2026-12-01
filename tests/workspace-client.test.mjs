import test from "node:test";
import assert from "node:assert/strict";
import { uid } from "../src/uid.js";
import { WorkspaceClient } from "../src/workspaceClient.js";

class TestStorage extends Map {
  getItem(key) {
    return this.get(key) ?? null;
  }
  setItem(key, value) {
    this.set(key, value);
  }
  removeItem(key) {
    this.delete(key);
  }
}

test("scroll updates coalesce and an unacknowledged write is retried intact", async (t) => {
  Object.defineProperty(globalThis, "sessionStorage", { value: new TestStorage(), configurable: true });
  Object.defineProperty(globalThis, "localStorage", { value: new TestStorage(), configurable: true });
  const fetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = fetch;
    delete globalThis.sessionStorage;
    delete globalThis.localStorage;
  });
  const original = { documents: [{ id: "doc", page: 1 }] };
  const stateAt = (page) => ({ documents: [{ id: "doc", page }] });
  const responses = [],
    packets = [];
  globalThis.fetch = async (_, options) => {
    packets.push(JSON.parse(options.body));
    const next = Promise.withResolvers();
    responses.push(next);
    return next.promise;
  };
  const respond = (position, version) => responses[position].resolve(Response.json({ version }));
  const client = new WorkspaceClient("student", { version: 1, state: original }, () => {});
  client.enqueue(stateAt(2));
  client.enqueue(stateAt(3));
  const first = client.flush();
  assert.equal(client.flush(), first);
  assert.equal(packets.length, 1);
  assert.equal(packets[0].changes[0].set.page, 3);
  client.enqueue(stateAt(4));
  responses[0].reject(new TypeError("response lost"));
  await first;
  client.enqueue(stateAt(5));
  assert.equal(client.queue.length, 2);
  const retry = client.retry();
  assert.deepEqual(packets[1], packets[0]);
  respond(1, 2);
  await new Promise((ok) => setImmediate(ok));
  assert.equal(packets.length, 3);
  assert.equal(packets[2].version, 2);
  assert.equal(packets[2].changes[0].set.page, 5);
  // Reload after the database committed the retry but before the next response reached the tab.
  const restored = new WorkspaceClient(
    "student",
    { version: 3, lastMutation: packets[2].mutation, state: stateAt(5) },
    () => {},
  );
  assert.equal(restored.queue.length, 0);
  respond(2, 3);
  await retry;
  assert.equal(client.queue.length, 0);
  assert.equal(sessionStorage.getItem(client.key), null);
});

test("local network browsers can create workspace ids without crypto.randomUUID", (t) => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  const browserCrypto = globalThis.crypto;
  Object.defineProperty(globalThis, "crypto", {configurable:true,
    value:{getRandomValues:bytes => browserCrypto.getRandomValues(bytes)}});
  t.after(() => Object.defineProperty(globalThis, "crypto", descriptor));
  const id = uid();
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(uid(), id);
});

test("deleting the current account drops only its local changes, even during a save", async (t) => {
  Object.defineProperty(globalThis, "sessionStorage", {value:new TestStorage(), configurable:true});
  Object.defineProperty(globalThis, "localStorage", {value:new TestStorage(), configurable:true});
  const previousFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = previousFetch;
    delete globalThis.sessionStorage;
    delete globalThis.localStorage;
  });
  const pending = Promise.withResolvers();
  globalThis.fetch = () => pending.promise;
  const client = new WorkspaceClient("deleted", {version:1, state:{documents:[]}}, () => {});
  localStorage.setItem("ailearner-models-other", "keep");
  localStorage.setItem("ailearner-folded-history:deleted", '["thread:one"]');
  localStorage.setItem("ailearner-folded-history:other", "keep");
  sessionStorage.setItem("ailearner-pending-other", "keep");
  client.enqueue({documents:[{id:"doc"}], ai:{models:[]}});
  const save = client.flush();
  client.discardDeletedAccount();
  pending.resolve(Response.json({version:2}));
  await save;
  client.enqueue({documents:[{id:"late"}], ai:{}});
  assert.equal(sessionStorage.getItem(client.key), null);
  assert.equal(localStorage.getItem("ailearner-models-deleted"), null);
  assert.equal(localStorage.getItem("ailearner-folded-history:deleted"), null);
  assert.equal(localStorage.getItem("ailearner-folded-history:other"), "keep");
  assert.deepEqual(client.queue, []);
  assert.equal(localStorage.getItem("ailearner-models-other"), "keep");
  assert.equal(sessionStorage.getItem("ailearner-pending-other"), "keep");
});
