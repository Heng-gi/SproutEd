import type { IncomingMessage } from "node:http";
import type { TLSSocket } from "node:tls";
import type { DatabasePool, SqlExecutor } from "./database-types.ts";
import type { JsonObject, SessionIdentity } from "./api-contracts.ts";
import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHmac } from "node:crypto";
import { promisify } from "node:util";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { prepareSeed, project, emptyProjection } from "./records.ts";
import { ApiError, errorCode, requireValue } from "./values.ts";
import { transaction, dataDirectory, writeChanges, removeWorkspace } from "./database.ts";
import { markAccountFiles, finishAccountFiles } from "./account-files.ts";
import { syncConversationTreeMemory } from "./treemem-store.ts";
import { normalizeUsername, isUsername } from "./usernames.ts";

const hash = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;
const dummyHash = "00".repeat(16) + ":" + "00".repeat(64);
const sign = (data: string, key: Buffer) => createHmac("sha256", key).update(data).digest("base64url");

export async function signingKey() {
  const file = path.join(dataDirectory, "session.key");
  try {
    await writeFile(file, randomBytes(32), { mode: 0o600, flag: "wx" });
  } catch (e) {
    if (errorCode(e) !== "EEXIST") throw e;
  }
  return readFile(file);
}

function checkPasswordLength(password: unknown): asserts password is string {
  requireValue(typeof password === "string" && password.length >= 8 && password.length <= 256,
    "Use 8 to 256 characters for your password.");
}
function requiredUsername(value: unknown) {
  const name = normalizeUsername(value);
  requireValue(isUsername(name), "Use 1–32 letters, numbers, dots, hyphens or underscores.");
  return name;
}

function usernameWriteError(err: unknown) {
  return errorCode(err) === "23505" ? new ApiError(409, "This username is already taken.") : err;
}

async function makePasswordHash(password: string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + (await hash(password, salt, 64)).toString("hex");
}
async function matchesPassword(password: string, stored: string) {
  const [salt, key] = stored.split(":");
  const computed = await hash(password, salt, 64);
  return timingSafeEqual(computed, Buffer.from(key, "hex"));
}

export async function sessionUser(pool: DatabasePool, req: IncomingMessage, key: Buffer): Promise<SessionIdentity | null> {
  const token = /(?:^|;\s*)ail_session=([\w.-]+)(?:;|$)/.exec(req.headers.cookie || "")?.[1];
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3 && parts.length !== 4) return null;
  const signature = parts.pop()!;
  // A cookie issued by the email-based release has no version and is valid only at version zero.
  const [id, expires, version = "0"] = parts;
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^\d{1,15}$/.test(expires) || Number(expires) <= Date.now() ||
      !/^\d{1,10}$/.test(version) || !/^[A-Za-z0-9_-]{43}$/.test(signature)) return null;
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(sign(parts.join("."), key)))) return null;
  const [[user]] = await pool.execute<SessionIdentity>(
    "SELECT user_id AS id,username,session_version FROM users WHERE user_id=? AND session_version=?",
    [id, Number(version)]);
  return user || null;
}

export function cookie(req: IncomingMessage, user: SessionIdentity | null, key: Buffer) {
  const token = user && [user.id, Date.now() + 7 * 86400000, user.session_version].join(".");
  return "ail_session=" + (token ? token + "." + sign(token, key) : "") +
    "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" + (user ? 604800 : 0) + ((req.socket as TLSSocket).encrypted ? "; Secure" : "");
}

export async function account(pool: DatabasePool, mode: "login" | "register", body: JsonObject): Promise<SessionIdentity> {
  const password = body.password;
  checkPasswordLength(password);
  if (mode === "login") {
    const raw = body.username ?? body.email;
    const identifier = typeof raw === "string" ? raw.trim() : "";
    const legacyEmail = identifier.includes("@");
    const login = legacyEmail ? identifier.toLowerCase() : normalizeUsername(identifier);
    const field = legacyEmail ? "email" : "username";
    const [[user]] = await pool.execute<SessionIdentity & {password_hash: string}>(
      "SELECT user_id AS id,username,password_hash,session_version FROM users WHERE lower(" + field + ")=lower(?)",
      [login.length <= 254 ? login : ""]);
    const matches = await matchesPassword(password, user?.password_hash || dummyHash);
    if (!user || !matches) throw new ApiError(401, "Incorrect username or password.");
    return { id: user.id, username: user.username, session_version: user.session_version };
  }

  const username = requiredUsername(body.username);
  const id = randomUUID();
  const passwordHash = await makePasswordHash(password);
  const now = Date.now();
  const s = prepareSeed(body.previousWorkspace || undefined, now);
  return transaction(pool, async (conn) => {
    try {
      await conn.execute(
        "INSERT INTO users (user_id,username,password_hash,display_name,workspace_version,preferences) VALUES(?,?,?,?,1,?)",
        [id, username, passwordHash, username, JSON.stringify(s.settings)]);
    } catch (err) {
      throw usernameWriteError(err);
    }
    await writeChanges(conn, id, emptyProjection(), project(s, id, now));
    await syncConversationTreeMemory(conn, id, s);
    return { id, username, session_version: 0 };
  });
}

async function verifyCurrentPassword(conn: SqlExecutor, user: SessionIdentity, currentPassword: unknown) {
  requireValue(typeof currentPassword === "string" && currentPassword.length > 0 && currentPassword.length <= 256,
    "Enter your current password.");
  const [[row]] = await conn.execute<{username: string; display_name: string; password_hash: string; session_version: number}>(
    "SELECT username,display_name,password_hash,session_version FROM users WHERE user_id=? FOR UPDATE", [user.id]);
  if (!row || row.session_version !== user.session_version) throw new ApiError(401, "Please sign in again.");
  if (!await matchesPassword(currentPassword, row.password_hash)) throw new ApiError(422, "Your current password is incorrect.");
  return row;
}

export async function changeUsername(pool: DatabasePool, user: SessionIdentity, { username: requested, previousUsername = user.username, currentPassword }: JsonObject) {
  const username = requiredUsername(requested);
  return transaction(pool, async (conn) => {
    const row = await verifyCurrentPassword(conn, user, currentPassword);
    if (username === row.username) return { username };
    if (previousUsername !== row.username) throw new ApiError(409, "Your username has changed. Reopen this form to edit it.");
    const displayName = row.display_name === row.username ? username : row.display_name;
    try {
      await conn.execute("UPDATE users SET username=?,display_name=? WHERE user_id=?", [username, displayName, user.id]);
    } catch (err) {
      throw usernameWriteError(err);
    }
    return { username };
  });
}

export async function changePassword(pool: DatabasePool, user: SessionIdentity, { currentPassword, newPassword }: JsonObject) {
  checkPasswordLength(newPassword);
  return transaction(pool, async (conn) => {
    await verifyCurrentPassword(conn, user, currentPassword);
    requireValue(currentPassword !== newPassword, "Choose a password different from your current one.");
    const passwordHash = await makePasswordHash(newPassword);
    await conn.execute("UPDATE users SET password_hash=?,session_version=session_version+1 WHERE user_id=?", [passwordHash, user.id]);
    return { ...user, session_version: user.session_version + 1 };
  });
}

export async function deleteAccount(pool: DatabasePool, user: SessionIdentity, {currentPassword, confirmed}: JsonObject) {
  requireValue(confirmed === true, "Confirm that you want to permanently delete this account.");
  const hasFiles = await transaction(pool, async conn => {
    await verifyCurrentPassword(conn, user, currentPassword);
    await removeWorkspace(conn, user.id);
    const pending = await markAccountFiles(user.id);
    await conn.execute("DELETE FROM users WHERE user_id=?", [user.id]);
    return pending;
  });
  return { filesPending: hasFiles && !await finishAccountFiles(pool, user.id) };
}
