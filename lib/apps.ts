export type AppRoute = { tag: string; url: string; secret: string };

const TAG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function loadRoutes(): { routes: Map<string, AppRoute>; problems: string[] } {
  const routes = new Map<string, AppRoute>();
  const problems: string[] = [];
  const tags = (process.env.HUB_APPS ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
  for (const tag of tags) {
    if (!TAG_RE.test(tag)) {
      problems.push(`Invalid tag "${tag}"`);
      continue;
    }
    const key = tag.toUpperCase().replace(/-/g, "_");
    const url = process.env[`${key}_FORWARD_URL`];
    const secret = process.env[`${key}_HUB_SECRET`];
    if (!url || !secret) {
      problems.push(`${tag}: set ${key}_FORWARD_URL and ${key}_HUB_SECRET`);
      continue;
    }
    if (secret.length < 32) {
      problems.push(`${tag}: ${key}_HUB_SECRET must be at least 32 characters`);
      continue;
    }
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      problems.push(`${tag}: ${key}_FORWARD_URL is not a valid URL`);
      continue;
    }
    const local = process.env.NODE_ENV !== "production" && parsed.hostname === "localhost";
    if (parsed.protocol !== "https:" && !local) {
      problems.push(`${tag}: ${key}_FORWARD_URL must use https`);
      continue;
    }
    routes.set(tag, { tag, url: parsed.toString(), secret });
  }
  return { routes, problems };
}

/** Pull the app tag from a Flutterwave payload: tx_ref prefix first ("mailco_123"), then meta.app. */
export function extractTag(payload: unknown): { tag: string; txRef: string } {
  const root = (payload ?? {}) as Record<string, any>;
  const data = (root.data && typeof root.data === "object" ? root.data : root) as Record<string, any>;
  const txRef = String(data.tx_ref ?? data.txRef ?? root.txRef ?? "").slice(0, 200);

  const prefix = txRef.includes("_") ? txRef.split("_")[0].toLowerCase() : "";
  if (TAG_RE.test(prefix)) return { tag: prefix, txRef };

  const meta = data.meta ?? data.meta_data ?? root.meta ?? root.meta_data;
  let fromMeta: unknown;
  if (Array.isArray(meta)) {
    fromMeta = meta.find((m) => m?.metaname === "app" || m?.name === "app")?.metavalue;
  } else if (meta && typeof meta === "object") {
    fromMeta = (meta as Record<string, unknown>).app;
  }
  const tag = typeof fromMeta === "string" ? fromMeta.trim().toLowerCase() : "";
  return { tag: TAG_RE.test(tag) ? tag : "", txRef };
}

/** Paystack: tag from data.reference prefix ("mailco_123"), then data.metadata.app (object or JSON string). */
export function extractPaystackTag(payload: unknown): { tag: string; txRef: string } {
  const root = (payload ?? {}) as Record<string, any>;
  const data = (root.data && typeof root.data === "object" ? root.data : {}) as Record<string, any>;
  const txRef = String(data.reference ?? "").slice(0, 200);

  const prefix = txRef.includes("_") ? txRef.split("_")[0].toLowerCase() : "";
  if (TAG_RE.test(prefix)) return { tag: prefix, txRef };

  let meta: unknown = data.metadata;
  if (typeof meta === "string") {
    try { meta = JSON.parse(meta); } catch { meta = undefined; }
  }
  const fromMeta = meta && typeof meta === "object" ? (meta as Record<string, unknown>).app : undefined;
  const tag = typeof fromMeta === "string" ? fromMeta.trim().toLowerCase() : "";
  return { tag: TAG_RE.test(tag) ? tag : "", txRef };
}
