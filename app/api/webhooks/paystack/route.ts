import { safeEqual, hmacSha512Hex } from "@/lib/core/crypto";
import { extractPaystackTag } from "@/lib/apps/routes";
import { ingest, MAX_BODY, parsePaystackFields } from "@/lib/payments/ingest";
import { paystackKeys } from "@/lib/payments/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  const keys = paystackKeys();
  if (keys.length === 0) return new Response("Not configured", { status: 500 });

  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return new Response("Too large", { status: 413 });
  const raw = await req.text();
  if (raw.length > MAX_BODY) return new Response("Too large", { status: 413 });

  // Paystack signs the RAW body: HMAC-SHA512 with your secret key, hex, in x-paystack-signature.
  const sent = req.headers.get("x-paystack-signature");
  // Try every configured key (test and live); the one that matches decides the mode.
  const match = sent ? keys.find((k) => safeEqual(sent.toLowerCase(), hmacSha512Hex(k.value, raw))) : undefined;
  if (!match) return new Response("Unauthorized", { status: 401 });

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  return ingest("paystack", payload, raw, { ...extractPaystackTag(payload), ...parsePaystackFields(payload), live: match.live });
}

export const GET = () => new Response("Not found", { status: 404 });
