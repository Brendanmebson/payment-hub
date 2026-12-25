// Drop into each app, e.g. app/api/internal/flutterwave/route.ts (Next.js).
// Set MAILCO_HUB_SECRET here to the SAME value as the hub's MAILCO_HUB_SECRET.
import { createHmac, timingSafeEqual } from "node:crypto";

const SECRET = process.env.HUB_SECRET!;
const MAX_SKEW_SECONDS = 300;

export async function POST(req: Request) {
  const raw = await req.text(); // verify the RAW body, before JSON.parse
  const ts = req.headers.get("x-hub-timestamp") ?? "";
  const sig = req.headers.get("x-hub-signature") ?? "";
  const eventId = req.headers.get("x-hub-event-id") ?? "";

  if (!SECRET || Math.abs(Date.now() / 1000 - Number(ts)) > MAX_SKEW_SECONDS) return new Response("Unauthorized", { status: 401 });

  const expected = Buffer.from("sha256=" + createHmac("sha256", SECRET).update(`${ts}.${raw}`).digest("hex"));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return new Response("Unauthorized", { status: 401 });

  // The hub retries, so make this idempotent: skip if eventId was already processed.
  // if (await alreadyProcessed(eventId)) return Response.json({ ok: true });

  const payload = JSON.parse(raw);
  // IMPORTANT: re-verify the payment with Flutterwave's API (GET /v3/transactions/:id/verify)
  // and check amount/currency/tx_ref before fulfilling the order.
  void payload; void eventId;

  return Response.json({ ok: true }); // any 2xx marks it delivered
}
