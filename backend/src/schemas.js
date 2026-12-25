/* Shapes of the data the API accepts */

import { z } from "zod";
import { HUES, SIZES, LENGTHS, PATTERNS, DRAWINGS, TAGS, STATES } from "./constants.js";

const text = (max, message = "Required") => z.string().trim().min(1, message).max(max);
const optional = max => z.string().trim().max(max).default("");
const rupees = z.coerce.number().int("Use whole rupees").min(0).max(1_000_000);
const hex = z.string().regex(/^#[0-9a-f]{6}$/i, "Pick a colour");
const oneOf = list => z.string().refine(v => list.includes(v), "Pick one from the list");
const link = z.string().trim().max(500).refine(v => v === "" || /^https?:\/\//i.test(v), "Start the link with https://");

export const email = z.string().trim().toLowerCase().max(200).pipe(z.email("Enter a valid email"));
export const password = z.string().min(8, "Use at least 8 characters").max(200);
export const phone = z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number");

// orders this browser placed as a guest, each with its private token
const guestOrders = z.array(z.object({ number: z.string().max(20), token: z.string().max(100) })).max(20).default([]);
export const signup = z.object({ name: text(80, "Tell us your name"), email, password, guestOrders });
export const login = z.object({ email, password: z.string().min(1, "Enter your password").max(200), guestOrders });
export const profile = z.object({
  name: text(80),
  dob: z.union([z.literal(""), z.iso.date("Enter a valid date")]),
});

export const address = z.object({
  name: text(80), phone, line1: text(200), line2: optional(200), city: text(80), state: oneOf(STATES),
  pin: z.string().trim().regex(/^[1-9]\d{5}$/, "6-digit pincode"), label: z.enum(["Home", "Work", "Other"]).default("Home"),
});

export const order = z.object({
  clientKey: z.string().min(16).max(80),
  email, phone, address, // phone is the buyer's; address.phone is whoever receives the parcel
  gift: optional(160),
  speed: z.enum(["standard", "express"]),
  payment: z.enum(["online", "cod"]),
  coupon: z.string().trim().max(40).nullish(),
  expectedTotal: z.number().int(),
  items: z.array(z.object({
    id: z.string().max(40), colorId: z.number().int(), size: z.string().max(20), length: z.string().max(10).nullish(), feeding: z.string().max(10).nullish(),
    qty: z.number().int().min(1).max(10),
  })).min(1, "Your bag is empty").max(50),
});

export const review = z.object({
  rating: z.number().int().min(1).max(5), title: optional(80),
  body: z.string().trim().min(10, "Tell us a little more, at least 10 characters").max(2000),
});

/* Some of the pieces of an order: which line, and how many */
const pieces = z.array(z.object({ id: z.number().int(), qty: z.number().int().min(1).max(500) })).min(1, "Choose at least one piece").max(50);
export const cancel = z.object({ items: pieces.nullish(), reason: optional(300) });
const RETURN_KINDS = ["size", "changed", "different", "damaged", "wrong", "other"];
const returnFields = { items: pieces, kind: z.enum(RETURN_KINDS, "Choose a reason"), details: optional(1000), refundTo: optional(120), wants: z.enum(["refund", "replace"]).default("refund") };
export const returnAsk = z.object(returnFields)
  .refine(r => !["damaged", "wrong", "other"].includes(r.kind) || r.details.length >= 5, { path: ["details"], message: "Tell us a little about what's wrong" })
  .refine(r => !r.refundTo || /^[\w.-]{2,}@[a-z][\w.-]+$/i.test(r.refundTo), { path: ["refundTo"], message: "A UPI ID looks like name@bank" });

/* ---------------- Admin ---------------- */

export const product = z.object({
  name: text(120), slug: optional(120), category: text(60, "Pick a category"), edit: z.string().max(60).nullish(), hue: oneOf(HUES.map(h => h.id)),
  fabric: optional(80), price: rupees.min(1, "Enter a price"), mrp: rupees.nullish(), description: optional(3000),
  details: z.array(z.string().trim().min(1).max(200)).max(30), care: optional(500), tags: z.array(z.enum(TAGS)),
  sizes: z.array(oneOf(SIZES)).min(1, "Pick at least one size").transform(v => SIZES.filter(s => v.includes(s))),
  lengths: z.array(oneOf(LENGTHS)).transform(v => LENGTHS.filter(s => v.includes(s))),
  feeding: z.boolean(), model: optional(80), days: z.coerce.number().int().min(1).max(60), pattern: oneOf(PATTERNS),
  status: z.enum(["active", "draft", "archived"]), position: z.coerce.number().int().min(0).max(100000).default(0),
  colors: z.array(z.object({ id: z.number().int().optional(), name: text(40, "Name each colour"), hex, accent: hex })).min(1, "Add at least one colour").max(20),
}).refine(p => !p.mrp || p.mrp > p.price, { path: ["mrp"], message: "MRP must be higher than the price, or blank" });

/* One change to many products at once, from the product list */
const chosen = { ids: z.array(z.string().max(40)).min(1, "Choose at least one product").max(1000) };
export const bulkProducts = z.discriminatedUnion("action", [
  z.object({ ...chosen, action: z.literal("status"), value: z.enum(["active", "draft", "archived"]) }),
  z.object({ ...chosen, action: z.literal("category"), value: text(60, "Pick a category") }),
  z.object({ ...chosen, action: z.literal("occasion"), value: z.string().max(60).nullish() }),
  z.object({ ...chosen, action: z.literal("hue"), value: oneOf(HUES.map(h => h.id)) }),
  z.object({ ...chosen, action: z.enum(["tag", "untag"]), value: z.enum(TAGS) }),
  z.object({ ...chosen, action: z.literal("price"), how: z.enum(["set", "up", "down"]), by: z.coerce.number().positive("Enter an amount").max(1_000_000) })
    .refine(p => p.how === "set" ? Number.isInteger(p.by) : p.how === "up" || p.by < 100, { path: ["by"], message: "Use whole rupees, or a percentage under 100" }),
  z.object({ ...chosen, action: z.literal("delete") }),
]);

export const images = z.array(z.object({ id: z.number().int(), colorId: z.number().int().nullable(), alt: optional(200) })).max(100);

export const stock = z.object({
  reason: text(80, "Give a reason"),
  changes: z.array(z.object({ id: z.number().int(), from: z.number().int().min(0), to: z.number().int().min(0).max(99999) })).min(1).max(5000),
});

export const status = z.object({ status: z.enum(["confirmed", "packed"]) });
export const tracking = z.object({ courier: optional(80), trackingNumber: optional(80), trackingUrl: link.default("") });
export const parcel = tracking.extend({ items: pieces.nullish() });
export const parcelStatus = z.object({ status: z.enum(["shipped", "delivered", "undelivered", "removed"]) });
export const adminCancel = z.object({ items: pieces.nullish(), putBack: z.boolean().default(true), reason: optional(300) });
export const adminReturn = z.object({ ...returnFields, message: optional(500) });
export const returnAnswer = z.object({ approve: z.boolean(), message: optional(500) })
  .refine(a => a.approve || a.message.length >= 5, { path: ["message"], message: "Tell the customer why" });
export const returnReceived = z.object({
  items: z.array(z.object({ id: z.number().int(), qty: z.number().int().min(0).max(500), putBack: z.number().int().min(0).max(500) })).min(1).max(50),
  amount: rupees.default(0), replace: z.boolean().default(false),
});

// key: made once for each open dialog, so sending it twice is still one refund
export const refund = z.object({ amount: rupees.min(1, "Enter an amount"), note: optional(200), key: z.string().regex(/^[\w-]{10,64}$/).optional() });
export const manualRefund = z.object({ amount: rupees.min(1, "Enter an amount").optional(), note: optional(200), close: z.boolean().default(false) });

export const coupon = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, "3 to 20 letters and numbers, no spaces"),
  type: z.enum(["pct", "flat"]), value: rupees.min(1), min: rupees.default(0), label: text(100, "Describe the offer"),
  firstOrder: z.boolean(), isPublic: z.boolean(), active: z.boolean(), maxUses: z.coerce.number().int().min(0).nullish(),
  endsAt: z.union([z.literal(""), z.iso.date()]).nullish(),
}).refine(c => c.type === "flat" || c.value <= 100, { path: ["value"], message: "A percentage can't be more than 100" });

const position = z.coerce.number().int().min(0).max(100000).default(0);
export const category = z.object({ name: text(40), singular: text(40), note: optional(120), navLabel: optional(24), drawing: oneOf(DRAWINGS), position });
export const occasion = z.object({ name: text(40), line: optional(160), navLabel: optional(24), lookOne: z.string().max(40).nullish(), lookTwo: z.string().max(40).nullish(), position });

export const testimonial = z.object({ name: text(60), place: optional(60), quote: z.string().trim().min(10, "At least 10 characters").max(400), productId: z.string().max(40).nullish(), active: z.boolean().default(true), position });

export const settings = z.object({
  freeShippingAt: rupees, shippingFee: rupees, expressFee: rupees, codFee: rupees, codEnabled: z.boolean(),
  lowStockAt: z.coerce.number().int().min(0).max(1000), returnDays: z.coerce.number().int().min(0).max(90), autoRefund: z.boolean().optional(),
  announcement: optional(200), supportEmail: email, whatsapp: z.string().trim().regex(/^(\d{10,15})?$/, "Digits only, with country code, like 919876543210"),
  businessName: optional(120), phone: z.string().trim().regex(/^(\+?[\d ()-]{8,20})?$/, "Enter a phone number").default(""), address: optional(300), supportHours: optional(80), grievanceOfficer: optional(80),
  gstin: z.string().trim().toUpperCase().regex(/^(\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d])?$/, "A GSTIN has 15 letters and numbers").default(""),
  instagram: z.string().trim().regex(/^@?[\w.]{0,30}$/, "Only the name, like yaazhmugai").transform(v => v.replace("@", "")).default(""),
  heroTitle: text(80), heroText: optional(200), featureTitle: optional(80), featureText: optional(400), featureOccasion: optional(60),
  comboOn: z.boolean().optional(), comboKind: z.enum(["price", "pct", "flat"]).optional(), comboValue: rupees.optional(),
}).refine(s => !s.comboOn || s.comboValue >= 1, { path: ["comboValue"], message: "Enter an amount to switch the combo offer on" })
  .refine(s => s.comboKind !== "pct" || !(s.comboValue > 100), { path: ["comboValue"], message: "A percentage can't be more than 100" });
