import { createRequire } from "node:module";
import crypto from "node:crypto";
import path from "node:path";
import express from "express";
import helmet from "helmet";
import compression from "compression";
import { config, live, FRONTEND_DIR } from "./config.js";
import { query } from "./db.js";
import { errorHandler, notFound, sameOrigin, shopMayCall, HttpError } from "./http.js";
import { loadUser } from "./auth.js";
import { UPLOADS_DIR } from "./storage.js";
import { validWebhook } from "./razorpay.js";
import { receiveEvent } from "./payments.js";
import { shop, clearStore } from "./routes/shop.js";
import { admin } from "./routes/admin.js";
import { PAGE_PATHS, showPage } from "./pages.js";

const closed = createRequire(import.meta.url)(path.join(FRONTEND_DIR, "closed.js"));

export function createApp() {
  const app = express();
  app.set("trust proxy", config.trustProxy);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://checkout.razorpay.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:", "https://*.razorpay.com", ...(live.storage ? [new URL(config.storage.url).origin] : [])],
        connectSrc: ["'self'", "https://*.razorpay.com"],
        frameSrc: ["https://*.razorpay.com"],
        upgradeInsecureRequests: config.production ? [] : null,
      },
    },
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" }, // bank pages open in a popup
    strictTransportSecurity: config.production,
  }));
  app.use(compression());
  // after any write, the next visitor gets fresh prices and stock
  app.use((req, res, next) => {
    if (!["GET", "HEAD"].includes(req.method)) {
      const json = res.json;
      res.json = body => { clearStore(); return json.call(res, body); };
    }
    next();
  });

  // Razorpay signs the exact bytes it sends, so this comes before JSON parsing
  app.post("/api/webhooks/razorpay", express.raw({ type: "*/*", limit: "1mb" }), async (req, res) => {
    if (!live.razorpay || !Buffer.isBuffer(req.body) || !validWebhook(req.body, req.get("x-razorpay-signature"))) throw new HttpError(400, "Bad signature");
    const id = req.get("x-razorpay-event-id") || crypto.createHash("sha256").update(req.body).digest("hex");
    await receiveEvent(id.slice(0, 100), JSON.parse(req.body.toString("utf8")));
    res.json({ ok: true });
  });

  const api = express.Router();
  api.use((req, res, next) => { res.set("Cache-Control", "no-store"); next(); }, shopMayCall);
  api.get("/health", async (req, res) => { await query("select 1"); res.json({ ok: true }); });
  api.use(sameOrigin, express.json({ limit: "1mb" }), loadUser);
  api.use("/admin", admin);
  api.use(shop);
  api.use(() => { throw notFound("That page"); });
  app.use("/api", api);

  if (!live.storage) app.use("/uploads", express.static(UPLOADS_DIR, { maxAge: "1y", immutable: true, index: false }));
  if (config.production && closed.CLOSED) app.use((req, res) => res.status(closed.STATUS).set(closed.HEADERS).type("html").send(closed.PAGE));
  app.get(PAGE_PATHS, showPage); // privacy policy, terms and so on
  // Live, this server also serves the shop and admin panel. While developing, frontend/server.js does.
  if (config.production) {
    const { bundle, SITES } = createRequire(import.meta.url)(path.join(FRONTEND_DIR, "bundle.js"));
    app.get(Object.keys(SITES), async (req, res) => {
      const { code, etag } = await bundle(req.path);
      res.set({ ETag: etag, "Cache-Control": "no-cache" }).type("js").send(code);
    });
    app.use(["/server.js", "/bundle.js", "/build.js", "/closed.js", "/node_modules", "/package.json", "/package-lock.json"], (req, res) => res.status(404).type("text").send("Not found"));
    app.use(express.static(FRONTEND_DIR, { setHeaders: res => res.set("Cache-Control", "no-cache") }));
  } else app.get("/", (req, res) => res.type("text").send(`This is the YaazhMugai backend. The shop is at ${config.siteUrl}`));
  app.use((req, res) => res.status(404).type("text").send("Not found"));
  app.use(errorHandler);
  return app;
}
