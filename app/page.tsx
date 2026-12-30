import type { Metadata } from "next";
import { landingJsonLd, toScriptJson } from "@/lib/seo/jsonLd";
import { FAQ, FEATURES, SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from "@/lib/seo/site";

export const metadata: Metadata = {
  title: { absolute: `${SITE_NAME}: ${SITE_TAGLINE}` },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

const STEPS = [
  { title: "Point both providers at one URL", body: "Flutterwave posts to /api/webhooks/flutterwave and Paystack to /api/webhooks/paystack on your hub." },
  { title: "The hub verifies and logs", body: "It checks the provider's signature, stores the event and answers 200 straight away." },
  { title: "It routes to the right app", body: "The tag at the start of the payment reference, or the plan ID for renewals, picks the app." },
  { title: "Your app gets a signed request", body: "Failures retry at 1m, 5m, 15m, 1h and 6h, and you can retry by hand." },
];

export default function Home() {
  return (
    <main className="lp">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toScriptJson(landingJsonLd()) }} />

      <header>
        <h1>{SITE_NAME}</h1>
        <nav aria-label="Primary"><a href="#how">How it works</a> <a href="#faq">FAQ</a> <a href="/login">Sign in</a></nav>
      </header>

      <section className="hero">
        <p className="eyebrow">Payment webhook hub</p>
        <h2>{SITE_TAGLINE}</h2>
        <p className="lede">{SITE_DESCRIPTION}</p>
        <p><a className="cta" href="/login">Open the dashboard</a></p>
      </section>

      <section aria-labelledby="how">
        <h2 id="how">How it works</h2>
        <ol className="steps">
          {STEPS.map((s) => <li key={s.title} className="card"><strong>{s.title}</strong><span className="muted">{s.body}</span></li>)}
        </ol>
      </section>

      <section aria-labelledby="features">
        <h2 id="features">Features</h2>
        <ul className="features">
          {FEATURES.map((f) => <li key={f.title} className="card"><strong>{f.title}</strong><span className="muted">{f.body}</span></li>)}
        </ul>
      </section>

      <section aria-labelledby="faq">
        <h2 id="faq">Frequently asked questions</h2>
        <div className="faq">
          {FAQ.map((f) => (
            <details key={f.q} className="card">
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className="muted">{SITE_NAME}: a self-hosted payment webhook hub for Flutterwave and Paystack.</footer>
    </main>
  );
}
