/* Emails. They never hold up or fail a request: problems are logged. */

import nodemailer from "nodemailer";
import { config, live } from "./config.js";

const smtp = live.mail ? nodemailer.createTransport({
  host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465,
  auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
}) : null;

export const outbox = []; // filled in tests only

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const inr = n => "₹" + n.toLocaleString("en-IN");

function send(to, subject, lines, button) {
  if (!to) return;
  const text = [...lines, button && `${button.label}: ${button.url}`].filter(Boolean).join("\n\n");
  if (config.test) return void outbox.push({ to, subject, text });
  if (!smtp) return console.log(`\n--- Email (SMTP not set, so not sent) ---\nTo: ${to}\nSubject: ${subject}\n\n${text}\n---\n`);
  const html = `<div style="font:16px/1.6 Arial,sans-serif;color:#1f1a1c;max-width:560px;margin:auto;padding:24px">
    <p style="font-size:22px;color:#5b1a25;margin:0 0 20px">YaazhMugai</p>
    ${lines.map(l => `<p style="margin:0 0 16px">${esc(l).replace(/\n/g, "<br>")}</p>`).join("")}
    ${button ? `<p><a href="${esc(button.url)}" style="display:inline-block;background:#5b1a25;color:#fff;padding:12px 22px;border-radius:12px;text-decoration:none">${esc(button.label)}</a></p>` : ""}
  </div>`;
  smtp.sendMail({ from: config.mailFrom, to, subject, text, html }).catch(e => console.error(`Email "${subject}" failed:`, e.message));
}

const orderButton = o => ({ label: "View your order", url: `${config.siteUrl}/#/order/${o.number}?t=${o.access_token}` });
const adminButton = o => ({ label: "Open in admin", url: `${config.siteUrl}/admin/#/orders/${o.number}` });
const options = i => [i.color, i.size, i.length && i.length + " length"].filter(Boolean).join(", ");
const itemLines = o => o.items.map(i => `${i.qty} x ${i.name} (${options(i)}): ${inr(i.price * i.qty)}`).join("\n");
/* lines: [{ i, qty }], some of the pieces of an order */
const pieceLines = lines => lines.map(({ i, qty }) => `${qty} x ${i.name} (${options(i)})`).join("\n");
const hello = o => `Hello ${o.address.name},`;
const letter = (o, subject, lines) => send(o.email, subject, [hello(o), ...lines].filter(Boolean), orderButton(o));
const how = o => o.payment_method === "cod" ? "by UPI or bank transfer" : "to the way you paid";

export function orderConfirmed(o) {
  letter(o, `Your order ${o.number} is confirmed`, [
    "Thank you for your order. We're getting it ready.", itemLines(o),
    `Total: ${inr(o.total)}${o.payment_method === "cod" ? ", to pay on delivery" : ", paid"}`,
    `Delivering to: ${[o.address.name, o.address.line1, o.address.line2, `${o.address.city} ${o.address.pin}`].filter(Boolean).join(", ")}`,
  ]);
  send(config.orderAlertEmail, `New order ${o.number}: ${inr(o.total)}`, [itemLines(o), `${o.address.name}, ${o.address.city} (${o.payment_method === "cod" ? "cash on delivery" : "paid online"})`], adminButton(o));
}

/* Asked for on the tracking page, which shows where an order is but can't change it */
export const orderLink = o => letter(o, `Your link to order ${o.number}`, [
  "You asked for the link to your order. With it you can pay, change, cancel or return, and download your invoice.",
  "It opens the order for anyone who has it, so please keep it to yourself. If you didn't ask for this, you can ignore this email.",
]);

/* ---------------- Parcels ---------------- */

export function parcelSent(o, p, lines) {
  const left = o.items.reduce((n, i) => n + i.toSend, 0), part = left > 0 || p.no > 1;
  letter(o, part ? `A parcel from your order ${o.number} is on its way` : `Your order ${o.number} is on its way`, [
    part ? "We've sent a parcel with these pieces:" : "We've sent your order:", pieceLines(lines),
    left > 0 && `${left === 1 ? "One more piece" : `${left} more pieces`} will follow in another parcel, at no extra cost.`,
    [p.courier, p.trackingNumber].filter(Boolean).join(", tracking number "), p.trackingUrl && `Track it: ${p.trackingUrl}`,
    p.collect > 0 && `Please keep ${inr(p.collect)} ready to pay when it arrives.`,
  ]);
}
export function parcelDelivered(o, p, lines, returnDays) {
  letter(o, `Delivered: ${o.parcels.length > 1 || o.items.some(i => i.toSend) ? `a parcel from your order ${o.number}` : `your order ${o.number}`}`, [
    "Your parcel has been delivered. We hope you love what's inside:", pieceLines(lines),
    returnDays > 0 ? `If something isn't right, you can return any piece within ${returnDays} ${returnDays === 1 ? "day" : "days"}. Open your order and choose the pieces.`
      : "If anything arrived damaged or wrong, open your order within 2 days and tell us.",
  ]);
}

/* ---------------- Cancelling ---------------- */

export function orderCancelled(o) {
  const store = o.cancelled_by === "store";
  letter(o, `Your order ${o.number} was cancelled`, [
    store ? "We're sorry, we've had to cancel your order." : "Your order has been cancelled, as you asked.", store && o.cancel_reason && `Reason: ${o.cancel_reason}`,
    o.owed > 0 ? `We'll refund ${inr(o.owed)} ${how(o)}, and email you when it's sent.` : o.payment_method === "cod" && !o.received && "It was cash on delivery, so you haven't paid anything and there is nothing to refund.",
  ]);
  if (o.cancelled_by === "customer") send(config.orderAlertEmail, `Order ${o.number} was cancelled: please don't pack it`, [
    `${o.address.name} cancelled this order.`, o.cancel_reason && `Reason: ${o.cancel_reason}`, itemLines(o),
  ].filter(Boolean), adminButton(o));
}
/* Some of the pieces were called off. by: customer or store */
export function piecesCancelled(o, lines, back, by, reason) {
  const left = o.payment_method === "cod" && o.items.some(i => i.toSend || i.coming);
  letter(o, `A change to your order ${o.number}`, [
    by === "store" ? "We're sorry, we've had to cancel these pieces:" : "These pieces have been cancelled, as you asked:", pieceLines(lines), by === "store" && reason && `Reason: ${reason}`,
    back > 0 && `We'll refund ${inr(back)} ${how(o)}, and email you when it's sent.`, left && `You'll now pay ${inr(o.payable)} in all on delivery.`, o.items.some(i => i.toSend) && "The rest of your order is on track.",
  ]);
  if (by === "customer") send(config.orderAlertEmail, `Order ${o.number} has changed: some pieces were cancelled`, [
    `${o.address.name} cancelled these pieces, so please don't pack them:`, pieceLines(lines), reason && `Reason: ${reason}`,
  ].filter(Boolean), adminButton(o));
}
/* Automatic refunds have been tried for over a day */
export function refundStuck(o, error) {
  send(config.orderAlertEmail, `Please refund order ${o.number}`, [
    `The refund of ${inr(o.owed)} for cancelled pieces could not be sent by itself.`, error && `Razorpay said: ${error}`, "Open the order to try again, or pay the customer back yourself.",
  ].filter(Boolean), adminButton(o));
}

/* ---------------- Returns ---------------- */

export function returnAsked(o, r, lines) {
  letter(o, `We have your return request for order ${o.number}`, ["You asked to return:", pieceLines(lines), "We'll look at it and email you about the pickup. Please keep the pieces unworn, with their tags on."]);
  send(config.orderAlertEmail, `Return asked on ${o.number}`, [`${o.address.name} wants to return:`, pieceLines(lines), r.details && `They wrote: ${r.details}`].filter(Boolean), adminButton(o));
}
export function returnWithdrawn(o, lines) {
  send(config.orderAlertEmail, `Return withdrawn on ${o.number}`, [`${o.address.name} is keeping:`, pieceLines(lines)], adminButton(o));
}
export function returnAnswered(o, r, lines) {
  if (r.status === "approved") letter(o, `Your return for order ${o.number} is approved`, ["We've approved the return of:", pieceLines(lines), r.answer || "We'll arrange a free pickup. Please keep the pieces ready, with their tags on.",
    o.payment_method === "cod" && r.wants === "refund" && !r.refundTo && "You paid in cash, so please reply with your UPI ID or bank details for the refund."]);
  else letter(o, `About your return for order ${o.number}`, ["We can't accept the return of:", pieceLines(lines), r.answer]);
}
export function returnReceived(o, r, lines) {
  letter(o, `We've received your return for order ${o.number}`, ["These pieces have reached us:", pieceLines(lines),
    r.outcome === "replace" ? "We'll send you a replacement, at no extra cost, and email you when it's on its way." : r.amount > 0 && `We'll refund ${inr(r.amount)} ${how(o)}.`]);
}

export function refundSent(o, amount, online) {
  letter(o, `Your refund for order ${o.number}`, [`We've refunded ${inr(amount)} for order ${o.number}.`, online && "It goes back to the card, bank account or UPI you paid with, usually within 5 to 7 business days."]);
}

/* ---------------- Accounts ---------------- */

export function emailCode(user, code, minutes) {
  send(user.email, `${code} is your YaazhMugai code`, [
    `Hello ${user.name},`, `Your code is ${code}. Enter it in the store to confirm this email and bring earlier orders placed with it into your account. It works for ${minutes} minutes.`,
    "If you didn't create an account, you can ignore this email.",
  ]);
}
export function passwordReset(user, token) {
  send(user.email, "Reset your YaazhMugai password", [
    `Hello ${user.name},`, "Use the button below to choose a new password. It works once, for one hour. If you didn't ask for this, you can ignore this email.",
  ], { label: "Choose a new password", url: `${config.siteUrl}/#/reset?token=${token}` });
}
