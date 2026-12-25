import { hmacHex } from "@/lib/core/crypto";
import { loadRoutes } from "@/lib/apps/routes";
import { acquireLock, getEvent, saveEvent, type HubEvent } from "@/lib/core/store";

const BACKOFF_SECONDS = [60, 300, 900, 3600, 21600]; // after attempts 1..5
export const MAX_ATTEMPTS = BACKOFF_SECONDS.length + 1;

/** Signed delivery to the app. Receivers verify with examples/verify-hub-signature.ts. */
export async function attemptDelivery(id: string, opts: { force?: boolean } = {}): Promise<HubEvent | null> {
  if (!(await acquireLock(id, 30))) return null; // another worker has it
  const ev = await getEvent(id);
  if (!ev) return null;
  if (ev.status === "delivered" || ev.status === "unrouted") return ev;
  if (ev.status === "failed" && !opts.force) return ev;

  const route = loadRoutes().routes.get(ev.tag);
  ev.attempts += 1;
  ev.lastAttemptAt = Date.now();

  if (!route) {
    ev.status = "failed";
    ev.lastError = `No route configured for tag "${ev.tag}"`;
    await saveEvent(ev);
    return ev;
  }

  const ts = Math.floor(Date.now() / 1000).toString();
  const signature = hmacHex(route.secret, `${ts}.${ev.body}`);
  try {
    const res = await fetch(route.url, {
      method: "POST",
      redirect: "manual", // never follow redirects with signed payloads
      signal: AbortSignal.timeout(8000),
      headers: {
        "content-type": "application/json",
        "x-hub-event-id": ev.id,
        "x-hub-timestamp": ts,
        "x-hub-signature": `sha256=${signature}`,
      },
      body: ev.body,
    });
    if (res.status >= 200 && res.status < 300) {
      ev.status = "delivered";
      ev.deliveredAt = Date.now();
      ev.lastError = undefined;
      ev.nextAttemptAt = undefined;
    } else {
      throw new Error(`App responded ${res.status}`);
    }
  } catch (err) {
    ev.lastError = err instanceof Error ? err.message.slice(0, 300) : "Unknown error";
    if (ev.attempts >= MAX_ATTEMPTS) {
      ev.status = "failed";
      ev.nextAttemptAt = undefined;
    } else {
      ev.status = "pending";
      ev.nextAttemptAt = Date.now() + BACKOFF_SECONDS[ev.attempts - 1] * 1000;
    }
  }
  await saveEvent(ev);
  return ev;
}
