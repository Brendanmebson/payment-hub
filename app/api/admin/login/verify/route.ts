import { COOKIE_NAME, clientIp, createSession, ipAllowed, sameOrigin, withinLimit } from "@/lib/auth/session";
import { getPending, getTotpSecret } from "@/lib/auth/mfa";
import { redis } from "@/lib/core/store";
import { verifyTotp } from "@/lib/auth/totp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bad = (msg = "Incorrect code", status = 401) => Response.json({ error: msg }, { status });

/** Step 2: authenticator code. Needs a valid pending ticket from step 1. */
export async function POST(req: Request) {
  if (!ipAllowed(req.headers) || !sameOrigin(req.headers)) return new Response("Forbidden", { status: 403 });

  const ip = clientIp(req.headers);
  const okIp = await withinLimit(`rl:login:ip:${ip}`, 10, 900);
  const okGlobal = await withinLimit("rl:login:global", 60, 3600);
  if (!okIp || !okGlobal) return bad("Too many attempts. Try later.", 429);

  const body = (await req.json().catch(() => ({}))) as { pending?: unknown; code?: unknown };
  const pending = typeof body.pending === "string" ? body.pending : "";
  const code = typeof body.code === "string" ? body.code.replace(/\s/g, "") : "";
  if (!/^[A-Za-z0-9_-]{32}$/.test(pending)) return bad("Session expired. Start again.", 400);

  // 5 code tries per ticket, then it is burned.
  if (!(await withinLimit(`pre:tries:${pending}`, 5, 300))) {
    await redis().del(`pre:${pending}`);
    return bad("Too many wrong codes. Start again.", 429);
  }
  const ticket = await getPending(pending);
  if (!ticket) return bad("Session expired. Start again.", 400);

  const existing = await getTotpSecret();
  if (ticket.enrollSecret && existing) return bad("Already set up. Start again.", 400); // lost an enrol race
  const secret = ticket.enrollSecret ?? existing;
  const counter = verifyTotp(secret ?? undefined, code);
  if (counter === null) {
    await new Promise((r) => setTimeout(r, 300));
    return bad();
  }

  // One-time use per code.
  if ((await redis().set(`totp:${counter}`, "1", { nx: true, ex: 120 })) !== "OK") return bad();

  // First-time setup completes only now, and can never be overwritten.
  if (ticket.enrollSecret && (await redis().set("admin:totp", ticket.enrollSecret, { nx: true })) !== "OK") {
    return bad("Already set up. Start again.", 400);
  }

  await redis().del(`pre:${pending}`);
  await redis().del(`rl:login:ip:${ip}`);
  const res = Response.json({ ok: true });
  res.headers.append(
    "Set-Cookie",
    `${COOKIE_NAME}=${await createSession()}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${60 * 60 * 8}`,
  );
  return res;
}
