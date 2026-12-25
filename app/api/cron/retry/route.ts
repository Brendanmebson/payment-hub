import { safeEqual } from "@/lib/core/crypto";
import { attemptDelivery } from "@/lib/payments/forward";
import { dueIds } from "@/lib/core/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || secret.length < 32 || !safeEqual(auth, `Bearer ${secret}`)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const ids = await dueIds(25);
  const results = await Promise.allSettled(ids.map((id) => attemptDelivery(id)));
  return Response.json({ processed: ids.length, failed: results.filter((r) => r.status === "rejected").length });
}
