import { redis } from "@/lib/core/store";

/** Display details for an app. Routing itself still comes from env (HUB_APPS); this is only labels, icon and links. */
export type Product = {
  tag: string;
  name?: string;
  description?: string;
  link?: string;
  /** Small image as a data URL (resized in the browser), so no file hosting is needed. */
  icon?: string;
  updatedAt?: number;
};

const key = (tag: string) => `product:${tag}`;
export const MAX_ICON_CHARS = 150_000;

export async function getProduct(tag: string): Promise<Product> {
  const v = await redis().get<Product | string>(key(tag));
  const p = !v ? {} : typeof v === "string" ? (JSON.parse(v) as Partial<Product>) : v;
  return { ...p, tag };
}

export async function getProducts(tags: string[]): Promise<Product[]> {
  return Promise.all(tags.map(getProduct));
}

export async function saveProduct(p: Product): Promise<void> {
  await redis().set(key(p.tag), JSON.stringify({ ...p, updatedAt: Date.now() }));
}

/** Validate and normalise input from the form. Returns an error string or the clean product. */
export function cleanProduct(tag: string, input: Record<string, unknown>, existing: Product): Product | string {
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const name = text(input.name, 60);
  const description = text(input.description, 600);

  let link = text(input.link, 300);
  if (link) {
    if (!/^https?:\/\//i.test(link)) link = "https://" + link;
    try {
      const u = new URL(link);
      if (u.protocol !== "https:" && u.protocol !== "http:") return "Link must start with http:// or https://";
      link = u.toString();
    } catch {
      return "That link is not a valid URL";
    }
  }

  let icon = existing.icon;
  if (input.icon === null || input.icon === "") icon = undefined; // remove
  else if (typeof input.icon === "string") {
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(input.icon)) return "Icon must be a PNG, JPEG or WebP image";
    if (input.icon.length > MAX_ICON_CHARS) return "Icon is too large";
    icon = input.icon;
  }

  return { tag, name: name || undefined, description: description || undefined, link: link || undefined, icon };
}
