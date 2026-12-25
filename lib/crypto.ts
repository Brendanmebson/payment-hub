import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest();

/** Constant-time string comparison (hashes first so lengths never leak). */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(sha256(a), sha256(b));
}

export const hmacHex = (secret: string, data: string) =>
  createHmac("sha256", secret).update(data).digest("hex");

export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name}`);
  return v;
}

export const hmacSha512Hex = (secret: string, data: string) =>
  createHmac("sha512", secret).update(data).digest("hex");
