import { createReadStream } from "node:fs";
import { mkdir, stat, unlink, open } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import { randomUUID, createHash } from "node:crypto";
import path from "node:path";
import { dataDirectory, transaction } from "./connection.ts";
import { ApiError, errorCode, validKey, requireValue } from "./values.ts";
import { officePreview, officePreviewPath, usesOfficePreview } from "./office-preview.ts";
import { commitFileToCas } from "./cas-store.ts";
import { respond } from "./http-json.ts";
import type { PreviewOptions, PreviewResponse, SessionIdentity } from "./api-contracts.ts";
import type { DatabaseConnection, DatabasePool } from "./database-types.ts";

// Creating or publishing an original must not race deletion. No database lock is held during transfer.
function withActiveUpload<Result>(pool: DatabasePool, identity: SessionIdentity, work: (conn: DatabaseConnection) => Promise<Result>) {
  return transaction(pool, async conn => {
    const [[account]] = await conn.execute(
      "SELECT user_id FROM users WHERE user_id=? AND session_version=? FOR SHARE",
      [identity.id, identity.session_version]);
    if (!account) throw new ApiError(401, "Please sign in again.");
    return work(conn);
  });
}
export function previewForDocument(pool: DatabasePool, user: string, id: string, type: string | null, options: PreviewOptions, identity?: SessionIdentity) {
  const file = path.join(dataDirectory, "files", user, id);
  if (!type) throw new ApiError(415, "This format does not use an Office preview.");
  return officePreview(file, type, (work: () => Promise<void>) => transaction(pool, async conn => {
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

export async function fileRequest(pool: DatabasePool, req: IncomingMessage, res: ServerResponse, identity: SessionIdentity, id: string, preview = false, draftType: string | null = null) {
  requireValue(validKey(id), "文件编号无效");
  const user = identity.id;
  const dir = path.join(dataDirectory, "files", user),
    file = path.join(dir, id);
  const findDocument = async (conn = pool) => {
    const [[doc]] = await conn.execute<{file_type: string; generated_text:boolean; unavailable: boolean | number}>(
      "SELECT d.file_type, (d.ui_meta->>'generatedText' = 'true') AS generated_text, (d.deleted_at IS NOT NULL OR c.deleted_at IS NOT NULL) AS unavailable FROM documents d JOIN folders f ON d.folder_id=f.folder_id JOIN courses c ON f.course_id=c.course_id WHERE d.document_id=? AND c.owner_id=?",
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
      await unlink(file).catch(error => { if (errorCode(error) !== "ENOENT") throw error; });
      await unlink(officePreviewPath(file)).catch(error => { if (error.code !== "ENOENT") throw error; });
    });
    return respond(res, 200, {ok:true});
  }
  if (preview ? !["GET", "POST"].includes(req.method || "") : req.method === "POST") throw new ApiError(405, "请求方法无效");
  if (req.method === "GET" || preview) {
    const doc = await findDocument();
    if (doc?.unavailable || (!doc && !(preview && usesOfficePreview(draftType) && await stat(file).then(() => true, () => false))))
      throw new ApiError(404, "The original document file is missing.");
    if (!preview && doc?.generated_text && doc.file_type === "TXT") {
      const [chunks]=await pool.execute<{content:string}>("SELECT content FROM document_chunks WHERE document_id=? ORDER BY chunk_index",[user+":"+id]);
      res.writeHead(200,{"Content-Type":"text/plain; charset=utf-8","Content-Disposition":"attachment","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"});
      res.end(chunks.map(chunk=>chunk.content).join(""));
      return;
    }
    const previewResult = preview ? await previewForDocument(pool, user, id, doc?.file_type || draftType,
      {retry:req.method === "POST"}, doc ? undefined : identity) : {file};
    if (previewResult.status === "queued" || previewResult.status === "converting") return respond<PreviewResponse>(res, 202, {status:previewResult.status});
    const result = previewResult.file;
    const info = result ? await stat(result).catch(() => null) : null;
    if (!result || !info) throw new ApiError(404, "The original document file is missing.");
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
  let handle: FileHandle | undefined;
  try {
    const existing = await withActiveUpload(pool, identity, async conn => {
      const [[record]] = await conn.execute("SELECT document_id,deleted_at FROM documents WHERE document_id=? AND uploader_id=?", [user + ":" + id, user]);
      if (record?.deleted_at) throw new ApiError(409, "请先从回收站恢复文档");
      await mkdir(dir, { recursive: true, mode: 0o700 });
      handle = await open(tmp, "wx", 0o600);
      return Boolean(record);
    });
    if (!handle) throw new Error("Upload file was not opened");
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
    await handle.close();
    handle = undefined;
    const digest = incoming.digest("hex");
    const filesRoot = path.join(dataDirectory, "files");
    await withActiveUpload(pool, identity, async conn => {
      if (existing) {
        const [[record]] = await conn.execute("SELECT document_id FROM documents WHERE document_id=? AND uploader_id=? AND deleted_at IS NULL", [user + ":" + id, user]);
        if (!record) throw new ApiError(409, "文档已移除");
      }
      try {
        await commitFileToCas(filesRoot, tmp, file, digest, bytes);
      } catch (e) {
        if (errorCode(e) !== "EEXIST") throw e;
        throw new ApiError(409, "这个编号已保存了另一份文件");
      }
    });
    respond(res, 200, { bytes });
  } finally {
    await handle?.close();
    await unlink(tmp).catch(() => {});
  }
}
