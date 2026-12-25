import { COOKIE_NAME, clientIp, isAdmin, readCookie, sameOrigin, withinLimit } from "@/lib/auth/session";
import { redis } from "@/lib/core/store";
import { verifyTotp } from "@/lib/auth/totp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Step 2: enter a code from the NEW authenticator entry. Only then is the old secret replaced. */
export async function POST(req: Request) {
  if (!sameOrigin(req.headers) || !(await isAdmin(req.headers, readCookie(req.headers, COOKIE_NAME)))) {
    return new Response("Forbidden", { status: 403 });
  }
  if (process.env.ADMIN_TOTP_SECRET) return Response.json({ error: "The 2FA key is fixed by ADMIN_TOTP_SECRET." }, { status: 409 });
  if (!(await withinLimit(`rl:2fa:${clientIp(req.headers)}`, 8, 900))) return Response.json({ error: "Too many attempts. Try later." }, { status: 429 });

  const body = (await req.json().catch(() => ({}))) as { pending?: unknown; code?: unknown };
  const pending = typeof body.pending === "string" ? body.pending : "";
  const code = typeof body.code === "string" ? body.code.replace(/\s/g, "") : "";
  if (!/^[A-Za-z0-9_-]{32}$/.test(pending)) return Response.json({ error: "Expired. Start again." }, { status: 400 });

  const secret = await redis().get<string>(`rot:${pending}`);
  if (!secret) return Response.json({ error: "Expired. Start again." }, { status: 400 });

  const counter = verifyTotp(secret, code);
  if (counter === null) {
    await new Promise((r) => setTimeout(r, 300));
    return Response.json({ error: "Incorrect code. Check you scanned the new QR code." }, { status: 401 });
  }
  await redis().set(`totp:${counter}`, "1", { nx: true, ex: 120 });
  await redis().set("admin:totp", secret); // replaces the old one
  await redis().del(`rot:${pending}`);
  return Response.json({ ok: true });
}
