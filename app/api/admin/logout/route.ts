import { COOKIE_NAME, destroySession, readCookie, sameOrigin } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req.headers)) return new Response("Forbidden", { status: 403 });
  await destroySession(readCookie(req.headers, COOKIE_NAME));
  const res = Response.json({ ok: true });
  res.headers.append("Set-Cookie", `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`);
  return res;
}
