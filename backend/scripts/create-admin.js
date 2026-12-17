/* npm run admin: create the admin in .env, or reset their password to the one in .env */

import { config, live } from "../src/config.js";
import { connect, disconnect, migrate } from "../src/db.js";
import { saveAdmin } from "../src/auth.js";

const { email, password, passwordIsDummy } = config.admin;
if (!email || !password || (live.db && (passwordIsDummy || password.length < 10))) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (10 characters or more) in backend/.env first.");
  process.exit(1);
}
try {
  await connect();
  await migrate();
  await saveAdmin(email, password);
  console.log(`${email} can now sign in at ${config.siteUrl}/admin with the password from .env`);
} catch (e) {
  console.error("Stopped:", e.message);
  process.exitCode = 1;
} finally { await disconnect(); }
