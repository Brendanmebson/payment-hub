import Link from "next/link";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import { CopyButton } from "@/components/CopyButton";
import { ProductForm } from "@/components/ProductForm";
import { ProductIcon } from "@/components/ProductIcon";
import { agentPrompt } from "@/lib/agentPrompt";
import { loadRoutes } from "@/lib/apps";
import { COOKIE_NAME, isAdmin } from "@/lib/auth";
import { queryPayments, summarize } from "@/lib/ledger";
import { getProduct } from "@/lib/products";
import { listRecent } from "@/lib/store";

export const dynamic = "force-dynamic";

const fmt = (t?: number) => (t ? new Date(t).toISOString().replace("T", " ").slice(0, 19) + "Z" : "–");
const money = (minor: number, cur: string) => `${(minor / 100).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`.trim();

export default async function ProductPage({ params }: { params: Promise<{ tag: string }> }) {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!(await isAdmin(await headers(), token))) redirect("/login");

  const { tag } = await params;
  const route = loadRoutes().routes.get(tag);
  if (!route) notFound();

  const [product, events, payments] = await Promise.all([
    getProduct(tag),
    listRecent(500),
    queryPayments({ app: tag, mode: "live", onlySuccessful: true }),
  ]);
  const mine = events.filter((e) => e.tag === tag);
  const count = (s: string) => mine.filter((e) => e.status === s).length;
  const totals = summarize(payments);
  const KEY = tag.toUpperCase().replace(/-/g, "_");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const hubUrl = process.env.HUB_PUBLIC_URL?.trim().replace(/\/+$/, "") || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : host ? `${host.startsWith("localhost") ? "http" : "https"}://${host}` : "https://<your-hub-domain>");
  const brief = agentPrompt({ tag, hubUrl, forwardUrl: route.url, planIds: route.planIds });
  const snippet = `// In ${product.name || tag}: start every payment reference with the tag\ntx_ref: "${tag}_" + orderId,          // Flutterwave\nreference: "${tag}_" + orderId,        // Paystack`;

  return (
    <main>
      <header>
        <h1>{product.name || tag}</h1>
        <Link href="/admin/products">← All products</Link>
        <Link href="/admin">Dashboard</Link>
      </header>

      <div className="phead">
        <ProductIcon tag={tag} name={product.name} icon={product.icon} size={56} />
        <div>
          <div className="sub mono">{tag}</div>
          {product.link && <a href={product.link} target="_blank" rel="noopener noreferrer">{product.link.replace(/^https?:\/\//, "").replace(/\/$/, "")} ↗</a>}
        </div>
      </div>
      {product.description && <p style={{ maxWidth: 640 }}>{product.description}</p>}

      <div className="stats">
        <div className="card stat"><div className="n">{mine.length}</div><div className="l">Recent events</div></div>
        <div className="card stat"><div className="n delivered">{count("delivered")}</div><div className="l">Delivered</div></div>
        <div className="card stat"><div className="n pending">{count("pending")}</div><div className="l">Pending retry</div></div>
        <div className="card stat"><div className="n failed">{count("failed")}</div><div className="l">Failed</div></div>
        {totals.map((t) => (
          <div className="card stat" key={t.currency}><div className="n">{money(t.totalMinor, t.currency)}</div><div className="l">Live revenue · {t.count} payments</div></div>
        ))}
      </div>

      <h2>Details</h2>
      <ProductForm tag={tag} name={product.name} description={product.description} link={product.link} icon={product.icon} />

      <h2>How this app is connected</h2>
      <div className="card">
        <div className="info"><div className="k">Tag</div><div className="v mono">{tag}<CopyButton text={tag} label="tag" /></div></div>
        <div className="info"><div className="k">Receives events at</div><div className="v mono">{route.url}<CopyButton text={route.url} label="forward URL" /></div></div>
        <div className="info">
          <div className="k">Hub secret</div>
          <div className="v">
            <span className="mono">{KEY}_HUB_SECRET</span> in the hub · <span className="mono">HUB_SECRET</span> in this app. Same value in both.
            <div className="hint" style={{ marginTop: 2 }}>A shared password the hub uses to sign each event so the app can tell it's genuine. Not shown here.</div>
          </div>
        </div>
        <div className="info">
          <div className="k">Renewal plan ids</div>
          <div className="v mono">{route.planIds.length ? route.planIds.join(", ") : <span className="muted">none set (add {KEY}_PLAN_IDS to route subscription renewals)</span>}</div>
        </div>
        <div className="info">
          <div className="k">Tag in references</div>
          <div className="v"><pre className="mono" style={{ margin: 0 }}>{snippet}</pre><CopyButton text={snippet} label="snippet">Copy snippet</CopyButton></div>
        </div>
      </div>

      <h2>Brief for an AI agent</h2>
      <div className="card aibox" style={{ margin: 0 }}>
        Working on <b>{product.name || tag}</b> with an AI coding agent? Copy this and paste it to the agent. It has the tag, the hub address, what the hub sends, how to verify it and what to report back. No secret values.
        <div style={{ marginTop: 8 }}><CopyButton text={brief} label="AI brief">Copy brief for AI agent</CopyButton></div>
        <details><summary>Preview</summary><pre className="mono">{brief}</pre></details>
      </div>

      <h2>Recent events for {product.name || tag}</h2>
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>Received</th><th>Event</th><th>Amount</th><th>tx_ref</th><th>Status</th><th /></tr></thead>
          <tbody>
            {mine.slice(0, 30).map((e) => (
              <tr key={e.id}>
                <td className="mono" data-label="Received">{fmt(e.receivedAt)}</td>
                <td data-label="Event">{e.event}{e.live === false && <span className="tag pending" style={{ marginLeft: 6 }}>test</span>}</td>
                <td className="mono" data-label="Amount">{e.amountMinor === undefined ? "–" : money(e.amountMinor, e.currency ?? "")}</td>
                <td className="mono" data-label="tx_ref">{e.txRef || "–"}</td>
                <td data-label="Status">
                  <span className={`tag ${e.status}`}>{e.status}</span>
                  {e.lastError && <div className="muted">{e.lastError}</div>}
                </td>
                <td className="cell-actions">{(e.status === "pending" || e.status === "failed") && <ActionButton url="/api/admin/retry" body={{ id: e.id }} label="Retry now" />}</td>
              </tr>
            ))}
            {mine.length === 0 && <tr><td colSpan={6} className="muted">Nothing received for this app yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
