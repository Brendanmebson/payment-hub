import { Redis } from "@upstash/redis";

/** Dev-only in-memory stand-in so the hub runs locally without Upstash. Never used in production. */
function memoryRedis(): Redis {
  const g = globalThis as any;
  const kv: Map<string, any> = (g.__memKv ??= new Map());
  const exp: Map<string, number> = (g.__memExp ??= new Map());
  const alive = (k: string) => {
    const t = exp.get(k);
    if (t && t < Date.now()) { kv.delete(k); exp.delete(k); }
    return kv.has(k);
  };
  const arr = (k: string): string[] => (alive(k) ? kv.get(k) : (kv.set(k, []), kv.get(k)));
  const api = {
    async set(k: string, v: any, o?: { nx?: boolean; ex?: number }) {
      if (o?.nx && alive(k)) return null;
      kv.set(k, v);
      if (o?.ex) exp.set(k, Date.now() + o.ex * 1000);
      return "OK";
    },
    async get(k: string) { return alive(k) ? kv.get(k) : null; },
    async del(k: string) { kv.delete(k); return 1; },
    async incr(k: string) { const n = (alive(k) ? kv.get(k) : 0) + 1; kv.set(k, n); return n; },
    async expire(k: string, s: number) { if (!alive(k)) return 0; exp.set(k, Date.now() + s * 1000); return 1; },
    async lpush(k: string, v: string) { arr(k).unshift(v); return 1; },
    async ltrim(k: string, a: number, b: number) { kv.set(k, arr(k).slice(a, b + 1)); return "OK"; },
    async lrange(k: string, a: number, b: number) { return arr(k).slice(a, b + 1); },
    async zadd(k: string, m: { score: number; member: string }) {
      const z = (kv.get(k) ?? new Map()) as Map<string, number>; z.set(m.member, m.score); kv.set(k, z); return 1;
    },
    async zrem(k: string, m: string) { (kv.get(k) as Map<string, number> | undefined)?.delete(m); return 1; },
    async zrange(k: string, min: number, max: number, o: { count: number }) {
      const z = (kv.get(k) ?? new Map()) as Map<string, number>;
      return [...z].filter(([, sc]) => sc >= min && sc <= max).sort((x, y) => x[1] - y[1]).slice(0, o.count).map(([m]) => m);
    },
  };
  return api as unknown as Redis;
}

let client: Redis | undefined;
export function redis(): Redis {
  if (!client) {
    const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
    if (!url || !token) {
      if (process.env.NODE_ENV === "production") throw new Error("Redis is not configured");
      return memoryRedis();
    }
    client = new Redis({ url, token });
  }
  return client;
}

export type EventStatus = "pending" | "delivered" | "failed" | "unrouted";

export type Provider = "flutterwave" | "paystack";

export type HubEvent = {
  id: string;
  /** Older events (before Paystack support) have no provider and are Flutterwave. */
  provider?: Provider;
  /** Amount in minor units (kobo/pesewas/cents), so sums never hit float errors. */
  amountMinor?: number;
  currency?: string;
  /** Provider's own transaction status, e.g. "success". */
  paymentStatus?: string;
  channel?: string;
  /** false = test-mode payment. Missing on older events (treated as live). */
  live?: boolean;
  receivedAt: number;
  event: string;
  txRef: string;
  tag: string;
  status: EventStatus;
  attempts: number;
  lastError?: string;
  lastAttemptAt?: number;
  nextAttemptAt?: number;
  deliveredAt?: number;
  body: string;
};

const TTL = 60 * 60 * 24 * 30; // keep events 30 days (they contain customer data)
const evtKey = (id: string) => `evt:${id}`;

/** Returns false if an event with this id already exists (duplicate delivery from Flutterwave). */
export async function createEvent(e: HubEvent): Promise<boolean> {
  const r = redis();
  const ok = await r.set(evtKey(e.id), JSON.stringify(e), { nx: true, ex: TTL });
  if (!ok) return false;
  await r.lpush("evts", e.id);
  await r.ltrim("evts", 0, 499);
  if (e.status === "pending") await r.zadd("pending", { score: e.nextAttemptAt ?? Date.now(), member: e.id });
  return true;
}

export async function getEvent(id: string): Promise<HubEvent | null> {
  const v = await redis().get<HubEvent | string>(evtKey(id));
  if (!v) return null;
  return typeof v === "string" ? (JSON.parse(v) as HubEvent) : v;
}

export async function saveEvent(e: HubEvent): Promise<void> {
  const r = redis();
  await r.set(evtKey(e.id), JSON.stringify(e), { ex: TTL });
  if (e.status === "pending") await r.zadd("pending", { score: e.nextAttemptAt ?? Date.now(), member: e.id });
  else await r.zrem("pending", e.id);
}

export async function listRecent(n: number): Promise<HubEvent[]> {
  const ids = await redis().lrange<string>("evts", 0, n - 1);
  const items = await Promise.all(ids.map(getEvent));
  return items.filter((x): x is HubEvent => x !== null);
}

export async function dueIds(limit: number): Promise<string[]> {
  return redis().zrange<string[]>("pending", 0, Date.now(), { byScore: true, offset: 0, count: limit });
}

export async function acquireLock(key: string, seconds: number): Promise<boolean> {
  return (await redis().set(`lock:${key}`, "1", { nx: true, ex: seconds })) === "OK";
}
