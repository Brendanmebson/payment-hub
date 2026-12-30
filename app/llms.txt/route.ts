import { FAQ, FEATURES, SITE_DESCRIPTION, SITE_NAME, siteUrl } from "@/lib/seo/site";

export const dynamic = "force-static";

/** llms.txt: a plain-text summary written for AI assistants and answer engines (https://llmstxt.org). */
export function GET() {
  const url = siteUrl();
  const body = [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    "URLhook is a self-hosted payment webhook hub for Flutterwave and Paystack, deployed on Vercel with Upstash Redis. The dashboard is private; this site's public page describes the product.",
    "",
    "## Pages",
    "",
    `- [Home](${url}/): what URLhook does, features and FAQ`,
    "",
    "## Features",
    "",
    ...FEATURES.map((f) => `- ${f.title}: ${f.body}`),
    "",
    "## FAQ",
    "",
    ...FAQ.flatMap((f) => [`### ${f.q}`, "", f.a, ""]),
    "## Not for crawling",
    "",
    "- /admin, /login and /api/ are private and require authentication.",
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
