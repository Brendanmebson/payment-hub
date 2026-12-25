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
  // Providers need the PUBLIC address. HUB_PUBLIC_URL wins, then Vercel's production domain, then whatever you are browsing.
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = (process.env.HUB_PUBLIC_URL?.trim().replace(/\/+$/, "") || (vercelProd ? `https://${vercelProd}` : host ? `${proto}://${host}` : "https://<your-hub-domain>"));
  const isLocalBase = /\/\/localhost/.test(base);
  const count = (st: string) => events.filter((e) => e.status === st).length;
  const testCount = events.filter((e) => e.live === false).length;
  const ps = paystackKeys();
  const fw = flutterwaveHashes();
  const has = (list: { live: boolean }[], live: boolean) => list.some((c) => c.live === live);
  const webhooks = [
    { name: "Paystack", url: `${base}/api/webhooks/paystack`, creds: ps, hint: "Paystack → Settings → API Keys & Webhooks (set it for Test and for Live)" },
    { name: "Flutterwave", url: `${base}/api/webhooks/flutterwave`, creds: fw, hint: "Flutterwave → Settings → Webhooks (secret hash = your FLUTTERWAVE_SECRET_HASH_TEST / _LIVE value)" },
  ];

  const t = [...routes.keys()][0] ?? "myapp";
  const T = t.toUpperCase().replace(/-/g, "_");
  const snippets = {
    fw: `// Flutterwave checkout / payment request\ntx_ref: "${t}_" + orderId,   // tag first, then an underscore\n// or, instead of the prefix:\nmeta: { app: "${t}" },`,
    ps: `// Paystack initialize / checkout\nreference: "${t}_" + orderId,\n// or, instead of the prefix:\nmetadata: { app: "${t}" },`,
    env: `# Hub env (Vercel) - one tag, two vars\nHUB_APPS=${[...routes.keys(), ...(routes.has("newapp") ? [] : ["newapp"])].join(",")}\nNEWAPP_FORWARD_URL=https://newapp.com/api/internal/payments\nNEWAPP_HUB_SECRET=<32+ random characters>`,
  };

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

      <details className="card howto">
        <summary>How to use this hub (tags, where to put them, how to connect an app)</summary>
        <div className="howto-body">
          <h3>What it does</h3>
          <p>Flutterwave and Paystack only let you set one webhook URL. Point both at this hub. The hub reads the <b>tag</b> in each payment, then forwards the event to the right app, signed, with retries.</p>

          <h3>1. Put the tag in every payment your app creates</h3>
          <p>The tag is the app name (lowercase, like <code>{t}</code>). Put it at the <b>start of the reference</b>, followed by an underscore. No tag means the event shows as <i>Unrouted</i> and goes nowhere.</p>
          <div className="snip"><CopyButton text={snippets.fw} label="Flutterwave snippet" /><pre className="mono">{snippets.fw}</pre></div>
          <div className="snip"><CopyButton text={snippets.ps} label="Paystack snippet" /><pre className="mono">{snippets.ps}</pre></div>
          <p className="hint">Payment links or plans with no reference of your own? Use the meta / metadata <code>app</code> field.</p>

          <h3>2. Tell the hub where that tag goes</h3>
          <p>In the hub's Vercel env vars (then redeploy). Pattern is <code>&lt;TAG&gt;_FORWARD_URL</code> and <code>&lt;TAG&gt;_HUB_SECRET</code>. Tags with a dash become underscores, like <code>my-app</code> → <code>MY_APP_…</code>.</p>
          <div className="snip"><CopyButton text={snippets.env} label="env snippet" /><pre className="mono">{snippets.env}</pre></div>

          <h3>3. Receive it in the app</h3>
          <p>Add a route to the app, copied from <code>examples/verify-hub-signature.ts</code> in this repo. Set its <code>HUB_SECRET</code> to the same value as <code>{T}_HUB_SECRET</code>. It must check the signature, ignore events it already processed (the hub retries), and verify the payment with Flutterwave / Paystack's API before fulfilling an order. Return any 2xx to mark it delivered.</p>

          <h3>4. Set the webhook URL at the provider (once)</h3>
          <p>Copy the URLs from the <b>Webhook URLs</b> section below. Flutterwave → Settings → Webhooks, Paystack → Settings → API Keys &amp; Webhooks. Do it for both Test and Live mode.</p>

          <h3>5. Check it works</h3>
          <p>Make a test payment, then look at <b>Last events</b>: <span className="tag delivered">delivered</span> means the app answered 2xx. <span className="tag pending">pending</span> means it will retry. <span className="tag failed">failed</span> means use "Retry now" after fixing the app. <span className="tag unrouted">unrouted</span> means the tag is missing or not in <code>HUB_APPS</code>.</p>
        </div>
      </details>

      <h2>Webhook URLs</h2>
      {isLocalBase && <p className="warn">⚠ These use localhost, which Flutterwave and Paystack can't reach. Set HUB_PUBLIC_URL to your Vercel address.</p>}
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
        <table className="stack">
          <thead><tr><th>Tag</th><th>Forwards to</th></tr></thead>
          <tbody>
            {[...routes.values()].map((r) => (
              <tr key={r.tag}><td data-label="Tag" className="mono">{r.tag}<CopyButton text={r.tag} label="tag" /></td><td data-label="Forwards to" className="mono">{r.url}<CopyButton text={r.url} label="forward URL" /></td></tr>
            ))}
            {routes.size === 0 && <tr><td colSpan={2} className="muted">No apps configured.</td></tr>}
          </tbody>
        </table>
      </div>
      {problems.map((p) => <p key={p} className="warn">⚠ {p}</p>)}

      <h2>Last {events.length} events</h2>
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>Received</th><th>Provider</th><th>Event</th><th>Amount</th><th>App</th><th>tx_ref</th><th>Status</th><th>Tries</th><th /></tr></thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id}>
                <td data-label="Received" className="mono">{fmt(e.receivedAt)}</td>
                <td data-label="Provider">{e.provider ?? "flutterwave"}</td>
                <td data-label="Event">{e.event}</td>
                <td data-label="Amount" className="mono">{money(e)}{e.amountMinor !== undefined && <CopyButton text={(e.amountMinor / 100).toFixed(2)} label="amount" />}{e.live === false && <span className="tag pending" style={{ marginLeft: 6 }}>test</span>}</td>
                <td data-label="App" className="mono">{e.tag || "–"}</td>
                <td data-label="tx_ref" className="mono">{e.txRef || "–"}{e.txRef && <CopyButton text={e.txRef} label="reference" />}</td>
                <td data-label="Status">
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
                <td data-label="Tries">{e.attempts}</td>
                <td className="cell-actions">{(e.status === "pending" || e.status === "failed") && <ActionButton url="/api/admin/retry" body={{ id: e.id }} label="Retry now" />}</td>
              </tr>
            ))}
            {events.length === 0 && <tr><td colSpan={9} className="muted">Nothing received yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
