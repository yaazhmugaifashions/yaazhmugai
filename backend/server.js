import net from "node:net";
import { config, live, paymentMode, productionProblems } from "./src/config.js";
import { connect, disconnect, migrate, query } from "./src/db.js";
import { createApp } from "./src/app.js";
import { saveAdmin } from "./src/auth.js";
import { seed } from "./src/seed.js";
import { startJobs } from "./src/jobs.js";

const problems = productionProblems();
if (problems.length) {
  console.error("\n  Not starting, because NODE_ENV is production and:\n" + problems.map(p => "   - " + p).join("\n") + "\n  Fix these in backend/.env.\n");
  process.exit(1);
}

// Check the port before opening the local database, which only one program may use at a time
if (!live.db) await new Promise(resolve => {
  const probe = net.createServer().once("error", err => {
    console.error(err.code === "EADDRINUSE" ? `\n  Port ${config.port} is already in use. Is the backend already running?\n` : err);
    process.exit(1);
  }).listen(config.port, () => probe.close(resolve));
});

try {
  await connect();
  if (live.db) {
    const [ready] = await query("select to_regclass('public.settings')::text as t");
    if (!ready.t) throw new Error("The database has no tables yet. Run: npm run setup");
    // the code and the tables always move together
    const ran = await migrate();
    if (ran.length) console.log(`\n  Database updated: ${ran.join(", ")}`);
  } else {
    // the local test database sets itself up
    await migrate();
    await seed();
    const [admin] = await query("select 1 from users where role = 'admin'");
    if (!admin) await saveAdmin(config.admin.email, config.admin.password);
  }
} catch (e) {
  console.error("\n  Could not open the database:", e.message, "\n");
  process.exit(1);
}

const server = createApp().listen(config.port, err => {
  if (err) {
    console.error(err.code === "EADDRINUSE" ? `\n  Port ${config.port} is already in use. Change PORT in backend/.env.\n` : err);
    process.exit(1);
  }
  const line = (what, ok, yes, no) => `  ${what.padEnd(10)}${ok ? yes : no}`;
  console.log(["", `  Backend is running on port ${config.port}`, "",
    line("Store", true, config.siteUrl),
    line("Database", live.db, "Supabase", "local test database"), line("Photos", live.storage, "Supabase Storage", "local folder"),
    line("Payment", live.razorpay, "Razorpay", paymentMode === "test" ? "simulated" : "cash on delivery only"), line("Email", live.mail, config.smtp.host, "printed here"), "",
  ].join("\n"));
});

const stopJobs = startJobs();

let closing = false;
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {
  if (closing) return;
  closing = true;
  const jobs = stopJobs(); // a payment or refund being written down is finished first
  setTimeout(() => process.exit(0), 20000).unref();
  server.close(async () => { await jobs; await disconnect(); process.exit(0); });
  server.closeAllConnections();
});
