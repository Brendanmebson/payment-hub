# Payment hub

One public Flutterwave webhook endpoint that routes each event to the right app. A password + 2FA protected dashboard shows what came in and whether it was delivered.

## Flow

1. Flutterwave → `POST /api/webhooks/flutterwave` with `verif-hash`.
2. Hub checks the hash (constant-time), logs the event, returns `200`.
3. Tag is read from the `tx_ref` prefix (`mailco_123`) or `meta.app`.
4. Hub POSTs the raw body to that app, signed `HMAC-SHA256(secret, "<timestamp>.<body>")`.
5. Failure → retried at 1m, 5m, 15m, 1h, 6h, then marked `failed` (retry manually from the dashboard).

## Deploy

1. `npm install`, then `npm run setup`. It asks for a password and prints the env values. There is no QR code here.
2. Create a free Upstash Redis (Vercel Marketplace) and add its REST URL and token.
3. Add all env vars from `.env.example` in Vercel. Per app: `HUB_APPS=mailco,...`, `MAILCO_FORWARD_URL`, `MAILCO_HUB_SECRET`.
4. Deploy as its own Vercel project on `hooks.yourdomain.com`.
5. Flutterwave → Settings → Webhooks: URL `https://hooks.yourdomain.com/api/webhooks/flutterwave`, secret hash = `FLUTTERWAVE_SECRET_HASH`.
6. In each app, add `examples/verify-hub-signature.ts` as its internal route with the same secret.
7. Make sure each app puts its tag in `tx_ref` (`mailco_<id>`) or `meta: { app: "mailco" }`.

**Subscription renewals:** Flutterwave generates its own `tx_ref` for renewal charges, so they have no tag. Set `<TAG>_PLAN_IDS` (comma-separated Flutterwave plan ids) per app and the hub routes them by plan. A plan id listed under two apps stays unrouted rather than guessing. To find the right field and id, open an unrouted renewal in the dashboard and read its payload.

**Retries need the every-minute cron in `vercel.json`, which requires Vercel Pro.** On Hobby, change the schedule to daily, or call `GET /api/cron/retry` with `Authorization: Bearer $CRON_SECRET` from an external scheduler.

**First sign-in:** enter the password, scan the QR code that appears, and confirm with a code. That saves your 2FA secret permanently. After that, sign-in is password, then code. Do this right after deploying, since whoever finishes the first sign-in owns the 2FA.

## Security model

- **Webhook** can't use a password or 2FA (Flutterwave can't type one), so it's protected by the secret hash, a 256 KB body limit and dedupe by body hash.
- **Dashboard login**: scrypt-hashed password **and** TOTP code, both always checked. TOTP codes are single-use. Limits: 5 tries per IP per 15 min and 30 per hour overall.
- **Sessions**: random ID, HMAC-signed, stored server-side, 30-minute idle timeout, `HttpOnly; Secure; SameSite=Strict; __Host-` cookie, revoked on logout.
- **CSRF**: same-origin and custom-header check on every admin POST.
- **Optional** `ADMIN_IP_ALLOWLIST` locks the dashboard to your IPs.
- **Forwarding**: HTTPS-only URLs from env, no redirects followed, 8s timeout, 5-minute replay window on the receiver.
- **Data**: events (which include customer details) expire after 30 days.
- **Headers**: CSP, HSTS, `no-store`, `noindex`, frame denial.

Apps must still verify the payment with Flutterwave's API before fulfilling an order.
