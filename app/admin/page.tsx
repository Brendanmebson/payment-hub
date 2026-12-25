import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import { CopyButton } from "@/components/CopyButton";
import { loadRoutes } from "@/lib/apps";
import { COOKIE_NAME, isAdmin } from "@/lib/auth";
import { flutterwaveHashes, paystackKeys } from "@/lib/providers";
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

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const base = host ? `https://${host}` : "https://<your-hub-domain>";
  const count = (st: string) => events.filter((e) => e.status === st).length;
  const testCount = events.filter((e) => e.live === false).length;
  const ps = paystackKeys();
  const fw = flutterwaveHashes();
  const has = (list: { live: boolean }[], live: boolean) => list.some((c) => c.live === live);
  const webhooks = [
    { name: "Paystack", url: `${base}/api/webhooks/paystack`, creds: ps, hint: "Paystack → Settings → API Keys & Webhooks (set it for Test and for Live)" },
    { name: "Flutterwave", url: `${base}/api/webhooks/flutterwave`, creds: fw, hint: "Flutterwave → Settings → Webhooks (secret hash = your FLUTTERWAVE_SECRET_HASH_TEST / _LIVE value)" },
  ];

  return (
    <main>
      <header>
        <h1>Payment hub</h1>
        <a href="/admin/analytics">Payments &amp; totals →</a>
        <ActionButton url="/api/admin/logout" label="Sign out" redirectTo="/login" />
      </header>

      <div className="stats">
        <div className="card stat"><div className="n">{events.length}</div><div className="l">Recent events</div></div>
        <div className="card stat"><div className="n delivered">{count("delivered")}</div><div className="l">Delivered</div></div>
        <div className="card stat"><div className="n pending">{count("pending")}</div><div className="l">Pending retry</div></div>
        <div className="card stat"><div className="n failed">{count("failed")}</div><div className="l">Failed</div></div>
        <div className="card stat"><div className="n unrouted">{count("unrouted")}</div><div className="l">Unrouted (no tag)</div></div>
        <div className="card stat"><div className="n">{testCount}</div><div className="l">Test-mode</div></div>
      </div>
      {count("unrouted") > 0 && <p className="hint">Unrouted means the payment reference had no app tag, so nothing was forwarded. Start each reference with the app tag, like <code>mailco_123</code>.</p>}

      <h2>Webhook URLs</h2>
      <div className="card">
        {webhooks.map((w) => (
          <div className="info" key={w.name}>
            <div className="k">{w.name}</div>
            <div className="v">
              <span className="mono">{w.url}</span><CopyButton text={w.url} label={`${w.name} webhook URL`} />
              <div style={{ marginTop: 4 }}>
                <span className={`chip ${has(w.creds, false) ? "ok" : "off"}`}>test {has(w.creds, false) ? "configured" : "not set"}</span>
                <span className={`chip ${has(w.creds, true) ? "ok" : "off"}`}>live {has(w.creds, true) ? "configured" : "not set"}</span>
              </div>
              <div className="hint" style={{ marginTop: 0 }}>{w.hint}</div>
            </div>
          </div>
        ))}
      </div>

      <h2>Routing table</h2>
      <div className="card scroll">
        <table>
          <thead><tr><th>Tag</th><th>Forwards to</th></tr></thead>
          <tbody>
            {[...routes.values()].map((r) => (
              <tr key={r.tag}><td className="mono">{r.tag}<CopyButton text={r.tag} label="tag" /></td><td className="mono">{r.url}<CopyButton text={r.url} label="forward URL" /></td></tr>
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
                <td className="mono">{money(e)}{e.amountMinor !== undefined && <CopyButton text={(e.amountMinor / 100).toFixed(2)} label="amount" />}{e.live === false && <span className="tag pending" style={{ marginLeft: 6 }}>test</span>}</td>
                <td className="mono">{e.tag || "–"}</td>
                <td className="mono">{e.txRef || "–"}{e.txRef && <CopyButton text={e.txRef} label="reference" />}</td>
                <td>
                  <span className={`tag ${e.status}`}>{e.status}</span>
                  {e.lastError && <div className="muted">{e.lastError}</div>}
                  {e.status === "pending" && <div className="muted">next {fmt(e.nextAttemptAt)}</div>}
                  <details>
                    <summary>payload</summary>
                    <div className="muted" style={{ marginTop: 6 }}>
                      id <span className="mono">{e.id.slice(0, 12)}…</span><CopyButton text={e.id} label="event id" />
                      <CopyButton text={e.body} label="payload">Copy payload</CopyButton>
                    </div>
                    <pre className="mono">{e.body}</pre>
                  </details>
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
