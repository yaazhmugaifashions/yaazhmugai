/* npm run setup: create the tables, the photo bucket and the admin account. Safe to run again. */

import { config, live } from "../src/config.js";
import { connect, disconnect, migrate, query } from "../src/db.js";
import { ensureBucket } from "../src/storage.js";
import { saveAdmin } from "../src/auth.js";

try {
  console.log(live.db ? "Database: Supabase" : "Database: local test database (DATABASE_URL still has its dummy value)");
  await connect();
  const ran = await migrate();
  console.log(ran.length ? `  Applied ${ran.join(", ")}` : "  Already up to date");

  if (live.storage) console.log(`Photo bucket "${config.storage.bucket}": ${await ensureBucket()}`);
  else console.log("Photo bucket: skipped (Supabase keys still have their dummy values)");

  const { email, password, passwordIsDummy } = config.admin;
  const [existing] = await query("select 1 from users where role = 'admin' limit 1");
  if (existing) console.log("Admin account: already there (use `npm run admin` to reset its password)");
  else if (live.db && (passwordIsDummy || password.length < 10)) console.log("Admin account: NOT created. Set ADMIN_PASSWORD in .env to at least 10 characters, then run this again.");
  else { await saveAdmin(email, password); console.log(`Admin account: created for ${email}`); }
  console.log("\nDone. To load the sample products, run: npm run seed\n");
} catch (e) {
  console.error("\nSetup stopped:", e.message, "\n");
  process.exitCode = 1;
} finally { await disconnect(); }
