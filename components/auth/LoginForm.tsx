"use client";
import { useState } from "react";
import { CopyButton } from "@/components/ui/CopyButton";

type Step =
  | { name: "password" }
  | { name: "code"; pending: string }
  | { name: "enroll"; pending: string; qr: string; secret: string };

async function post(url: string, body: object) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-requested-with": "hub" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};
  return { ok: !!res?.ok, data };
}

export function LoginForm() {
  const [step, setStep] = useState<Step>({ name: "password" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);

    if (step.name === "password") {
      const { ok, data } = await post("/api/admin/login", { password: f.get("password") });
      if (ok) setStep({ ...data, name: data.step });
      else setError(data.error ?? "Something went wrong");
    } else {
      const { ok, data } = await post("/api/admin/login/verify", { pending: step.pending, code: f.get("code") });
      if (ok) return void (window.location.href = "/admin");
      setError(data.error ?? "Something went wrong");
      if (data.error?.includes("Start again")) setStep({ name: "password" });
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} key={step.name} method="post">
      {step.name === "password" ? (
        <>
          <h1>Sign in</h1>
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" autoFocus required />
        </>
      ) : (
        <>
          <h1>{step.name === "enroll" ? "Set up two-factor" : "Two-factor code"}</h1>
          {step.name === "enroll" && (
            <>
              <p className="muted">Scan this with your authenticator app, then enter the 6-digit code it shows.</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={step.qr} alt="QR code for your authenticator app" width={220} height={220} style={{ background: "#fff", borderRadius: 8, maxWidth: "100%", height: "auto" }} />
              <details><summary>Can't scan? Enter the key manually</summary><p className="mono">{step.secret}<CopyButton text={step.secret} label="setup key" /></p></details>
            </>
          )}
          <label htmlFor="code">Authenticator code</label>
          <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} autoFocus required />
        </>
      )}
      <div className="err" role="alert">{error}</div>
      <button className="primary" type="submit" disabled={busy} style={{ width: "100%", marginTop: 8 }}>
        {busy ? "Checking…" : step.name === "password" ? "Continue" : step.name === "enroll" ? "Confirm and sign in" : "Sign in"}
      </button>
      {step.name !== "password" && (
        <button type="button" onClick={() => { setStep({ name: "password" }); setError(""); }} style={{ width: "100%", marginTop: 8 }}>
          Back
        </button>
      )}
    </form>
  );
}
