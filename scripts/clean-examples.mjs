import { connectDatabase } from "../server/database.mjs";
import { cleanAccountExamples } from "../server/example-cleanup.mjs";

const args = process.argv.slice(2);
if (args.length > 1 || (args.length && !["--dry-run", "--apply"].includes(args[0])))
  throw new Error("Use --dry-run to preview the changes or --apply to save them.");
const apply = args[0] === "--apply";
const pool = await connectDatabase();
try {
  const [users] = await pool.query("SELECT user_id,username FROM users ORDER BY username");
  for (const {user_id, username} of users) {
    const changes = await cleanAccountExamples(pool, user_id, apply);
    console.log(username, changes.length ? changes.join(", ") : "—");
  }
} finally {
  await pool.end();
}
