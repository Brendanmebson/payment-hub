import { randomBytes } from "node:crypto";
import { hmacHex, safeEqual } from "@/lib/core/crypto";
import { redis } from "@/lib/core/store";

const SESSION_IDLE_SECONDS = 30 * 60;
export const COOKIE_NAME = process.env.NODE_ENV === "production" ? "__Host-hub_session" : "hub_session";

export function clientIp(h: Headers): string {
  return (h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "unknown").trim();
}

export function ipAllowed(h: Headers): boolean {
  const list = (process.env.ADMIN_IP_ALLOWLIST ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return list.length === 0 || list.includes(clientIp(h));
}

/** CSRF defence in depth (cookie is also SameSite=Strict): require same-origin + custom header. */
export function sameOrigin(h: Headers): boolean {
  const origin = h.get("origin");
  const host = h.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host && h.get("x-requested-with") === "hub";
  } catch {
    return false;
  }
}

function sessionSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)");
  return s;
}

export async function createSession(): Promise<string> {
  const id = randomBytes(24).toString("base64url");
  await redis().set(`sess:${id}`, "1", { ex: SESSION_IDLE_SECONDS });
  return `${id}.${hmacHex(sessionSecret(), id)}`;
}

export async function destroySession(token: string | undefined): Promise<void> {
  const id = token?.split(".")[0];
  if (id) await redis().del(`sess:${id}`);
}

export async function isAdmin(h: Headers, token: string | undefined): Promise<boolean> {
  if (!ipAllowed(h) || !token) return false;
  const [id, sig] = token.split(".");
  if (!id || !sig || !safeEqual(hmacHex(sessionSecret(), id), sig)) return false;
  const ok = await redis().expire(`sess:${id}`, SESSION_IDLE_SECONDS); // sliding idle timeout
  return ok === 1;
}

export function readCookie(h: Headers, name: string): string | undefined {
  return h
    .get("cookie")
    ?.split(";")
    .map((c) => c.trim().split("="))
    .find(([k]) => k === name)?.[1];
}

/** Count an attempt; returns true if still under the limit. */
export async function withinLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  const r = redis();
  const n = await r.incr(key);
  if (n === 1) await r.expire(key, windowSeconds);
  return n <= max;
}
