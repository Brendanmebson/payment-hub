"use client";
import { useState } from "react";
import { CopyButton } from "@/components/ui/CopyButton";

type Step = { name: "verify" } | { name: "scan"; pending: string; qr: string; secret: string } | { name: "done" };

async function post(url: string, body: object) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-requested-with": "hub" }, body: JSON.stringify(body) }).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};
  return { ok: !!res?.ok, data };
}

export function ChangeAuthForm({ locked }: { locked: boolean }) {
  const [step, setStep] = useState<Step>({ name: "verify" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const code = String(new FormData(e.currentTarget).get("code") ?? "");
    if (step.name === "verify") {
      const { ok, data } = await post("/api/admin/settings/2fa/start", { code });
      if (ok) setStep({ name: "scan", pending: data.pending, qr: data.qr, secret: data.secret });
      else setError(data.error ?? "Something went wrong");
    } else if (step.name === "scan") {
      const { ok, data } = await post("/api/admin/settings/2fa/confirm", { pending: step.pending, code });
      if (ok) setStep({ name: "done" });
      else {
        setError(data.error ?? "Something went wrong");
        if (data.error?.includes("Start again")) setStep({ name: "verify" });
      }
    }
    setBusy(false);
  }

  if (locked) return <p className="warn" style={{ padding: 16, margin: 0 }}>The 2FA key is fixed by the <code>ADMIN_TOTP_SECRET</code> environment variable in Vercel, so it can't be changed here. Remove that variable and redeploy to manage it from this page.</p>;
  if (step.name === "done") return <p className="okmsg" role="status" style={{ padding: 16, margin: 0 }}>Done. Your new authenticator entry is active from now on. Delete the old "Payment Hub" entry from your authenticator app.</p>;

  return (
    <form onSubmit={submit} key={step.name} method="post" className="pform">
      {step.name === "verify" ? (
        <>
          <p className="muted" style={{ marginTop: 0 }}>To change your authenticator, first confirm it's you with the current 6-digit code.</p>
          <label htmlFor="code">Current authenticator code</label>
          <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required />
        </>
      ) : (
        <>
          <p className="muted" style={{ marginTop: 0 }}>Scan this with your authenticator app (it adds a <b>new</b> entry), then enter the 6-digit code that new entry shows. Nothing changes until you confirm.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={step.qr} alt="QR code for your new authenticator entry" width={220} height={220} style={{ background: "#fff", borderRadius: 8 }} />
          <details><summary>Can't scan? Enter the key manually</summary><p className="mono">{step.secret}<CopyButton text={step.secret} label="setup key" /></p></details>
          <label htmlFor="code">Code from the NEW entry</label>
          <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus />
        </>
      )}
      <div className="err" role="alert">{error}</div>
      <button className="primary" type="submit" disabled={busy}>{busy ? "Checking…" : step.name === "verify" ? "Continue" : "Confirm and switch"}</button>
      {step.name === "scan" && <button type="button" onClick={() => { setStep({ name: "verify" }); setError(""); }} style={{ marginLeft: 8 }}>Cancel</button>}
    </form>
  );
}
