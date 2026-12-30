import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo/site";

const PRIVATE = ["/admin", "/login", "/api/"];

// Search and AI crawlers are named explicitly so the intent is visible: the landing page is open to all of them.
const AI_CRAWLERS = [
  "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "anthropic-ai",
  "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot", "Applebot-Extended", "Bingbot",
  "Amazonbot", "DuckAssistBot", "meta-externalagent", "CCBot", "cohere-ai", "MistralAI-User", "YouBot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      { userAgent: AI_CRAWLERS, allow: "/", disallow: PRIVATE },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
    host: siteUrl(),
  };
}
