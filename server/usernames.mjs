const columnType = "VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci";

export function normalizeUsername(value) {
  return typeof value === "string" ? value.normalize("NFKC").trim() : "";
}

export const isUsername = (name) => /^[\p{L}\p{N}._-]{1,32}$/u.test(name);

function legacyName(email, number) {
  const prefix = normalizeUsername((email || "").split("@")[0]).replace(/[^\p{L}\p{N}._-]+/gu, "_") || "user";
  const suffix = number === 1 ? "" : "_" + number;
  return [...prefix].slice(0, 32 - suffix.length).join("") + suffix;
}

// Called under the database initialization lock. Each step can resume after interruption.
export async function migrateUsernames(conn) {
  const [columns] = await conn.query("SHOW COLUMNS FROM users");
  const byName = new Map(columns.map((col) => [col.Field, col]));
  const username = byName.get("username");
  const changes = [];
  if (!username) changes.push("ADD COLUMN username " + columnType + " NULL UNIQUE AFTER user_id");
  if (byName.get("email")?.Null === "NO") changes.push("MODIFY COLUMN email VARCHAR(254) NULL");
  if (!byName.has("session_version")) changes.push("ADD COLUMN session_version INT UNSIGNED NOT NULL DEFAULT 0");
  if (changes.length) await conn.query("ALTER TABLE users " + changes.join(", "));
  if (username?.Null === "NO") return;

  const [accounts] = await conn.query("SELECT user_id,email FROM users WHERE username IS NULL ORDER BY created_at,user_id");
  const nextNumber = new Map();
  for (const user of accounts) {
    const base = legacyName(user.email, 1);
    let number = nextNumber.get(base) || 1;
    for (;;) {
      const candidate = legacyName(user.email, number++);
      try {
        await conn.execute("UPDATE users SET username=?, updated_at=updated_at WHERE user_id=? AND username IS NULL",
          [candidate, user.user_id]);
        nextNumber.set(base, number);
        break;
      } catch (err) {
        if (err.code !== "ER_DUP_ENTRY") throw err;
      }
    }
  }
  await conn.query("ALTER TABLE users MODIFY COLUMN username " + columnType + " NOT NULL");
}
