import type { Metadata } from "next";
import { InstallPrompt } from "@/components/ui/InstallPrompt";

export const metadata: Metadata = { title: "Payment hub", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<InstallPrompt /></>;
}
