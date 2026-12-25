import { COOKIE_NAME, isAdmin, readCookie, sameOrigin } from "@/lib/auth/session";
import { attemptDelivery } from "@/lib/payments/forward";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  if (!sameOrigin(req.headers) || !(await isAdmin(req.headers, readCookie(req.headers, COOKIE_NAME)))) {
    return new Response("Forbidden", { status: 403 });
  }
  const { id } = (await req.json().catch(() => ({}))) as { id?: unknown };
  if (typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id)) return Response.json({ error: "Bad id" }, { status: 400 });
  const ev = await attemptDelivery(id, { force: true });
  return Response.json({ status: ev?.status ?? "busy", error: ev?.lastError });
}
