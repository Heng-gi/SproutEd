import { createHash } from "node:crypto";
import { createServer, connect } from "node:net";
import { once } from "node:events";
import { spawn } from "node:child_process";
import path from "node:path";

const data = path.join(process.env.LOCALAPPDATA, "SproutEd");
const key = createHash("sha256").update(data.toLowerCase()).digest("hex").slice(0, 24);
const pipe = "\\\\.\\pipe\\sprouted-" + key;
let url;
function openApp() {
  if (!url || process.argv.includes("--no-browser")) return;
  spawn("explorer.exe", [url], { detached: true, windowsHide: true, stdio: "ignore" })
    .on("error", () => console.log("Open " + url)).unref();
}

// Acquire the per-user lock before opening the single-writer database.
const lock = createServer(socket => {
  socket.end();
  openApp();
});
try {
  lock.listen(pipe);
  await once(lock, "listening");
} catch (error) {
  if (error.code !== "EADDRINUSE") throw error;
  const existing = connect(pipe);
  await once(existing, "connect");
  existing.end();
  console.log("SproutEd is already running.");
  process.exit(0);
}

console.log("Starting SproutEd... First launch may take a minute.");
console.log("Data folder: " + data);
Object.assign(process.env, {
  AILEARNER_DATA_DIR: data, SPROUTED_EMBEDDED: "1",
  POSTGRES_URL: "", HOST: "127.0.0.1", PORT: "8176",
});
const { server } = await import("../../server/start.ts");
if (!server.listening) {
  try { await once(server, "listening"); }
  catch (error) {
    if (error.code !== "EADDRINUSE") throw error;
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
  }
}
url = "http://127.0.0.1:" + server.address().port + "/";
console.log("Ready: " + url + "  |  Press Enter to stop SproutEd.");
openApp();
server.once("close", () => {
  process.stdin.pause();
  lock.close();
});
process.stdin.once("data", () => process.emit("SIGINT"));
