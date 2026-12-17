/* npm start: run the backend (5000), then the frontend (3000), in one terminal.
   npm run dev does the same and restarts the backend when its code changes. */

const { spawn } = require("node:child_process");
const { parseEnv } = require("node:util");
const fs = require("node:fs");
const path = require("node:path");

const watch = process.argv[2] === "dev";
let port = 5000;
try { port = Number(parseEnv(fs.readFileSync(path.join(__dirname, "backend/.env"), "utf8")).PORT) || port; } catch { /* no .env: use the default */ }
const backendUrl = `http://localhost:${port}`;

const running = [];
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const p of running) p.kill();
}
function run(folder, args, env) {
  const p = spawn(process.execPath, args, { cwd: path.join(__dirname, folder), stdio: "inherit", env: { ...process.env, ...env } });
  running.push(p);
  p.on("exit", code => stop(code ?? 0)); // one is no use without the other
}
// Ctrl+C reaches all three; this only stops us leaving before they have closed
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => setTimeout(stop, 3000, 0).unref());

run("backend", [...(watch ? ["--watch"] : []), "server.js"], { PORT: String(port) });

(async () => {
  while (!stopping) {
    if (await fetch(backendUrl + "/api/health").then(r => r.ok, () => false)) break;
    await new Promise(r => setTimeout(r, 300));
  }
  if (!stopping) run("frontend", ["server.js"], { PORT: process.env.PORT || "3000", BACKEND_URL: backendUrl });
})();
