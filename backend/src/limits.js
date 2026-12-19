/* Counting tries, so passwords, codes and order numbers can't be guessed and nobody's inbox can be
   flooded. The counts are in the database: they survive a restart and hold for every copy of the
   backend. A try is always counted before it is looked at, so sending many at once doesn't help.
   An email without an account is counted the same way, so a limit doesn't reveal who has one. */

import { ipKeyGenerator } from "express-rate-limit";
import { config } from "./config.js";
import { query } from "./db.js";
import { hashToken } from "./auth.js";
import { HttpError } from "./http.js";

export const limits = { on: !config.test }; // most tests send far more than a person would

const keyOf = (name, who) => hashToken(`${name}:${who}`);

/* The visitor's address. For IPv6 it is their whole network, since one home has countless addresses. */
let warned = false;
export function ipOf(req) {
  if (config.production && !warned && req.headers["x-vercel-id"] && !(config.trustProxy >= 2)) {
    warned = true;
    console.warn("Visitors are coming through Vercel, so they all share one limit on tries. Set API_URL in Vercel (see the README), or TRUST_PROXY=2 here.");
  }
  return ipKeyGenerator(req.ip || "unknown");
}

const waitText = seconds => { const n = Math.max(1, Math.ceil(seconds / 60)); return `Please wait ${n} minute${n === 1 ? "" : "s"}`; };
const tooMany = (what, seconds, then = "and try again.") => new HttpError(429, `${what} ${waitText(seconds)} ${then}`, { code: "limit", retryAfter: Math.max(1, Math.ceil(seconds)) });

/* At most max in so many minutes */
export async function allow(name, who, max, minutes, what = "Too many tries.") {
  if (!limits.on) return;
  const [a] = await query(
    `insert into attempts as a (key, hits, expires_at) values ($1, 1, now() + make_interval(mins => $2::int))
     on conflict (key) do update set hits = case when a.expires_at <= now() then 1 else a.hits + 1 end,
       expires_at = case when a.expires_at <= now() then excluded.expires_at else a.expires_at end
     returning hits, extract(epoch from expires_at - now())::float as wait`, [keyOf(name, who), minutes]);
  if (a.hits > max) throw tooMany(what, a.wait);
}
/* For tries that only count when they fail */
export const giveBack = async (name, who) => { if (limits.on) await query("update attempts set hits = greatest(0, hits - 1) where key = $1", [keyOf(name, who)]); };

/* Wrong passwords: after the first few (free) there is a wait of 1 minute, and it doubles each time up
   to the longest (cap). Forgotten after a day without a try, or once the right password is given. */
async function strike(name, who, { free, cap }, then) {
  if (!limits.on) return;
  const key = keyOf(name, who);
  const [counted] = await query(
    `insert into attempts as a (key, hits, expires_at) values ($1, 1, now() + interval '1 day')
     on conflict (key) do update set hits = case when a.expires_at <= now() then 1 else a.hits + 1 end, expires_at = excluded.expires_at,
       locked_until = case when a.expires_at > now() and a.hits + 1 >= $2::int then now() + make_interval(mins => least($3::int, power(2, least(a.hits + 1 - $2::int, 20))::int)) end
     where a.locked_until is null or a.locked_until <= now()
     returning key`, [key, free, cap]);
  if (counted) return;
  const [a] = await query("select extract(epoch from locked_until - now())::float as wait from attempts where key = $1", [key]);
  throw tooMany("Too many wrong passwords.", a?.wait || 1, then);
}
const forget = (...keys) => query("delete from attempts where key = any($1::text[])", [keys]);

/* Signing in is limited for each visitor, for each account from one visitor, and, more loosely, for
   each account from everywhere, so guesses spread over many addresses are slowed down too. */
const HERE = { free: 5, cap: 60 }, ANYWHERE = { free: 20, cap: 15 }, OR_RESET = "and try again, or use Forgot password.";
export async function beforeLogin(email, ip) {
  await allow("login-ip", ip, 40, 60, "Too many wrong passwords.");
  await strike("login-here", `${email}|${ip}`, HERE, OR_RESET);
  await strike("login", email, ANYWHERE, OR_RESET);
}
/* The right password was given, or a new one was set from the email */
export async function afterLogin(email, ip, { signedIn = true } = {}) {
  if (!limits.on) return;
  await forget(keyOf("login-here", `${email}|${ip}`), keyOf("login", email));
  if (signedIn) await giveBack("login-ip", ip);
}
export const beforePasswordChange = userId => strike("password", userId, HERE);
export const afterPasswordChange = async userId => { if (limits.on) await forget(keyOf("password", userId)); };

export const clearOldAttempts = () => query("delete from attempts where expires_at < now()");
