/** A self-contained brief the owner pastes into an AI coding agent working on one app. Never contains a secret value. */
export function agentPrompt(o: { tag: string; hubUrl: string; forwardUrl?: string; planIds?: string[] }): string {
  const KEY = o.tag.toUpperCase().replace(/-/g, "_");
  const fwd = o.forwardUrl ?? "(the URL the hub should deliver to; I will set it in the hub)";
  return `TASK: connect this app ("${o.tag}") to my payment hub so it receives its Flutterwave/Paystack payments through the hub.

CONTEXT
I run a payment hub at ${o.hubUrl}. Flutterwave and Paystack send ALL webhooks to the hub. The hub verifies the provider, logs the event, finds which app it belongs to from a TAG, and forwards the original request body to that app's receiving URL, signed. If the app doesn't answer 2xx the hub retries (1m, 5m, 15m, 1h, 6h), then marks it failed.
This app's tag is: ${o.tag}
The hub delivers to: ${fwd}
If this app already has its own provider webhook route, extend that route; do not remove its existing check (e.g. Flutterwave's verif-hash) because I switch the provider over only after this works.

WHAT THE HUB SENDS (POST, JSON body = the raw, unmodified provider payload)
  x-hub-timestamp : unix seconds
  x-hub-signature : "sha256=" + hex HMAC-SHA256(HUB_SECRET, timestamp + "." + rawBody)
  x-hub-event-id  : unique id; the same id can arrive again on retry

BUILD THIS
1. Read the raw body with req.text() BEFORE parsing JSON. Verify the signature over exactly that string.
2. Verify: reject if |now - timestamp| > 300 seconds or timestamp is not a number; compare signatures in constant time (timingSafeEqual) after checking lengths. On failure respond 401 (or the route's existing failure response) and do nothing else.
3. If x-hub-signature is absent, keep the app's existing provider check unchanged.
4. After verification run the SAME fulfilment logic the app already uses. Do not duplicate it.
5. Re-verify the payment with the provider's API before fulfilling (Flutterwave: GET /v3/transactions/:id/verify; Paystack: GET /transaction/verify/:reference). Check amount, currency, status and that the reference matches. Never trust the webhook body alone.
6. Be idempotent: record x-hub-event-id and the transaction/reference; if already processed, return 200 without redoing work. If processing fails, release the claim so a retry can succeed.
7. Return any 2xx when done (that marks it delivered). Return 5xx only for real temporary failures so the hub retries.
8. Providers may also deliver events this app doesn't handle (e.g. Paystack events on a Flutterwave-only route). After verifying the signature, return 200 and do nothing for those.
9. TAG IN EVERY REFERENCE: every payment this app creates must have a reference that starts with "${o.tag}_", e.g. Flutterwave tx_ref: "${o.tag}_" + orderId and Paystack reference: "${o.tag}_" + orderId. (Alternative when you can't control the reference: meta: { app: "${o.tag}" } for Flutterwave, metadata: { app: "${o.tag}" } for Paystack.) Find every place the app creates a payment and fix them all.
10. SUBSCRIPTIONS: Flutterwave generates its own reference for renewal charges, so they carry no tag. If this app uses payment plans, list its Flutterwave plan ids for me (${o.planIds?.length ? "currently set in the hub: " + o.planIds.join(", ") : "none set in the hub yet"}); I add them to ${KEY}_PLAN_IDS in the hub. Do not invent plan ids.

ENV VAR
Add HUB_SECRET to the app's .env.example and docs, and read it with process.env.HUB_SECRET. It must equal ${KEY}_HUB_SECRET in the hub (32+ random characters). I will put the real value in the deployment myself. Never hard-code it, log it, or commit it. If it is missing, reject hub requests (fail closed).

REFERENCE CHECK (adapt to this app's language/framework)
  import { createHmac, timingSafeEqual } from "node:crypto";
  function hubSignatureValid(raw, ts, sig) {
    if (!process.env.HUB_SECRET || !Number.isFinite(Number(ts)) || Math.abs(Date.now()/1000 - Number(ts)) > 300) return false;
    const expected = Buffer.from("sha256=" + createHmac("sha256", process.env.HUB_SECRET).update(ts + "." + raw).digest("hex"));
    const given = Buffer.from(sig ?? "");
    return given.length === expected.length && timingSafeEqual(given, expected);
  }

DO NOT
- remove the existing provider check, skip the provider API re-verification, or commit/deploy without telling me.

WHEN DONE, TELL ME
- files changed; env vars I must set in the app's deployment; how you tested and what you could not test;
- every place payment references are created and whether each now starts with "${o.tag}_";
- if the app uses subscriptions: its Flutterwave plan ids.
`;
}
