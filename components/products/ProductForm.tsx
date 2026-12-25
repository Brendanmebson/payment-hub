"use client";
import { useState } from "react";
import { ProductIcon } from "@/components/products/ProductIcon";

type Props = { tag: string; name?: string; description?: string; link?: string; icon?: string };

/** Resize any picked image to a 128px square PNG so it stays small enough to store. */
function toIcon(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const size = 128;
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d");
      if (!ctx) return reject(new Error("no canvas"));
      const s = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/png"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
    img.src = url;
  });
}

export function ProductForm(props: Props) {
  const [name, setName] = useState(props.name ?? "");
  const [description, setDescription] = useState(props.description ?? "");
  const [link, setLink] = useState(props.link ?? "");
  const [icon, setIcon] = useState<string | undefined>(props.icon);
  const [iconChanged, setIconChanged] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      setIcon(await toIcon(f));
      setIconChanged(true);
      setMsg(null);
    } catch {
      setMsg({ ok: false, text: "Could not read that image." });
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const body: Record<string, unknown> = { tag: props.tag, name, description, link };
    if (iconChanged) body.icon = icon ?? null;
    const res = await fetch("/api/admin/product", {
      method: "POST",
      headers: { "content-type": "application/json", "x-requested-with": "hub" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (res?.ok) { setMsg({ ok: true, text: "Saved" }); window.location.reload(); }
    else setMsg({ ok: false, text: data.error ?? "Could not save" });
  }

  return (
    <form onSubmit={save} className="pform card">
      <div className="prow">
        <ProductIcon tag={props.tag} name={name} icon={icon} size={64} />
        <div>
          <label className="filebtn">
            Upload icon
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} hidden />
          </label>
          {icon && <button type="button" onClick={() => { setIcon(undefined); setIconChanged(true); }}>Remove</button>}
          <div className="hint">Any square-ish image. It is cropped and shrunk to 128px.</div>
        </div>
      </div>
      <label htmlFor="pname">Name</label>
      <input id="pname" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={props.tag} />
      <label htmlFor="plink">Link to the project</label>
      <input id="plink" value={link} onChange={(e) => setLink(e.target.value)} maxLength={300} placeholder="https://app.example.com" inputMode="url" />
      <label htmlFor="pdesc">Description / notes</label>
      <textarea id="pdesc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={600} rows={3} placeholder="What it is, what it sells, who to contact…" />
      <div style={{ marginTop: 14, display: "flex", gap: 12, alignItems: "center" }}>
        <button className="primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        {msg && <span role="status" className={msg.ok ? "okmsg" : "err"} style={{ margin: 0, minHeight: 0 }}>{msg.text}</span>}
      </div>
    </form>
  );
}
