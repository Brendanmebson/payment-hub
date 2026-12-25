import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import { CopyButton } from "@/components/CopyButton";
import { agentPrompt } from "@/lib/agentPrompt";
import { loadRoutes } from "@/lib/apps";
import { COOKIE_NAME, isAdmin } from "@/lib/auth";
import { flutterwaveHashes, paystackKeys } from "@/lib/providers";
import { listRecent } from "@/lib/store";

export const dynamic = "force-dynamic";

const fmt = (t?: number) => (t ? new Date(t).toISOString().replace("T", " ").slice(0, 19) + "Z" : "–");

const money = (e: { amountMinor?: number; currency?: string }) =>
  e.amountMinor === undefined ? "–" : `${(e.amountMinor / 100).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${e.currency ?? ""}`.trim();

type Search = { q?: string; status?: string; provider?: string; mode?: string };

export default async function Admin({ searchParams }: { searchParams: Promise<Search> }) {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!(await isAdmin(await headers(), token))) redirect("/login");

  const sp = await searchParams;
  const events = await listRecent(100);
  const { routes, problems } = loadRoutes();

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  // Providers need the PUBLIC address. HUB_PUBLIC_URL wins, then Vercel's production domain, then whatever you are browsing.
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = (process.env.HUB_PUBLIC_URL?.trim().replace(/\/+$/, "") || (vercelProd ? `https://${vercelProd}` : host ? `${proto}://${host}` : "https://<your-hub-domain>"));
  const isLocalBase = /\/\/localhost/.test(base);
  const q = sp.q?.trim().toLowerCase() ?? "";
  const shown = events.filter((e) =>
    (!sp.status || e.status === sp.status) &&
    (!sp.provider || (e.provider ?? "flutterwave") === sp.provider) &&
    (!sp.mode || (sp.mode === "test" ? e.live === false : e.live !== false)) &&
    (!q || [e.txRef, e.tag, e.event, e.id, e.lastError].some((v) => v?.toLowerCase().includes(q))));
  const filtered = !!(q || sp.status || sp.provider || sp.mode);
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
  const aiPrompt = agentPrompt({ tag: t === "myapp" ? "<app-tag>" : t, hubUrl: base, forwardUrl: routes.get(t)?.url, planIds: routes.get(t)?.planIds });
  const snippets = {
    fw: `// Flutterwave checkout / payment request\ntx_ref: "${t}_" + orderId,   // tag first, then an underscore\n// or, instead of the prefix:\nmeta: { app: "${t}" },`,
    ps: `// Paystack initialize / checkout\nreference: "${t}_" + orderId,\n// or, instead of the prefix:\nmetadata: { app: "${t}" },`,
    gen: `openssl rand -hex 32`,
    appEnv: `# In the APP (its Vercel env vars)\nHUB_SECRET=<the exact same value as NEWAPP_HUB_SECRET in the hub>`,
    test: `node scripts/test-hub.mjs                       # local\nnode scripts/test-hub.mjs https://your-hub.vercel.app\nnode scripts/test-hub.mjs --forward             # also delivers one signed test event to the first app`,
    env: `# Hub env (Vercel) - one tag, two vars\nHUB_APPS=${[...routes.keys(), ...(routes.has("newapp") ? [] : ["newapp"])].join(",")}\nNEWAPP_FORWARD_URL=https://newapp.com/api/internal/payments\nNEWAPP_HUB_SECRET=<32+ random characters>`,
  };

  return (
    <main>
      <header>
        <h1>Payment hub</h1>
        <a href="/admin/products">Products →</a>
        <a href="/admin/settings">Settings</a>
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
        <summary>How to use this hub: adding an app, the hub secret, tags, testing, fixing problems</summary>
        <div className="howto-body">
          <div className="aibox">
            <b>Using an AI coding agent on your app?</b> Copy this brief and paste it to the agent working on the app. It explains everything it needs: what the hub sends, how to verify it, where the tag goes, and what to report back. It never contains a secret value.
            <div style={{ marginTop: 8 }}><CopyButton text={aiPrompt} label="AI brief">Copy brief for AI agent</CopyButton></div>
            <p className="hint">Written for <span className="mono">{t === "myapp" ? "a new app" : t}</span>. Each product page has one for that app.</p>
          </div>

          <h3>What the hub does</h3>
          <p>Flutterwave and Paystack only allow <b>one</b> webhook URL, but you have several apps. Point both providers at this hub. For every payment the hub (1) checks it's really from the provider, (2) logs it, (3) reads which app it belongs to, (4) forwards it to that app, signed, and (5) retries if the app is down (1m, 5m, 15m, 1h, 6h).</p>

          <h3>The three things that connect an app</h3>
          <ul>
            <li><b>Tag</b>: the app's short name, lowercase (<code>{t}</code>). It goes at the start of every payment reference, so the hub knows who the payment is for.</li>
            <li><b>Forward URL</b>: the address in the app that receives the events (<code>{T}_FORWARD_URL</code>, must be https).</li>
            <li><b>Hub secret</b>: a password shared by the hub and <i>that one app</i>. The hub signs every event with it, and the app checks the signature, so nobody can fake a payment by calling the app's URL. You invent it yourself. It has nothing to do with Flutterwave or Paystack. It is <code>{T}_HUB_SECRET</code> in the hub and <code>HUB_SECRET</code> in the app, <b>the same value in both</b>, at least 32 random characters, different for every app, never put in code or shared in chat.</li>
          </ul>
          <div className="snip"><CopyButton text={snippets.gen} label="command" /><pre className="mono">{snippets.gen}</pre></div>
          <p className="hint">Run that in a terminal to make a secret. If the hub secret is wrong or missing in the app, the app rejects every event (often as 401 or 404) and they stay pending.</p>

          <h3>Add a new app: checklist</h3>
          <p><b>1. Hub env vars</b> (hub's Vercel project, then redeploy). Add the tag to <code>HUB_APPS</code> and two vars per tag. A tag with a dash becomes underscores: <code>my-app</code> → <code>MY_APP_…</code>.</p>
          <div className="snip"><CopyButton text={snippets.env} label="hub env snippet" /><pre className="mono">{snippets.env}</pre></div>

          <p><b>2. In the app: the secret</b> (app's Vercel project).</p>
          <div className="snip"><CopyButton text={snippets.appEnv} label="app env snippet" /><pre className="mono">{snippets.appEnv}</pre></div>

          <p><b>3. In the app: the receiving route.</b> Copy <code>examples/verify-hub-signature.ts</code> from this repo to the address you used as the forward URL. It must: check <code>x-hub-signature</code> (HMAC-SHA256 of <code>timestamp.body</code> with the hub secret) and reject timestamps older than 5 minutes; skip an event it already handled (the hub retries, so use <code>x-hub-event-id</code>); <b>re-verify the payment with Flutterwave or Paystack's API</b> and check amount, currency and reference before fulfilling the order; and return any 2xx so the hub marks it delivered. If the app already has its own provider webhook route, add the hub check to it and keep the old check until you switch over.</p>

          <p><b>4. In the app: the tag in every reference.</b> Start it with the tag and an underscore.</p>
          <div className="snip"><CopyButton text={snippets.fw} label="Flutterwave snippet" /><pre className="mono">{snippets.fw}</pre></div>
          <div className="snip"><CopyButton text={snippets.ps} label="Paystack snippet" /><pre className="mono">{snippets.ps}</pre></div>
          <p className="hint">No tag means the event shows as <i>unrouted</i> and nothing is forwarded. Payment links with no reference of your own can use the meta / metadata <code>app</code> field instead.</p>

          <p><b>5. Subscriptions: renewals.</b> Flutterwave creates its own reference for renewal charges, so they carry no tag. Route them by payment plan: set <code>{T}_PLAN_IDS=&lt;plan id&gt;</code> in the hub (comma-separated, each plan id in only one app). To find the id, open an unrouted renewal's payload below and look for the plan.</p>

          <p><b>6. At the provider (once, for Test and for Live).</b> Use the URLs in <b>Webhook URLs</b> below. Flutterwave → Settings → Webhooks: paste the URL and set the secret hash to your <code>FLUTTERWAVE_SECRET_HASH_TEST</code> / <code>_LIVE</code>. Paystack → Settings → API Keys &amp; Webhooks: paste the URL (it signs with your secret key, which the hub already has). Providers allow only one URL per mode, so switch an app over only once the app accepts the hub's signature.</p>

          <p><b>7. Test it.</b> Run the script, then make a small test-mode payment and watch <b>Last events</b>.</p>
          <div className="snip"><CopyButton text={snippets.test} label="test commands" /><pre className="mono">{snippets.test}</pre></div>
          <p className="hint">Each app also has its own page under <a href="/admin/products">Products</a>, with its connection details, stats and events, plus an icon and a link to the project.</p>

          <h3>What the statuses mean</h3>
          <ul>
            <li><span className="tag delivered">delivered</span> the app answered 2xx.</li>
            <li><span className="tag pending">pending</span> the app didn't accept it yet. It retries on its own. The reason is shown under the status.</li>
            <li><span className="tag failed">failed</span> all retries used. Fix the app, then press "Retry now".</li>
            <li><span className="tag unrouted">unrouted</span> no tag in the reference, or the tag isn't in <code>HUB_APPS</code>, or it has no forward URL or secret (see the warnings under Routing table).</li>
          </ul>

          <h3>When something is wrong</h3>
          <ul>
            <li><b>App responded 401 / 403 / 404</b>: the app rejected the signature. Check that <code>HUB_SECRET</code> in the app equals <code>{T}_HUB_SECRET</code> in the hub (no extra spaces or quotes), that the app has the signature check deployed, and that the forward URL is the right path.</li>
            <li><b>App responded 500</b>: the app's own code crashed. Read its logs, then "Retry now".</li>
            <li><b>Provider shows webhook failures</b>: the provider's secret hash or key doesn't match the hub's, so the hub answers 401. Re-enter it exactly.</li>
            <li><b>Nothing arrives at all</b>: the webhook URL at the provider is wrong or still points at the app. It must be the hub's URL.</li>
            <li><b>Changed an env var and nothing changed</b>: Vercel only applies env changes after a redeploy.</li>
            <li><b>Rotating a hub secret</b>: set the new value in the hub and in the app at the same time, redeploy both, then "Retry now" on anything that failed in between.</li>
          </ul>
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

      <h2>{filtered ? `${shown.length} of ${events.length} events` : `Last ${events.length} events`}</h2>
      <form method="get" className="card filters">
        <div><label htmlFor="q">Search</label><input id="q" type="search" name="q" placeholder="tx_ref, app, event, id" defaultValue={sp.q} /></div>
        <div><label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={sp.status ?? ""}>
            <option value="">All</option><option value="delivered">Delivered</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="unrouted">Unrouted</option>
          </select></div>
        <div><label htmlFor="provider">Provider</label>
          <select id="provider" name="provider" defaultValue={sp.provider ?? ""}>
            <option value="">All</option><option value="flutterwave">Flutterwave</option><option value="paystack">Paystack</option>
          </select></div>
        <div><label htmlFor="mode">Mode</label>
          <select id="mode" name="mode" defaultValue={sp.mode ?? ""}>
            <option value="">Live + test</option><option value="live">Live</option><option value="test">Test</option>
          </select></div>
        <button className="primary" type="submit">Apply</button>
        {filtered && <a href="/admin" className="filter-reset">Clear</a>}
      </form>
      <div className="card scroll wide">
        <table className="stack">
          <thead><tr><th>S/N</th><th>Received</th><th>Provider</th><th>Event</th><th>Amount</th><th>App</th><th>tx_ref</th><th>Status</th><th>Tries</th><th /></tr></thead>
          <tbody>
            {shown.map((e, i) => (
              <tr key={e.id}>
                <td data-label="S/N" className="muted">{i + 1}</td>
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
            {events.length === 0 && <tr><td colSpan={10} className="muted">{filtered ? "No events match these filters." : "Nothing received yet."}</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
