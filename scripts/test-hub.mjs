// Smoke test for the hub. Usage:
//   node scripts/test-hub.mjs                       -> tests http://localhost:3000
//   node scripts/test-hub.mjs https://your.vercel.app
//   add --forward to also send one event tagged for your first real app (it WILL be forwarded to that app)
// Secrets are read from .env / .env.local; nothing is printed except pass/fail.
import fs from "node:fs";
import { createHmac } from "node:crypto";

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith("http")) ?? "http://localhost:3000").replace(/\/+$/, "");
const forward = args.includes("--forward");

const env = {};
for (const f of [".env", ".env.local"]) {
  if (!fs.existsSync(f)) continue;
  for (const l of fs.readFileSync(f, "utf8").split("\n")) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim().replace(/^"|"$/g, "");
  }
}
const fwHash = env.FLUTTERWAVE_SECRET_HASH_TEST || env.FLUTTERWAVE_SECRET_HASH;
const psKey = env.PAYSTACK_SECRET_KEY_TEST;
const tag = (env.HUB_APPS ?? "").split(",")[0]?.trim() || "myapp";
const run = Date.now().toString(36);

let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`); if (!ok) failed++; };
const send = (path, headers, body) => fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body }).then((r) => r.status).catch(() => 0);

const fw = (txRef) => JSON.stringify({ event: "charge.completed", data: { tx_ref: txRef, amount: 1234.5, currency: "NGN", status: "successful", payment_type: "card" } });
const ps = (ref) => JSON.stringify({ event: "charge.success", data: { reference: ref, amount: 250000, currency: "NGN", status: "success", channel: "card", domain: "test" } });

console.log(`Testing ${base}\n`);

// Is the server up?
const up = await fetch(base + "/login").then((r) => r.status).catch(() => 0);
check("Server reachable", up === 200, `status ${up}`);
if (up !== 200) { console.log("\nStart it with `npm run dev` (or check the URL)."); process.exit(1); }

if (fwHash) {
  check("Flutterwave: no hash is rejected", (await send("/api/webhooks/flutterwave", {}, fw("x_1"))) === 401);
  check("Flutterwave: wrong hash is rejected", (await send("/api/webhooks/flutterwave", { "verif-hash": "wrong" }, fw("x_1"))) === 401);
  const body = fw(`nobody_${run}`);
  check("Flutterwave: valid hash accepted (untagged app, stays unrouted)", (await send("/api/webhooks/flutterwave", { "verif-hash": fwHash }, body)) === 200);
  check("Flutterwave: identical resend accepted (deduped)", (await send("/api/webhooks/flutterwave", { "verif-hash": fwHash }, body)) === 200);
  check("Flutterwave: bad JSON rejected", (await send("/api/webhooks/flutterwave", { "verif-hash": fwHash }, "{nope")) === 400);
} else console.log("SKIP  Flutterwave (no FLUTTERWAVE_SECRET_HASH_TEST in env)");

if (psKey) {
  const body = ps(`nobody_${run}p`);
  const sig = createHmac("sha512", psKey).update(body).digest("hex");
  check("Paystack: wrong signature rejected", (await send("/api/webhooks/paystack", { "x-paystack-signature": "00" }, body)) === 401);
  check("Paystack: valid signature accepted", (await send("/api/webhooks/paystack", { "x-paystack-signature": sig }, body)) === 200);
} else console.log("SKIP  Paystack (no PAYSTACK_SECRET_KEY_TEST in env)");

if (forward && fwHash) {
  const s = await send("/api/webhooks/flutterwave", { "verif-hash": fwHash }, fw(`${tag}_hubtest_${run}`));
  check(`Flutterwave: tagged "${tag}" accepted and forwarded to that app`, s === 200);
}

console.log(`\n${failed ? failed + " check(s) FAILED" : "All checks passed"}.`);
console.log(`Now open ${base}/admin: you should see the test events (marked "test"). Untagged ones show "unrouted" - that is correct.`);
if (forward) console.log(`The "${tag}" event should show delivered, or pending/failed with an error if that app rejected or couldn't be reached.`);
process.exit(failed ? 1 : 0);
