/** Public facts about the site, shared by metadata, JSON-LD, sitemap and llms.txt. */

export const SITE_NAME = "URLhook";
export const SITE_TAGLINE = "One webhook URL for Flutterwave and Paystack";
export const SITE_DESCRIPTION =
  "URLhook gives Flutterwave and Paystack one webhook address, then verifies each payment and routes it to the right app with a signed request, automatic retries and a protected dashboard.";

/** Canonical origin. SITE_URL wins, then HUB_PUBLIC_URL, then Vercel's production domain. */
export function siteUrl(): string {
  const env = process.env.SITE_URL?.trim() || process.env.HUB_PUBLIC_URL?.trim();
  if (env) return env.replace(/\/+$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

export const FAQ: { q: string; a: string }[] = [
  {
    q: "What is URLhook?",
    a: "URLhook is a self-hosted payment webhook hub. Flutterwave and Paystack send every event to one public URL. The hub checks the provider's signature, records the event, and forwards it to the app that owns the payment.",
  },
  {
    q: "How does URLhook know which app a payment belongs to?",
    a: "It reads the app tag from the start of the payment reference (for example mailco_123 goes to the app tagged mailco), or from meta.app or metadata.app. Subscription renewals carry no tag, so they are matched by payment plan ID.",
  },
  {
    q: "Which payment providers does it support?",
    a: "Flutterwave (verif-hash header) and Paystack (x-paystack-signature header), in both test and live mode.",
  },
  {
    q: "What happens if my app is down when a payment arrives?",
    a: "The hub still returns 200 to the provider. Delivery to your app is retried after 1 minute, 5 minutes, 15 minutes, 1 hour and 6 hours. After that the event is marked failed and you can retry it by hand from the dashboard.",
  },
  {
    q: "How are forwarded events secured?",
    a: "Each delivery is signed with HMAC-SHA256 over the timestamp and raw body, using a secret shared with the receiving app. Receivers reject anything older than five minutes. A ready-made verification snippet is included.",
  },
  {
    q: "How is the dashboard protected?",
    a: "A scrypt-hashed password plus a single-use authenticator (TOTP) code, rate limiting, HttpOnly session cookies with a 30-minute idle timeout, CSRF checks, and an optional IP allowlist.",
  },
  {
    q: "Where does it run and what does it store?",
    a: "It deploys to Vercel with an Upstash Redis database. Events, which include customer details, expire after 30 days. The payment ledger keeps only amounts and references.",
  },
];

export const FEATURES: { title: string; body: string }[] = [
  { title: "One address for every provider", body: "Give Flutterwave and Paystack the same hub URL. Add or move apps without touching provider settings." },
  { title: "Provider authentication", body: "Constant-time checks of the Flutterwave hash and Paystack signature. Test and live mode are told apart automatically." },
  { title: "Routing by reference tag", body: "A mailco_ prefix sends the payment to Mailco. Plan IDs cover subscription renewals that have no tag." },
  { title: "Signed delivery with retries", body: "HMAC-SHA256 signed requests, a five-minute replay window, backoff retries, and manual retry from the dashboard." },
  { title: "Dashboard with 2FA", body: "See what came in, whether it was delivered, and per-app analytics. Export events as CSV or JSON." },
  { title: "Installable on your phone", body: "The dashboard is a progressive web app, so you can keep an eye on payments from your home screen." },
];
