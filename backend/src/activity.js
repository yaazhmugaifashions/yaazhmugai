/* Turns an admin request into a line people can read. Only names, statuses and amounts are kept. */

const KINDS = { coupons: "coupon", categories: "category", occasions: "occasion", testimonials: "testimonial", reviews: "review" };
const inr = n => "₹" + Number(n).toLocaleString("en-IN");
const DID = { POST: "Added", PUT: "Changed", DELETE: "Deleted" };

const LINES = [
  [/^POST \/orders\/(\w+)\/status$/, (m, b) => `Marked ${m[1]} as ${b.status}`],
  [/^POST \/orders\/(\w+)\/cancel$/, (m, b) => b.items ? `Cancelled some pieces of ${m[1]}` : `Cancelled ${m[1]}`],
  [/^POST \/orders\/(\w+)\/parcels$/, m => `Sent a parcel for ${m[1]}`],
  [/^PUT \/orders\/(\w+)\/parcels/, m => `Changed the tracking on ${m[1]}`],
  [/^POST \/orders\/(\w+)\/parcels\/\d+\/status$/, (m, b) => `${{ delivered: "Marked a parcel delivered on", undelivered: "Marked a parcel as come back on", shipped: "Marked a parcel as on its way on", removed: "Removed a parcel from" }[b.status]} ${m[1]}`],
  [/^POST \/orders\/(\w+)\/returns$/, m => `Started a return on ${m[1]}`],
  [/^POST \/orders\/(\w+)\/returns\/\d+\/answer$/, (m, b) => `${b.approve ? "Approved" : "Declined"} a return on ${m[1]}`],
  [/^POST \/orders\/(\w+)\/returns\/\d+\/receive$/, (m, b) => `Received a return on ${m[1]}, ${b.replace ? "to be replaced" : `${inr(b.amount || 0)} to refund`}`],
  [/^POST \/orders\/(\w+)\/refund$/, (m, b) => `Refunded ${inr(b.amount)} on ${m[1]} through Razorpay`],
  [/^POST \/orders\/(\w+)\/refunded$/, m => `Marked ${m[1]} as refunded`],
  [/^POST \/orders\/(\w+)\/check$/, m => `Checked the payment for ${m[1]}`],
  [/^PUT \/orders\/(\w+)\/address$/, m => `Changed the delivery address on ${m[1]}`],
  [/^PUT \/orders\/(\w+)\/note$/, m => `Changed the private note on ${m[1]}`],
  [/^POST \/payments\/\d+\/refund$/, (m, b) => `Refunded ${inr(b.amount)} from a payment that needed attention`],
  [/^POST \/payments\/check$/, () => "Checked payments with Razorpay"],
  [/^PUT \/products\/([^/]+)\/stock$/, m => `Changed the stock of ${m[1]}`],
  [/^\w+ \/products\/([^/]+)\/images/, m => `Changed the photos of ${m[1]}`],
  [/^POST \/products$/, (m, b) => `Added the product ${b.name}`],
  [/^PUT \/products\/([^/]+)$/, (m, b) => `Edited the product ${b.name || m[1]}`],
  [/^DELETE \/products\/([^/]+)$/, m => `Deleted the product ${m[1]}`],
  [/^DELETE \/customers\/([^/]+)\/phones/, m => `Freed a mobile number from ${m[1]}`],
  [/^PUT \/settings$/, () => "Changed the store settings"],
  [/^(POST|PUT|DELETE) \/(\w+)(?:\/([^/]+))?$/, (m, b) => KINDS[m[2]] && [DID[m[1]], KINDS[m[2]], b.code || b.name || m[3]].filter(Boolean).join(" ")],
];

export function describeAction(method, path, body) {
  let text = `${method} ${path}`;
  try { text = decodeURIComponent(text); } catch { /* keep it as it came */ }
  for (const [pattern, line] of LINES) {
    const m = pattern.exec(text), said = m && line(m, body || {});
    if (said) return said.slice(0, 200);
  }
  return text.slice(0, 200);
}
