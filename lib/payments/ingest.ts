import { after } from "next/server";
import { sha256 } from "@/lib/core/crypto";
import { loadRoutes } from "@/lib/apps/routes";
import { attemptDelivery } from "@/lib/payments/forward";
import { recordPayment } from "@/lib/payments/ledger";
import { createEvent, type HubEvent, type Provider } from "@/lib/core/store";

export const MAX_BODY = 256 * 1024;

type Parsed = { tag: string; txRef: string; amountMinor?: number; currency?: string; paymentStatus?: string; channel?: string; live?: boolean };

const str = (v: unknown, max: number) => (typeof v === "string" && v ? v.slice(0, max) : undefined);

/** Paystack sends amount already in minor units (kobo, pesewas, cents). */
export function parsePaystackFields(payload: any): Pick<Parsed, "amountMinor" | "currency" | "paymentStatus" | "channel" | "live"> {
  const d = payload?.data ?? {};
  const amount = Number(d.amount);
  return {
    amountMinor: Number.isFinite(amount) ? Math.round(amount) : undefined,
    currency: str(d.currency, 8)?.toUpperCase(),
    paymentStatus: str(d.status, 40),
    channel: str(d.channel, 40),
    live: d.domain === "test" ? false : true, // Paystack tags each transaction with domain "test" | "live"
  };
}

/** Flutterwave sends amount in major units (e.g. 5000.5), so convert to minor units. */
export function parseFlutterwaveFields(payload: any): Pick<Parsed, "amountMinor" | "currency" | "paymentStatus" | "channel" | "live"> {
  const d = payload?.data ?? payload ?? {};
  const amount = Number(d.amount);
  return {
    amountMinor: Number.isFinite(amount) ? Math.round(amount * 100) : undefined,
    currency: str(d.currency, 8)?.toUpperCase(),
    paymentStatus: str(d.status, 40),
    channel: str(d.payment_type, 40),
    live: true, // overridden by the route: the secret hash that matched decides test vs live
  };
}

/** Shared tail of every provider route: build the record, log it, ack, forward after the response. */
export async function ingest(provider: Provider, payload: any, raw: string, parsed: Parsed): Promise<Response> {
  const routed = parsed.tag !== "" && loadRoutes().routes.has(parsed.tag);
  const now = Date.now();
  const rec: HubEvent = {
    id: sha256(raw).toString("hex"), // identical resends dedupe to one record
    provider,
    receivedAt: now,
    event: String(payload?.event ?? payload?.["event.type"] ?? "unknown").slice(0, 100),
    txRef: parsed.txRef,
    tag: parsed.tag,
    amountMinor: parsed.amountMinor,
    currency: parsed.currency,
    paymentStatus: parsed.paymentStatus,
    channel: parsed.channel,
    live: parsed.live,
    status: routed ? "pending" : "unrouted",
    attempts: 0,
    nextAttemptAt: routed ? now : undefined,
    lastError: routed ? undefined : parsed.tag ? `No route for tag "${parsed.tag}"` : "No app tag found",
    body: raw,
  };

  // Log first. If this fails we return 500 so the provider resends.
  let created: boolean;
  try {
    created = await createEvent(rec);
  } catch (err) {
    console.error("hub: failed to log event", err);
    return new Response("Storage error", { status: 500 });
  }

  // Ledger failure must never turn into a 500: the event is already logged and would be dedupe-dropped on resend.
  if (created) await recordPayment(rec).catch((err) => console.error("hub: ledger write failed", err));

  if (created && routed) after(() => attemptDelivery(rec.id).catch((e) => console.error("hub: forward error", e)));
  return Response.json({ ok: true });
}
