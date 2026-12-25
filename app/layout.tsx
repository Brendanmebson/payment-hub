import type { Metadata, Viewport } from "next";
import "./globals.css";
import { InstallPrompt } from "@/components/ui/InstallPrompt";

export const metadata: Metadata = { title: "Payment hub", icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" }, manifest: "/manifest.webmanifest", appleWebApp: { capable: true, title: "Hub", statusBarStyle: "black-translucent" }, robots: { index: false, follow: false } };

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0a0a0a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}<InstallPrompt /></body>
    </html>
  );
}
