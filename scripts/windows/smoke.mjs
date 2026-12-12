import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const cwd = path.resolve(process.argv[2]);
const profile = await mkdtemp(path.join(tmpdir(), "sprouted-test-"));
const credentials = { username: "ziptest", password: randomUUID() };
function start() {
  return spawn(path.join(cwd, "app/node.exe"), ["app/scripts/windows/launch.mjs", "--no-browser"], {
    cwd, env: { ...process.env, LOCALAPPDATA: profile },
    stdio: ["pipe", "pipe", "inherit"], windowsHide: true, timeout: 120000,
  });
}
for (const operation of ["register", "login"]) {
  const app = start();
  const exit = once(app, "exit");
  try {
    let address;
    for await (const line of app.stdout) {
      console.log(line.toString().trim());
      address = line.toString().match(/Ready: (http:\/\/127\.0\.0\.1:\d+\/)/)?.[1];
      if (address) break;
    }
    assert.ok(address);
    const page = await fetch(address);
    assert.equal(page.status, 200);
    assert.doesNotMatch(await page.text(), /data-offline-demo/);
    const response = await fetch(address + "api/" + operation, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(credentials),
    });
    assert.ok(response.ok, operation + " " + response.status);
    assert.ok(response.headers.get("set-cookie"));
    const duplicate = start();
    const closed = once(duplicate, "exit");
    let message = "";
    for await (const line of duplicate.stdout) message += line;
    assert.match(message, /already running/);
    assert.equal((await closed)[0], 0);
    console.log(operation + " and single-instance check passed");
  } finally {
    if (app.exitCode === null) app.stdin.end("\n");
    assert.equal((await exit)[0], 0);
  }
}
