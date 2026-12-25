"use client";
import { useState } from "react";

export function ActionButton(props: { url: string; body?: object; label: string; reload?: boolean; redirectTo?: string }) {
  const [state, setState] = useState<"idle" | "busy" | "err">("idle");
  async function run() {
    setState("busy");
    const res = await fetch(props.url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-requested-with": "hub" },
      body: JSON.stringify(props.body ?? {}),
    }).catch(() => null);
    if (!res?.ok) return setState("err");
    if (props.redirectTo) window.location.href = props.redirectTo;
    else window.location.reload();
  }
  return (
    <button onClick={run} disabled={state === "busy"}>
      {state === "busy" ? "…" : state === "err" ? "Failed – retry" : props.label}
    </button>
  );
}
