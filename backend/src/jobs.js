/* Work that runs by itself every minute. Each job is safe to repeat, and safe to run in two
   copies of the backend at once, because every change locks its order first. */

import { findPayments, followRefunds, releaseUnpaid, retryEvents, sendDueRefunds } from "./payments.js";
import { clearOldAttempts } from "./limits.js";

const JOBS = [["messages from Razorpay", retryEvents], ["payments", findPayments], ["refunds", followRefunds], ["unpaid orders", releaseUnpaid], ["refunds to send", sendDueRefunds], ["old limits", clearOldAttempts]];
export const health = { at: null, problem: "" }; // shown on the admin Payments page

let running = null;
async function work() {
  const wrong = [];
  for (const [name, job] of JOBS) try { await job(); } catch (e) { wrong.push(`${name}: ${e.message}`); } // one failing doesn't stop the rest
  Object.assign(health, { at: new Date(), problem: wrong.join(". ") });
  if (wrong.length) console.error("Minute check:", health.problem);
}
export const runJobs = () => running ||= work().finally(() => { running = null; });

/* Returns a function that stops the timer and waits for work in hand */
export function startJobs() {
  const first = setTimeout(runJobs, 5000), timer = setInterval(runJobs, 60000);
  return async () => { clearTimeout(first); clearInterval(timer); await running; };
}
