import Link from "next/link";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ChangeAuthForm } from "@/components/auth/ChangeAuthForm";
import { COOKIE_NAME, isAdmin } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function Settings() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!(await isAdmin(await headers(), token))) redirect("/login");

  return (
    <main>
      <header>
        <h1>Settings</h1>
        <Link href="/admin">← Dashboard</Link>
        <Link href="/admin/products">Products →</Link>
      </header>

      <h2>Authenticator (two-factor code)</h2>
      <div className="card">
        <ChangeAuthForm locked={!!process.env.ADMIN_TOTP_SECRET} />
      </div>
      <p className="hint">Use this when you get a new phone or want a fresh key. You confirm with your current code first, then scan a new QR code. The old entry stops working only after you confirm the new one. Lost your phone? Then you can't confirm here: reset it from the database (ask me) and sign in with your password to scan a new QR code.</p>
    </main>
  );
}
