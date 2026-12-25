import { COOKIE_NAME, isAdmin, readCookie, sameOrigin } from "@/lib/auth/session";
import { loadRoutes } from "@/lib/apps/routes";
import { cleanProduct, getProduct, saveProduct } from "@/lib/apps/products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req.headers) || !(await isAdmin(req.headers, readCookie(req.headers, COOKIE_NAME)))) {
    return new Response("Forbidden", { status: 403 });
  }
  if (Number(req.headers.get("content-length") ?? 0) > 300_000) return Response.json({ error: "Too large" }, { status: 413 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const tag = typeof body.tag === "string" ? body.tag : "";
  if (!loadRoutes().routes.has(tag)) return Response.json({ error: "Unknown app" }, { status: 404 });

  const clean = cleanProduct(tag, body, await getProduct(tag));
  if (typeof clean === "string") return Response.json({ error: clean }, { status: 400 });
  await saveProduct(clean);
  return Response.json({ ok: true });
}
