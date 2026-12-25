/**
 * The hub's PUBLIC address, which is what Flutterwave and Paystack need.
 * HUB_PUBLIC_URL wins, then Vercel's production domain, then whatever address the admin is browsing.
 */
export function hubUrl(h: Headers): string {
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const fromEnv = process.env.HUB_PUBLIC_URL?.trim().replace(/\/+$/, "");
  if (fromEnv) return fromEnv;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (!host) return "https://<your-hub-domain>";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
