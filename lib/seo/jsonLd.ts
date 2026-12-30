import { FAQ, SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, siteUrl } from "./site";

/** Structured data that search engines and AI answer engines read. */
export function landingJsonLd() {
  const url = siteUrl();
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": `${url}/#website`, url, name: SITE_NAME, description: SITE_DESCRIPTION, inLanguage: "en" },
      {
        "@type": "SoftwareApplication",
        "@id": `${url}/#software`,
        name: SITE_NAME,
        alternateName: SITE_TAGLINE,
        url,
        description: SITE_DESCRIPTION,
        applicationCategory: "DeveloperApplication",
        applicationSubCategory: "Payment webhook router",
        operatingSystem: "Web",
        featureList: [
          "Single webhook URL for Flutterwave and Paystack",
          "Signature verification for both providers",
          "Routing by payment reference tag or plan ID",
          "HMAC-SHA256 signed delivery with automatic retries",
          "Password and TOTP protected dashboard",
        ],
      },
      {
        "@type": "FAQPage",
        "@id": `${url}/#faq`,
        mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  };
}

/** JSON for an inline <script>: "<" is escaped so the data can never close the tag. */
export const toScriptJson = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
