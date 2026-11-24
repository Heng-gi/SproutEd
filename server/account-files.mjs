import { access, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataDirectory, transaction } from "./database.mjs";

const originals = path.join(dataDirectory, "files");
const prefix = ".delete-account-";
const pendingName = /^\.delete-account-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const marker = id => path.join(originals, prefix + id);

// Called under the user's row lock. Keep originals intact until the MySQL deletion commits.
export async function markAccountFiles(id) {
  try {
    await access(path.join(originals, id));
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
  await writeFile(marker(id), "", {mode:0o600});
  return true;
}

export async function finishAccountFiles(pool, id) {
  try {
    await transaction(pool, async conn => {
      const [[account]] = await conn.execute("SELECT user_id FROM users WHERE user_id=? FOR UPDATE", [id]);
      // An interrupted transaction may have rolled back. That account keeps all its originals.
      if (!account) await rm(path.join(originals, id), {recursive:true, force:true, maxRetries:3});
      await rm(marker(id), {force:true});
    });
    return true;
  } catch (error) {
    console.error("Cannot finish account file cleanup", error.code || error.name);
    setTimeout(() => void finishAccountFiles(pool, id), 60_000).unref();
    return false;
  }
}

export async function resumeAccountFileCleanup(pool) {
  let files;
  try {
    files = await readdir(originals, {withFileTypes:true});
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  for (const entry of files) {
    const match = entry.isFile() && pendingName.exec(entry.name);
    if (match) await finishAccountFiles(pool, match[1]);
  }
}
