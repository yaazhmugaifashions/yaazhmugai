/* Errors, validation and cookies */

import crypto from "node:crypto";
import { config } from "./config.js";

export class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}
export const bad = (message, extra) => new HttpError(400, message, extra);
export const notFound = (what = "That") => new HttpError(404, `${what} could not be found`);
export const conflict = (message, extra) => new HttpError(409, message, extra);

/* Check a request body against a zod schema; returns the cleaned data */
export function check(schema, data) {
  const r = schema.safeParse(data ?? {});
  if (r.success) return r.data;
  const fields = {};
  for (const i of r.error.issues) fields[i.path.join(".") || "form"] ??= i.message;
  const [field, message] = Object.entries(fields)[0];
  // our own messages read well alone; zod's built-in ones need the field's name
  throw bad(message === "Required" || /^(Invalid|Too|Unrecognized)/.test(message) ? `Please check the ${field.split(".").pop()} field` : message, { fields });
}

export function readCookie(req, name) {
  for (const part of (req.headers.cookie || "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}

/* Refuse writes sent by other websites on a signed-in visitor's behalf. The shop's own address
   counts even when the request was passed on by another host, such as Vercel. */
const SHOP = config.siteUrl.replace(/^https?:\/\//i, "").toLowerCase();
export function sameOrigin(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin) {
    let host = null;
    try { host = new URL(origin).host; } catch { /* "null" or malformed */ }
    if (!host || ![req.headers.host, SHOP].includes(host)) throw new HttpError(403, "Request blocked");
  }
  next();
}

/* When the shop is on another host (Vercel), its pages call this server directly at its own address.
   Browsers only allow that if we say so. Only the shop itself may, and with its sign-in cookie. */
export function shopMayCall(req, res, next) {
  res.vary("Origin");
  if (req.headers.origin !== config.siteUrl.toLowerCase()) return next();
  res.set({ "Access-Control-Allow-Origin": req.headers.origin, "Access-Control-Allow-Credentials": "true" });
  if (req.method !== "OPTIONS") return next();
  // the browser asks before most calls; it may remember the answer for two hours
  res.set({ "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE", "Access-Control-Allow-Headers": "Content-Type, X-Order-Token", "Access-Control-Max-Age": "7200" });
  res.status(204).end();
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.extra?.retryAfter) res.set("Retry-After", String(err.extra.retryAfter));
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...err.extra });
  if (err.type === "entity.too.large" || err.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "That file is too large. The limit is 10 MB a photo." });
  if (err.name === "MulterError") return res.status(400).json({ error: "Upload up to 12 photos at a time." });
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Bad request" });
  if (err.code === "23505") return res.status(409).json({ error: "That already exists. Choose a different name or code." });
  if (err.code === "23503") return res.status(409).json({ error: "That is still in use, so it can't be removed." });
  // the same short code goes in the log and on screen, so a customer's report can be found
  const ref = crypto.randomBytes(3).toString("hex");
  console.error(`[${ref}] ${req.method} ${req.path}`, err);
  res.status(500).json({ error: `Something went wrong on our side. Please try again. (Code ${ref})` });
}
