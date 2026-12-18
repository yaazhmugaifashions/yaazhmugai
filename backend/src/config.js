import path from "node:path";
import { fileURLToPath } from "node:url";

export const BACKEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const FRONTEND_DIR = path.resolve(BACKEND_DIR, "../frontend");

// Tests never read .env, so they can't touch a real database by accident.
if (process.env.NODE_ENV !== "test") {
  try { process.loadEnvFile(path.join(BACKEND_DIR, ".env")); } catch { /* no .env: use the real environment */ }
}

const env = process.env;
/* A value that is blank or still a dummy from .env.example counts as not set */
const real = v => (v && !/your-/i.test(v) ? v.trim() : "");

const production = env.NODE_ENV === "production";

export const config = {
  production,
  test: env.NODE_ENV === "test",
  port: Number(env.PORT) || 5000,
  siteUrl: (env.SITE_URL || "http://localhost:3000").replace(/\/+$/, ""),
  // 0 still trusts this computer, because frontend/server.js passes requests on from here
  trustProxy: Number(env.TRUST_PROXY) || "loopback",
  dataDir: env.DATA_DIR ? path.resolve(env.DATA_DIR) : path.join(BACKEND_DIR, ".data"), // the local test database and photos
  databaseUrl: real(env.DATABASE_URL),
  storage: {
    url: real(env.SUPABASE_URL),
    key: real(env.SUPABASE_SERVICE_ROLE_KEY),
    bucket: env.SUPABASE_BUCKET || "product-images",
  },
  admin: { email: (env.ADMIN_EMAIL || "").trim().toLowerCase(), password: env.ADMIN_PASSWORD || "", passwordIsDummy: !real(env.ADMIN_PASSWORD) },
  razorpay: { keyId: real(env.RAZORPAY_KEY_ID), keySecret: real(env.RAZORPAY_KEY_SECRET), webhookSecret: real(env.RAZORPAY_WEBHOOK_SECRET) },
  smtp: { host: real(env.SMTP_HOST), port: Number(env.SMTP_PORT) || 587, user: real(env.SMTP_USER), pass: real(env.SMTP_PASS) },
  mailFrom: real(env.MAIL_FROM) || "YaazhMugai <orders@localhost>",
  orderAlertEmail: real(env.ORDER_ALERT_EMAIL),
};

export const live = {
  db: !!config.databaseUrl,
  storage: !!(config.storage.url && config.storage.key),
  razorpay: !!(config.razorpay.keyId && config.razorpay.keySecret),
  mail: !!config.smtp.host,
};

/* Online payment: the real gateway, a simulation while developing, or off */
export const paymentMode = live.razorpay ? "razorpay" : production ? "off" : "test";

/* Problems that should stop a live server from starting */
export function productionProblems() {
  if (!production) return [];
  const out = [];
  if (!live.db) out.push("DATABASE_URL is not set");
  if (!live.storage) out.push("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set");
  if (!/^https:/.test(config.siteUrl)) out.push("SITE_URL must be the https address of the store");
  return out;
}
