/* Passwords, sessions and access checks */

import crypto from "node:crypto";
import { promisify } from "node:util";
import { config } from "./config.js";
import { query } from "./db.js";
import { HttpError, readCookie } from "./http.js";

const scrypt = promisify(crypto.scrypt);
const COOKIE = "ym_session";
const SESSION_DAYS = 30;

export const newToken = () => crypto.randomBytes(32).toString("base64url");
export const hashToken = t => crypto.createHash("sha256").update(t).digest("hex");
export function sameText(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString("hex")}:${(await scrypt(pw, salt, 64, SCRYPT)).toString("hex")}`;
}
const NO_USER = `${"0".repeat(32)}:${"0".repeat(128)}`;
export async function checkPassword(pw, stored) {
  // unknown emails do the same work, so response time doesn't reveal who has an account
  const [salt, hash] = (stored || NO_USER).split(":");
  const got = await scrypt(pw, Buffer.from(salt, "hex"), 64, SCRYPT);
  return crypto.timingSafeEqual(got, Buffer.from(hash, "hex")) && !!stored;
}

const cookieOptions = () => ({ httpOnly: true, sameSite: "lax", secure: config.production, path: "/" });

export async function startSession(res, userId) {
  const token = newToken();
  await query("delete from sessions where expires_at < now()");
  await query(`insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '${SESSION_DAYS} days')`, [hashToken(token), userId]);
  res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: SESSION_DAYS * 86400000 });
}
export async function endSession(req, res) {
  const token = readCookie(req, COOKIE);
  if (token) await query("delete from sessions where token_hash = $1", [hashToken(token)]);
  res.clearCookie(COOKIE, cookieOptions());
}

/* Puts the signed-in user, or null, on req.user */
export async function loadUser(req, res, next) {
  const token = readCookie(req, COOKIE);
  req.user = null;
  if (token) {
    const [u] = await query(
      `select u.id, u.email, u.name, u.phone, u.dob::text as dob, u.role, u.created_at as joined, u.email_verified_at is not null as verified
       from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()`, [hashToken(token)]);
    req.user = u || null;
  }
  next();
}
export function requireUser(req, res, next) {
  if (!req.user) throw new HttpError(401, "Please sign in first");
  next();
}
export function requireAdmin(req, res, next) {
  if (!req.user) throw new HttpError(401, "Please sign in first");
  if (req.user.role !== "admin") throw new HttpError(403, "This account doesn't have admin access");
  next();
}
export const publicUser = u => u && { email: u.email, name: u.name, phone: u.phone, dob: u.dob || "", joined: u.joined, verified: u.verified, isAdmin: u.role === "admin" };

/* Create the admin, or reset the password of an existing account and make it admin */
export async function saveAdmin(email, password) {
  await query(
    `insert into users (email, password_hash, name, role, email_verified_at) values ($1, $2, 'Store admin', 'admin', now())
     on conflict (email) do update set password_hash = excluded.password_hash, role = 'admin', email_verified_at = coalesce(users.email_verified_at, now())`,
    [email.toLowerCase(), await hashPassword(password)]);
  await query("delete from sessions where user_id = (select id from users where email = $1)", [email.toLowerCase()]);
}
