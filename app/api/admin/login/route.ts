import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { clientIp, ipAllowed, sameOrigin, withinLimit } from "@/lib/auth/session";
import { getTotpSecret } from "@/lib/auth/mfa";
import { verifyPassword } from "@/lib/auth/password";
import { redis } from "@/lib/core/store";
import { newTotpSecret, otpauthUri } from "@/lib/auth/totp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Step 1: password. On success returns a 5-minute "pending" ticket for step 2 (and a QR on first-time setup). */
export async function POST(req: Request) {
  if (!ipAllowed(req.headers) || !sameOrigin(req.headers)) return new Response("Forbidden", { status: 403 });

  const ip = clientIp(req.headers);
  const okIp = await withinLimit(`rl:login:ip:${ip}`, 10, 900); // shared with step 2
  const okGlobal = await withinLimit("rl:login:global", 60, 3600);
  if (!okIp || !okGlobal) return Response.json({ error: "Too many attempts. Try later." }, { status: 429 });

  const body = (await req.json().catch(() => ({}))) as { password?: unknown };
  const password = typeof body.password === "string" ? body.password.slice(0, 256) : "";

  if (!verifyPassword(password, process.env.ADMIN_PASSWORD_HASH)) {
    await new Promise((r) => setTimeout(r, 400));
    return Response.json({ error: "Incorrect password" }, { status: 401 });
  }

  const pending = randomBytes(24).toString("base64url");
  const enrolled = await getTotpSecret();
  if (enrolled) {
    await redis().set(`pre:${pending}`, JSON.stringify({}), { ex: 300 });
    return Response.json({ step: "code", pending });
  }

  // First-time setup: nothing is saved until a correct code is entered in step 2.
  const secret = newTotpSecret();
  await redis().set(`pre:${pending}`, JSON.stringify({ enrollSecret: secret }), { ex: 300 });
  const qr = await QRCode.toDataURL(otpauthUri(secret), { margin: 1, width: 220 });
  return Response.json({ step: "enroll", pending, qr, secret });
}
