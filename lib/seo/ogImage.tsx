import { ImageResponse } from "next/og";
import { SITE_NAME, SITE_TAGLINE } from "./site";

export const OG_SIZE = { width: 1200, height: 630 };

export function renderOgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0a0a0a", color: "#ededed", padding: 80 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 40, fontWeight: 700 }}>
          <div style={{ width: 56, height: 56, borderRadius: 12, background: "#22c55e" }} />
          {SITE_NAME}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.08, letterSpacing: -2 }}>{SITE_TAGLINE}</div>
          <div style={{ fontSize: 32, color: "#8a8a8a" }}>Verified, signed and retried. Routed to the right app.</div>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
