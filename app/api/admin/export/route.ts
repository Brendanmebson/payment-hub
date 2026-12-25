import { COOKIE_NAME, ipAllowed, isAdmin, readCookie } from "@/lib/auth/session";
import { safeEqual } from "@/lib/core/crypto";
import { parseDate, parseMode, queryPayments, toCsv } from "@/lib/payments/ledger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/admin/export?format=csv|json&from=YYYY-MM-DD&to=YYYY-MM-DD&app=&currency=&provider=&mode=live|test|all&all=1
 * Auth: signed-in dashboard session, or `Authorization: Bearer $EXPORT_TOKEN` for scripts.
 * By default only live, successful payments (mode=live); pass all=1 to include failed/abandoned charges.
 */
export async function GET(req: Request) {
  const token = process.env.EXPORT_TOKEN;
  const bearer = token && token.length >= 32 && ipAllowed(req.headers) && safeEqual(req.headers.get("authorization") ?? "", `Bearer ${token}`);
  if (!bearer && !(await isAdmin(req.headers, readCookie(req.headers, COOKIE_NAME)))) return new Response("Forbidden", { status: 403 });

  const q = new URL(req.url).searchParams;
  const rows = await queryPayments({
    from: parseDate(q.get("from")),
    to: parseDate(q.get("to"), true),
    app: q.get("app")?.toLowerCase() || undefined,
    currency: q.get("currency")?.toUpperCase() || undefined,
    provider: q.get("provider") || undefined,
    mode: parseMode(q.get("mode")),
    onlySuccessful: q.get("all") !== "1",
  });

  if (q.get("format") === "json") return Response.json({ count: rows.length, payments: rows });
  return new Response(toCsv(rows), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="payments.csv"' },
  });
}
