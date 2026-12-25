import Link from "next/link";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ProductIcon } from "@/components/products/ProductIcon";
import { loadRoutes } from "@/lib/apps/routes";
import { COOKIE_NAME, isAdmin } from "@/lib/auth/session";
import { getProducts } from "@/lib/apps/products";
import { listRecent } from "@/lib/core/store";

export const dynamic = "force-dynamic";

export default async function Products() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!(await isAdmin(await headers(), token))) redirect("/login");

  const { routes, problems } = loadRoutes();
  const [products, events] = await Promise.all([getProducts([...routes.keys()]), listRecent(500)]);

  return (
    <main>
      <header>
        <h1>Products</h1>
        <Link href="/admin">← Dashboard</Link>
        <Link href="/admin/analytics">Payments &amp; totals →</Link>
      </header>

      <div className="pgrid">
        {products.map((p) => {
          const mine = events.filter((e) => e.tag === p.tag);
          const n = (s: string) => mine.filter((e) => e.status === s).length;
          return (
            <Link key={p.tag} href={`/admin/products/${p.tag}`} className="card pcard">
              <div className="top">
                <ProductIcon tag={p.tag} name={p.name} icon={p.icon} />
                <div>
                  <div className="nm">{p.name || p.tag}</div>
                  <div className="tg mono">{p.tag}</div>
                </div>
              </div>
              {p.description && <p>{p.description}</p>}
              <div className="row">
                <span className="chip">{mine.length} {mine.length === 1 ? "event" : "events"}</span>
                {n("delivered") > 0 && <span className="chip ok">{n("delivered")} delivered</span>}
                {n("pending") > 0 && <span className="chip pending">{n("pending")} pending</span>}
                {n("failed") > 0 && <span className="chip failed">{n("failed")} failed</span>}
              </div>
            </Link>
          );
        })}
        {products.length === 0 && <p className="muted">No apps yet. Add a tag to <code>HUB_APPS</code> (with its <code>_FORWARD_URL</code> and <code>_HUB_SECRET</code>) and redeploy.</p>}
      </div>
      {problems.map((p) => <p key={p} className="warn">⚠ {p}</p>)}
      <p className="hint">Each product is an app that receives payments through this hub. Adding one is done in the hub's env vars; names, icons and links are edited here.</p>
    </main>
  );
}
