"use client";

import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function InstallPrompt() {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
    if (standalone || localStorage.getItem("install-dismissed")) return;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIos) { setIos(true); setHidden(false); }
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as InstallEvent); setHidden(false); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", () => setHidden(true));
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (hidden) return null;
  const dismiss = () => { localStorage.setItem("install-dismissed", "1"); setHidden(true); };
  const install = async () => { await evt?.prompt(); await evt?.userChoice; setHidden(true); };

  return (
    <div className="install" role="region" aria-label="Install app">
      <span>{ios && !evt ? "Install: tap Share, then “Add to Home Screen”." : "Add Payment hub to your home screen."}</span>
      {evt && <button className="primary" onClick={install}>Install</button>}
      <button onClick={dismiss} aria-label="Dismiss">Not now</button>
    </div>
  );
}
