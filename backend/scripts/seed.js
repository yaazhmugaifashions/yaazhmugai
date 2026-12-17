/* npm run seed: load the sample catalogue into an empty database */

import { connect, disconnect, migrate } from "../src/db.js";
import { seed } from "../src/seed.js";

try {
  await connect();
  await migrate();
  console.log(await seed() ? "Sample categories, products and coupons added." : "Nothing added: the store already has categories.");
} catch (e) {
  console.error("Seeding stopped:", e.message);
  process.exitCode = 1;
} finally { await disconnect(); }
