# Payment hub

One public webhook address for Flutterwave and Paystack that routes each payment to the right app. A password + 2FA protected dashboard shows what came in, whether it was delivered, and per-app details.

## How it works

1. Flutterwave → `POST /api/webhooks/flutterwave` (header `verif-hash`). Paystack → `POST /api/webhooks/paystack` (header `x-paystack-signature`).
2. The hub authenticates the provider (constant-time), logs the event, and returns `200`.
3. The app **tag** is read from the reference prefix (`mailco_123` → `mailco`), or `meta.app` / `metadata.app`. Subscription renewals have no tag, so they are matched by payment plan id (`<TAG>_PLAN_IDS`).
4. The hub POSTs the raw body to that app, signed `HMAC-SHA256(<TAG>_HUB_SECRET, "<timestamp>.<body>")`.
5. Failure → retried at 1m, 5m, 15m, 1h, 6h, then marked `failed` (retry by hand from the dashboard).

The dashboard has a "How to use this hub" panel with the full setup, a copy-to-clipboard brief you can hand to an AI agent working on an app, a page per app under **Products**, and **Settings** to change the authenticator.

## Project layout

```
app/
  admin/              dashboard pages (events, analytics, products, settings)
  api/
    webhooks/         flutterwave + paystack receivers
    admin/            login, 2FA, retry, export, product and settings endpoints
    cron/retry/       retries pending deliveries
  login/              sign-in page
components/
  ui/                 CopyButton, ActionButton
  auth/               LoginForm, ChangeAuthForm
  products/           ProductForm, ProductIcon
lib/
  core/               store (Redis + local in-memory stand-in), crypto, format, hubUrl
  auth/               session, password, totp, mfa
  payments/           providers, ingest, forward (signed delivery + retries), ledger (analytics)
  apps/               routes (tags, env wiring, plan matching), products, agentPrompt
scripts/              setup.mjs (create password hash), test-hub.mjs (smoke test)
examples/             verify-hub-signature.ts: drop into each receiving app
```

## Environment files

- **`.env.example`**: template with every variable. Committed.
- **`.env.local`**: your values for running on your computer. Gitignored. This is the only env file the app needs locally.
- **Vercel dashboard**: the live site reads its variables from here, never from files. Enter the same names there and redeploy after any change.

Per app: `HUB_APPS=mailco,...`, `MAILCO_FORWARD_URL`, `MAILCO_HUB_SECRET`, optional `MAILCO_PLAN_IDS`. The hub secret is a shared password you invent (`openssl rand -hex 32`): `<TAG>_HUB_SECRET` in the hub, `HUB_SECRET` in the app, same value.

## Deploy

1. `npm install`, then `npm run setup`. It asks for a password and prints the env values.
2. Create a free Upstash Redis (Vercel Marketplace). Connecting it sets `KV_REST_API_URL` and `KV_REST_API_TOKEN` automatically.
3. Add all variables from `.env.example` in Vercel, then deploy as its own project.
4. Flutterwave → Settings → Webhooks: URL `https://<your-hub>/api/webhooks/flutterwave`, secret hash = `FLUTTERWAVE_SECRET_HASH_TEST` / `_LIVE` (one per mode). Paystack → Settings → API Keys & Webhooks: URL `https://<your-hub>/api/webhooks/paystack` (it signs with your secret key).
5. In each app, add `examples/verify-hub-signature.ts` as its receiving route and put the tag at the start of every payment reference.
6. Set `HUB_PUBLIC_URL` if the dashboard shows the wrong webhook address.

**Retries** use the daily cron in `vercel.json` (Vercel Hobby). On Pro, change the schedule to every minute, or call `GET /api/cron/retry` with `Authorization: Bearer $CRON_SECRET` from an external scheduler.

**First sign-in:** enter the password, scan the QR code, confirm with a code. That saves your 2FA secret. Do it right after deploying, since whoever finishes the first sign-in owns the 2FA. Change it later under **Settings**.

## Testing

```bash
npm run dev
npm run test:hub                                   # local smoke test (fake events)
npm run test:hub -- https://<your-hub>             # the deployed hub
npm run test:hub -- --forward                      # also deliver one signed event to your first app
```

## Security model

- **Webhooks** can't use a password or 2FA, so they are protected by the provider secret (hash / signature), a 256 KB body limit and dedupe by body hash.
- **Dashboard login**: scrypt-hashed password **and** TOTP code, both always checked. TOTP codes are single-use. Limits: 10 tries per IP per 15 min and 60 per hour overall.
- **Sessions**: random ID, HMAC-signed, stored server-side, 30-minute idle timeout, `HttpOnly; Secure; SameSite=Strict; __Host-` cookie, revoked on logout.
- **CSRF**: same-origin and custom-header check on every admin POST.
- **Optional** `ADMIN_IP_ALLOWLIST` locks the dashboard to your IPs.
- **Forwarding**: HTTPS-only URLs from env, no redirects followed, 8s timeout, 5-minute replay window on the receiver.
- **Data**: events (which include customer details) expire after 30 days. The payment ledger keeps only amounts and references.
- **Headers**: CSP, HSTS, `no-store`, `noindex`, frame denial.

Apps must still verify each payment with the provider's API before fulfilling an order.
