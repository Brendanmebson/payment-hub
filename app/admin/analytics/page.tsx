import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_NAME, isAdmin } from "@/lib/auth";
import { parseDate, parseMode, queryPayments, summarize, type Bucket } from "@/lib/ledger";

export const dynamic = "force-dynamic";

type Search = { from?: string; to?: string; app?: string; currency?: string; mode?: string };

const money = (minor: number, cur: string) =>
  `${(minor / 100).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;

function Table({ title, rows, cur, keyLabel }: { title: string; rows: Bucket[]; cur: string; keyLabel: string }) {
  return (
    <div className="card scroll">
      <table>
        <caption className="muted" style={{ textAlign: "left", padding: "9px 12px" }}>{title}</caption>
        <thead><tr><th>{keyLabel}</th><th>Payments</th><th>Total</th></tr></thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.key}>
              <td className="mono">{keyLabel === "Amount" ? money(Number(b.key), cur) : b.key}{keyLabel === "Amount" && <CopyButton text={(Number(b.key) / 100).toFixed(2)} label="amount" />}</td>
              <td>{b.count}</td>
              <td className="mono">{money(b.totalMinor, cur)}<CopyButton text={(b.totalMinor / 100).toFixed(2)} label="total" /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function Analytics({ searchParams }: { searchParams: Promise<Search> }) {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!(await isAdmin(await headers(), token))) redirect("/login");

  const sp = await searchParams;
  const filters = {
    from: parseDate(sp.from),
    to: parseDate(sp.to, true),
    app: sp.app?.trim().toLowerCase() || undefined,
    currency: sp.currency?.trim().toUpperCase() || undefined,
    mode: parseMode(sp.mode),
  };
  const rows = await queryPayments(filters);
  const summaries = summarize(rows);
  const failed = rows.filter((p) => !p.ok).length;
  const host = (await headers()).get("x-forwarded-host") ?? (await headers()).get("host") ?? "<your-hub-domain>";
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => typeof v === "string" && v)).toString();

  return (
    <main>
      <header>
        <h1>Payments{filters.mode !== "live" && <span className="tag pending" style={{ marginLeft: 10 }}>{filters.mode === "test" ? "TEST DATA" : "LIVE + TEST"}</span>}</h1>
        <Link href="/admin">← Events</Link>
      </header>

      <form method="get" className="card" style={{ display: "flex", gap: 12, flexWrap: "wrap", padding: 16, marginTop: 20, alignItems: "end" }}>
        <div><label htmlFor="from">From (UTC)</label><input id="from" type="date" name="from" defaultValue={sp.from} /></div>
        <div><label htmlFor="to">To (UTC)</label><input id="to" type="date" name="to" defaultValue={sp.to} /></div>
        <div><label htmlFor="app">App</label><input id="app" name="app" placeholder="mailco" defaultValue={sp.app} /></div>
        <div><label htmlFor="currency">Currency</label><input id="currency" name="currency" placeholder="NGN" defaultValue={sp.currency} /></div>
        <div>
          <label htmlFor="mode">Mode</label>
          <select id="mode" name="mode" defaultValue={filters.mode}>
            <option value="live">Live</option><option value="test">Test</option><option value="all">All</option>
          </select>
        </div>
        <button className="primary" type="submit">Apply</button>
      </form>

      <p className="muted">
        Export:{" "}
        <a href={`/api/admin/export?format=csv&${qs}`}>CSV</a> · <a href={`/api/admin/export?format=json&${qs}`}>JSON</a>
        <CopyButton text={`curl -H "Authorization: Bearer $EXPORT_TOKEN" "https://${host}/api/admin/export?format=json&${qs}"`} label="export command">Copy curl command</CopyButton>
        {" "}· {rows.length} charge events{failed ? `, ${failed} not successful (excluded from totals)` : ""}
      </p>

      {summaries.length === 0 && <p className="muted">No successful payments in this range yet. Only payments received after the ledger was added are counted.</p>}

      {summaries.map((s) => (
        <section key={s.currency}>
          <h2>{s.currency || "(no currency)"}</h2>
          <div className="card" style={{ display: "flex", gap: 32, padding: 16, flexWrap: "wrap" }}>
            <div><div className="muted">Total</div><strong style={{ fontSize: 22 }}>{money(s.totalMinor, s.currency)}</strong><CopyButton text={(s.totalMinor / 100).toFixed(2)} label="total" /></div>
            <div><div className="muted">Payments</div><strong style={{ fontSize: 22 }}>{s.count}</strong><CopyButton text={String(s.count)} label="payment count" /></div>
            <div><div className="muted">Average</div><strong style={{ fontSize: 22 }}>{money(s.averageMinor, s.currency)}</strong><CopyButton text={(s.averageMinor / 100).toFixed(2)} label="average" /></div>
          </div>
          <div style={{ display: "grid", gap: 16, marginTop: 16, gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
            <Table title="By amount: how many payments were exactly this much" rows={s.byAmount} cur={s.currency} keyLabel="Amount" />
            <Table title="By app" rows={s.byApp} cur={s.currency} keyLabel="App" />
            <Table title="By channel" rows={s.byChannel} cur={s.currency} keyLabel="Channel" />
            <Table title="By day (UTC)" rows={[...s.byDay].reverse()} cur={s.currency} keyLabel="Date" />
          </div>
        </section>
      ))}
    </main>
  );
}
