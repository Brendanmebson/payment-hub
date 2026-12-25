"use client";
import { useRef, useState } from "react";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers/contexts without the async clipboard API.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

/** Small "Copy" button that confirms for a moment. `label` names what is copied, for screen readers. */
export function CopyButton({ text, label = "value", children }: { text: string; label?: string; children?: React.ReactNode }) {
  const [state, setState] = useState<"idle" | "done" | "err">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  async function onClick() {
    clearTimeout(timer.current);
    setState((await copyText(text)) ? "done" : "err");
    timer.current = setTimeout(() => setState("idle"), 1500);
  }

  return (
    <button type="button" className="copy" onClick={onClick} aria-label={`Copy ${label}`} title={`Copy ${label}`}>
      <span aria-live="polite">{state === "done" ? "Copied ✓" : state === "err" ? "Failed" : children ?? "Copy"}</span>
    </button>
  );
}
