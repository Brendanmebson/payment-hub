import { scryptSync, timingSafeEqual } from "node:crypto";

// Must match scripts/setup.mjs. Stored as "scrypt:<saltHex>:<hashHex>".
export const SCRYPT = { N: 32768, r: 8, p: 1, keylen: 64, maxmem: 128 * 1024 * 1024 } as const;

export function verifyPassword(password: string, stored: string | undefined): boolean {
  const parts = (stored ?? "").split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false; // fail closed
  const salt = Buffer.from(parts[1], "hex");
  const expected = Buffer.from(parts[2], "hex");
  if (salt.length < 16 || expected.length !== SCRYPT.keylen) return false;
  const actual = scryptSync(password.normalize("NFKC"), salt, SCRYPT.keylen, SCRYPT);
  return timingSafeEqual(actual, expected);
}
