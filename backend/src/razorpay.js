/* The few Razorpay calls the store needs. Amounts are in paise. */

import crypto from "node:crypto";
import { config } from "./config.js";
import { sameText } from "./auth.js";

const { keyId, keySecret, webhookSecret } = config.razorpay;

async function once(method, path, body, headers, wait = 15000) {
  const res = await fetch("https://api.razorpay.com/v1" + path, {
    method,
    headers: { Authorization: "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64"), "Content-Type": "application/json", ...headers },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(wait),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.error?.description || `Razorpay answered ${res.status}`);
    // definitely not done. 409 means an earlier copy of the request is still being worked on.
    e.refused = res.status >= 400 && res.status < 500 && res.status !== 409;
    throw e;
  }
  return data;
}
/* Reading is always safe to repeat, so a hiccup gets a second try. Writing doesn't. */
const read = path => once("GET", path).catch(e => { if (e.refused) throw e; return once("GET", path); });

export const createGatewayOrder = order => once("POST", "/orders", { amount: order.total * 100, currency: "INR", receipt: order.number });
export const gatewayPayments = async gatewayOrder => (await read(`/orders/${gatewayOrder}/payments`)).items || [];
export const getPayment = id => read(`/payments/${id}`);
export const getRefund = id => read(`/refunds/${id}`);
export const paymentRefunds = async id => (await read(`/payments/${id}/refunds`)).items || [];

/* What refunds are paid from, or null if Razorpay won't say. Only ever a help, so it gets one short try. */
export async function getBalance() {
  const b = await once("GET", "/balance", undefined, undefined, 4000).catch(() => null);
  return Number.isFinite(b?.balance) ? { balance: b.balance, credits: b.refund_credits || 0 } : null;
}

/* The key makes Razorpay treat a repeat of the same request as one refund */
export const refundPayment = (id, amount, key) => once("POST", `/payments/${id}/refund`, { amount, notes: { key } }, { "X-Refund-Idempotency": key });

/* Take money the bank has only approved so far. The webhook and the browser can both get here, so if it's refused, look again. */
export async function capturePayment(p) {
  try { return await once("POST", `/payments/${p.id}/capture`, { amount: p.amount, currency: p.currency }); }
  catch (e) {
    const now = await read(`/payments/${p.id}`);
    if (now.status !== "authorized") return now;
    throw e;
  }
}

const hmac = (secret, text) => crypto.createHmac("sha256", secret).update(text).digest("hex");
export const validCheckout = (gatewayOrder, paymentId, signature) => sameText(hmac(keySecret, `${gatewayOrder}|${paymentId}`), signature);
export const validWebhook = (rawBody, signature) => !!webhookSecret && sameText(hmac(webhookSecret, rawBody), signature || "");
