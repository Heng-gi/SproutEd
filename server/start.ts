import http from "node:http";
import path from "node:path";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { connectDatabase, root } from "./database.ts";
import { createApi } from "./api.ts";
const pool = await connectDatabase(),
  api = await createApi(pool);
const base = path.join(root, "dist/client");
// The same build serves as an offline prototype on static hosts.
const connectedIndex = (await readFile(path.join(base, "index.html"), "utf8")).replace(" data-offline-demo", "");
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".gz": "application/gzip",
  ".wasm": "application/wasm",
};
export const server = http.createServer(async (req, res) => {
  const url = req.url || "/";
  if (url.startsWith("/api/")) return api(req, res);
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    res.end();
    return;
  }
  try {
    const pathname = decodeURIComponent(new URL(url, "http://localhost").pathname);
    const file = path.resolve(base, "." + (pathname === "/" ? "/index.html" : pathname));
    if (!file.startsWith(base + path.sep) || !(await stat(file)).isFile()) throw new Error();
    res.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (req.method === "HEAD") res.end();
    else if (file === path.join(base, "index.html")) {
      res.setHeader("Cache-Control", "no-cache");
      res.end(connectedIndex);
    } else
      createReadStream(file)
        .on("error", () => res.destroy())
        .pipe(res);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
});
const port = Number(process.env.PORT || 4175),
  host = process.env.HOST || "127.0.0.1";
server.listen(port, host, () => {
  const address = server.address();
  if (address && typeof address !== "string") console.log("SproutEd http://" + host + ":" + address.port);
});
for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, () => server.close(() => pool.end()));
