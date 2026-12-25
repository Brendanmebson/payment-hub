import { safeEqual } from "@/lib/core/crypto";
import { extractTag } from "@/lib/apps/routes";
import { flutterwaveHashes } from "@/lib/payments/providers";
import { ingest, MAX_BODY, parseFlutterwaveFields } from "@/lib/payments/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  const hashes = flutterwaveHashes();
  if (hashes.length === 0) return new Response("Not configured", { status: 500 });

  // 1. Authenticate: shared secret hash from Flutterwave (constant-time compare).
  const sent = req.headers.get("verif-hash");
  // Test and live hashes can both be configured; the one that matches decides the mode.
  const match = sent ? hashes.find((h) => safeEqual(sent, h.value)) : undefined;
  if (!match) return new Response("Unauthorized", { status: 401 });

  // 2. Read a bounded body.
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return new Response("Too large", { status: 413 });
  const raw = await req.text();
  if (raw.length > MAX_BODY) return new Response("Too large", { status: 413 });

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  // 3. Route by app tag, log, ack, forward.
  return ingest("flutterwave", payload, raw, { ...extractTag(payload), ...parseFlutterwaveFields(payload), live: match.live });
}

// Everything else: no information leak.
export const GET = () => new Response("Not found", { status: 404 });
