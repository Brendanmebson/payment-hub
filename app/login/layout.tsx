import type { Metadata } from "next";
import { InstallPrompt } from "@/components/ui/InstallPrompt";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<InstallPrompt /></>;
}
