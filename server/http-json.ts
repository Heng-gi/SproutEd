import type { IncomingMessage, ServerResponse } from "node:http";
import type { JsonObject } from "./api-contracts.ts";
import { ApiError } from "./values.ts";

export function respond<Data extends object>(res: ServerResponse, status: number, data: Data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(data));
}
export async function json(req: IncomingMessage, limit = 16 * 1024 * 1024): Promise<JsonObject> {
  if (!req.headers["content-type"]?.startsWith("application/json")) throw new ApiError(415, "请求需要 JSON 格式");
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const value of req) {
    const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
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
