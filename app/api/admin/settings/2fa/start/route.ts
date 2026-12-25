import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { COOKIE_NAME, clientIp, isAdmin, readCookie, sameOrigin, withinLimit } from "@/lib/auth/session";
import { getTotpSecret } from "@/lib/auth/mfa";
import { redis } from "@/lib/core/store";
import { newTotpSecret, otpauthUri, verifyTotp } from "@/lib/auth/totp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Step 1 of changing the authenticator: prove you hold the CURRENT one, then get a fresh secret + QR. Nothing is saved yet. */
export async function POST(req: Request) {
  if (!sameOrigin(req.headers) || !(await isAdmin(req.headers, readCookie(req.headers, COOKIE_NAME)))) {
    return new Response("Forbidden", { status: 403 });
  }
  if (process.env.ADMIN_TOTP_SECRET) {
    return Response.json({ error: "The 2FA key is fixed by the ADMIN_TOTP_SECRET environment variable. Remove it in Vercel to change it here." }, { status: 409 });
  }
  if (!(await withinLimit(`rl:2fa:${clientIp(req.headers)}`, 8, 900))) return Response.json({ error: "Too many attempts. Try later." }, { status: 429 });

  const body = (await req.json().catch(() => ({}))) as { code?: unknown };
  const code = typeof body.code === "string" ? body.code.replace(/\s/g, "") : "";
  const counter = verifyTotp((await getTotpSecret()) ?? undefined, code);
  if (counter === null) {
    await new Promise((r) => setTimeout(r, 300));
    return Response.json({ error: "Incorrect code" }, { status: 401 });
  }
  // A code works once, so it can't be replayed (the same rule as sign-in).
  if ((await redis().set(`totp:${counter}`, "1", { nx: true, ex: 120 })) !== "OK") {
    return Response.json({ error: "That code was already used. Wait for the next one." }, { status: 401 });
  }

  const pending = randomBytes(24).toString("base64url");
  const secret = newTotpSecret();
  await redis().set(`rot:${pending}`, secret, { ex: 300 });
  const qr = await QRCode.toDataURL(otpauthUri(secret), { margin: 1, width: 220 });
  return Response.json({ pending, qr, secret });
}
