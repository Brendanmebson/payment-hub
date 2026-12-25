import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import { loadRoutes } from "@/lib/apps";
import { COOKIE_NAME, isAdmin } from "@/lib/auth";
import { listRecent } from "@/lib/store";

export const dynamic = "force-dynamic";

const fmt = (t?: number) => (t ? new Date(t).toISOString().replace("T", " ").slice(0, 19) + "Z" : "–");

const money = (e: { amountMinor?: number; currency?: string }) =>
  e.amountMinor === undefined ? "–" : `${(e.amountMinor / 100).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${e.currency ?? ""}`.trim();

export default async function Admin() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!(await isAdmin(await headers(), token))) redirect("/login");

  const events = await listRecent(100);
  const { routes, problems } = loadRoutes();

  return (
    <main>
      <header>
        <h1>Payment hub</h1>
        <a href="/admin/analytics">Payments &amp; totals →</a>
        <ActionButton url="/api/admin/logout" label="Sign out" redirectTo="/login" />
      </header>

      <h2>Routing table</h2>
      <div className="card scroll">
        <table>
          <thead><tr><th>Tag</th><th>Forwards to</th></tr></thead>
          <tbody>
            {[...routes.values()].map((r) => (
              <tr key={r.tag}><td className="mono">{r.tag}</td><td className="mono">{r.url}</td></tr>
            ))}
            {routes.size === 0 && <tr><td colSpan={2} className="muted">No apps configured.</td></tr>}
          </tbody>
        </table>
      </div>
      {problems.map((p) => <p key={p} className="warn">⚠ {p}</p>)}

      <h2>Last {events.length} events</h2>
      <div className="card scroll">
        <table>
          <thead><tr><th>Received</th><th>Provider</th><th>Event</th><th>Amount</th><th>App</th><th>tx_ref</th><th>Status</th><th>Tries</th><th /></tr></thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id}>
                <td className="mono">{fmt(e.receivedAt)}</td>
                <td>{e.provider ?? "flutterwave"}</td>
                <td>{e.event}</td>
                <td className="mono">{money(e)}{e.live === false && <span className="tag pending" style={{ marginLeft: 6 }}>test</span>}</td>
                <td className="mono">{e.tag || "–"}</td>
                <td className="mono">{e.txRef || "–"}</td>
                <td>
                  <span className={`tag ${e.status}`}>{e.status}</span>
                  {e.lastError && <div className="muted">{e.lastError}</div>}
                  {e.status === "pending" && <div className="muted">next {fmt(e.nextAttemptAt)}</div>}
                  <details><summary>payload</summary><pre className="mono">{e.body}</pre></details>
                </td>
                <td>{e.attempts}</td>
                <td>{(e.status === "pending" || e.status === "failed") && <ActionButton url="/api/admin/retry" body={{ id: e.id }} label="Retry now" />}</td>
              </tr>
            ))}
            {events.length === 0 && <tr><td colSpan={9} className="muted">Nothing received yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
