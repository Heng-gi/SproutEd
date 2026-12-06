import type { DatabasePool } from "./database-types.ts";
import { access, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataDirectory, transaction } from "./database.ts";
import {errorCode, validKey} from "./values.ts";
import {officePreviewPath} from "./office-preview.ts";
import {gcCasStore} from "./cas-store.ts";

const originals = path.join(dataDirectory, "files");
const prefix = ".delete-account-";
const pendingName = /^\.delete-account-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const marker = (id: string) => path.join(originals, prefix + id);
const pendingDocuments = /^\.purge-documents-([0-9a-f-]{36})-([0-9a-f-]{36})$/i;

export async function markDocumentFiles(user: string, mutation: string, ids: string[]) {
  if (!ids.length) return null;
  await mkdir(originals, {recursive:true, mode:0o700});
  const name = ".purge-documents-" + user + "-" + mutation;
  await writeFile(path.join(originals, name), JSON.stringify(ids), {mode:0o600});
  return name;
}

export async function finishDocumentFiles(pool: DatabasePool, name: string, user: string) {
  const file = path.join(originals, name);
  try {
    await transaction(pool, async conn => {
      await conn.execute("SELECT user_id FROM users WHERE user_id=? FOR UPDATE", [user]);
      const ids = JSON.parse(await readFile(file, "utf8").catch(error => {
        if (errorCode(error) === "ENOENT") return "[]";
        throw error;
      }));
      for (const id of ids) {
        if (!validKey(id)) continue;
        const [[record]] = await conn.execute("SELECT document_id FROM documents WHERE document_id=? AND uploader_id=?", [user + ":" + id, user]);
        if (!record) {
          const original = path.join(originals, user, id);
          await rm(original, {force:true});
          await rm(officePreviewPath(original), {force:true});
        }
      }
      await rm(file, {force:true});
    });
    void gcCasStore(originals).catch(() => {});
  } catch (error) {
    console.error("Cannot finish document file cleanup", errorCode(error) || (error instanceof Error ? error.name : "UnknownError"));
    setTimeout(() => void finishDocumentFiles(pool, name, user), 60_000).unref();
  }
}

// Called under the user's row lock. Keep originals intact until the database deletion commits.
export async function markAccountFiles(id: string) {
  try {
    await access(path.join(originals, id));
  } catch (error) {
    if (errorCode(error) === "ENOENT") return false;
    throw error;
  }
  await writeFile(marker(id), "", {mode:0o600});
  return true;
}

export async function finishAccountFiles(pool: DatabasePool, id: string) {
  try {
    await transaction(pool, async conn => {
      const [[account]] = await conn.execute("SELECT user_id FROM users WHERE user_id=? FOR UPDATE", [id]);
      // An interrupted transaction may have rolled back. That account keeps all its originals.
      if (!account) await rm(path.join(originals, id), {recursive:true, force:true, maxRetries:3});
      await rm(marker(id), {force:true});
    });
    void gcCasStore(originals).catch(() => {});
    return true;
  } catch (error) {
    console.error("Cannot finish account file cleanup", errorCode(error) || (error instanceof Error ? error.name : "UnknownError"));
    setTimeout(() => void finishAccountFiles(pool, id), 60_000).unref();
    return false;
  }
}

export async function resumeAccountFileCleanup(pool: DatabasePool) {
  let files;
  try {
    files = await readdir(originals, {withFileTypes:true});
  } catch (error) {
    if (errorCode(error) === "ENOENT") return;
    throw error;
  }
  for (const entry of files) {
    const match = entry.isFile() && pendingName.exec(entry.name);
    if (match) await finishAccountFiles(pool, match[1]);
    const purge = entry.isFile() && pendingDocuments.exec(entry.name);
    if (purge) await finishDocumentFiles(pool, entry.name, purge[1]);
  }
}
