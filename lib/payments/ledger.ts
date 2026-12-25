import { redis, type HubEvent } from "@/lib/core/store";

/**
 * Long-lived payment ledger for analytics. Unlike events (30-day TTL, last 500), ledger rows
 * never expire. They hold no customer details: only amount, currency, app, reference and time.
 */
export type Payment = {
  id: string; // event id (sha256 of body)
  t: number; // received at (ms)
  provider: "flutterwave" | "paystack";
  app: string; // tag, "" if unrouted
  ref: string;
  amountMinor: number;
  currency: string;
  live: boolean; // false = test-mode payment
  ok: boolean; // provider says the charge succeeded
  status: string;
  channel: string;
  event: string;
};

const KEY = "ledger";
const MAX_ROWS = 50_000;
const SUCCESS = new Set(["success", "successful"]);

/** Called after a webhook is logged. Only charge events with an amount count as payments. */
export async function recordPayment(e: HubEvent): Promise<void> {
  if (e.amountMinor === undefined || !/^charge\./i.test(e.event)) return;
  const r = redis();
  // Same provider+reference+event+status = same payment, even if the provider resends a slightly different body.
  const dedupe = `ledger:seen:${e.provider ?? "flutterwave"}:${e.txRef || e.id}:${e.event}:${e.paymentStatus ?? ""}`;
  if (!(await r.set(dedupe, "1", { nx: true }))) return;
  const row: Payment = {
    id: e.id,
    t: e.receivedAt,
    provider: e.provider ?? "flutterwave",
    app: e.tag,
    ref: e.txRef,
    amountMinor: e.amountMinor,
    currency: e.currency ?? "",
    live: e.live !== false,
    ok: SUCCESS.has((e.paymentStatus ?? "").toLowerCase()),
    status: e.paymentStatus ?? "",
    channel: e.channel ?? "",
    event: e.event,
  };
  await r.zadd(KEY, { score: row.t, member: JSON.stringify(row) });
}

export type Filters = { from?: number; to?: number; app?: string; currency?: string; provider?: string; onlySuccessful?: boolean; mode?: Mode };
export type Mode = "live" | "test" | "all";
export const parseMode = (v: string | null | undefined): Mode => (v === "test" || v === "all" ? v : "live");

export async function queryPayments(f: Filters = {}): Promise<Payment[]> {
  const raw = await redis().zrange<unknown[]>(KEY, f.from ?? 0, f.to ?? Date.now() + 86_400_000, {
    byScore: true,
    offset: 0,
    count: MAX_ROWS,
  });
  const rows = raw.map((m) => (typeof m === "string" ? (JSON.parse(m) as Payment) : (m as Payment)));
  return rows.filter(
    (p) =>
      (!f.app || p.app === f.app) &&
      (!f.currency || p.currency === f.currency) &&
      (!f.provider || p.provider === f.provider) &&
      (f.mode === "all" || (f.mode === "test" ? p.live === false : p.live !== false)) &&
      (!f.onlySuccessful || p.ok),
  );
}

export type Bucket = { key: string; count: number; totalMinor: number };
export type CurrencySummary = {
  currency: string;
  count: number;
  totalMinor: number;
  averageMinor: number;
  byDay: Bucket[];
  byApp: Bucket[];
  byChannel: Bucket[];
  byAmount: Bucket[]; // "N payments of exactly X"
};

const bucketBy = (rows: Payment[], keyOf: (p: Payment) => string, sort: "key" | "count"): Bucket[] => {
  const m = new Map<string, Bucket>();
  for (const p of rows) {
    const key = keyOf(p);
    const b = m.get(key) ?? { key, count: 0, totalMinor: 0 };
    b.count += 1;
    b.totalMinor += p.amountMinor;
    m.set(key, b);
  }
  const list = [...m.values()];
  return sort === "key" ? list.sort((a, b) => a.key.localeCompare(b.key)) : list.sort((a, b) => b.count - a.count || b.totalMinor - a.totalMinor);
};

/** Summaries are per currency. Different currencies are never added together. */
export function summarize(rows: Payment[]): CurrencySummary[] {
  const ok = rows.filter((p) => p.ok);
  const currencies = [...new Set(ok.map((p) => p.currency))].sort();
  return currencies.map((currency) => {
    const r = ok.filter((p) => p.currency === currency);
    const totalMinor = r.reduce((s, p) => s + p.amountMinor, 0);
    return {
      currency,
      count: r.length,
      totalMinor,
      averageMinor: Math.round(totalMinor / r.length),
      byDay: bucketBy(r, (p) => new Date(p.t).toISOString().slice(0, 10), "key"),
      byApp: bucketBy(r, (p) => p.app || "(unrouted)", "count"),
      byChannel: bucketBy(r, (p) => p.channel || "(unknown)", "count"),
      byAmount: bucketBy(r, (p) => String(p.amountMinor), "count").slice(0, 20),
    };
  });
}

export const major = (minor: number) => (minor / 100).toFixed(2);

/** Neutralise spreadsheet formula injection and quote when needed. */
const cell = (v: string | number | boolean): string => {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(rows: Payment[]): string {
  const head = ["date_utc", "provider", "app", "reference", "amount", "amount_minor", "currency", "mode", "successful", "status", "channel", "event", "id"];
  const lines = rows.map((p) =>
    [new Date(p.t).toISOString(), p.provider, p.app, p.ref, major(p.amountMinor), p.amountMinor, p.currency, p.live === false ? "test" : "live", p.ok, p.status, p.channel, p.event, p.id].map(cell).join(","),
  );
  return [head.join(","), ...lines].join("\n") + "\n";
}

/** Parse "YYYY-MM-DD" (UTC). `endOfDay` makes a "to" date inclusive. */
export function parseDate(v: string | null | undefined, endOfDay = false): number | undefined {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  const t = Date.parse(v + "T00:00:00Z");
  return Number.isNaN(t) ? undefined : endOfDay ? t + 86_400_000 - 1 : t;
}
