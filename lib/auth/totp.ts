import { createHmac, randomBytes } from "node:crypto";
import { safeEqual } from "@/lib/core/crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(input: string): Buffer {
  const clean = input.replace(/[\s=]/g, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error("Invalid base32 secret");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function hotp(key: Buffer, counter: number): string {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", key).update(buf).digest();
  const off = h[h.length - 1] & 0x0f;
  const code = (h.readUInt32BE(off) & 0x7fffffff) % 1_000_000;
  return code.toString().padStart(6, "0");
}

/** Returns the matched 30s counter (for replay protection) or null. Checks ±1 step without early exit. */
export function verifyTotp(secretB32: string | undefined, code: string): number | null {
  if (!secretB32 || !/^\d{6}$/.test(code)) return null;
  let key: Buffer;
  try {
    key = base32Decode(secretB32);
  } catch {
    return null;
  }
  const now = Math.floor(Date.now() / 30_000);
  let matched: number | null = null;
  for (const delta of [-1, 0, 1]) {
    if (safeEqual(hotp(key, now + delta), code)) matched = now + delta;
  }
  return matched;
}

export function newTotpSecret(): string {
  let bits = 0, v = 0, out = "";
  for (const b of randomBytes(20)) {
    v = (v << 8) | b;
    bits += 8;
    while (bits >= 5) { out += ALPHABET[(v >>> (bits - 5)) & 31]; bits -= 5; }
  }
  return out; // 20 bytes = 160 bits = exactly 32 chars, no padding
}

export const otpauthUri = (secret: string) =>
  `otpauth://totp/Payment%20Hub:admin?secret=${secret}&issuer=Payment%20Hub&algorithm=SHA1&digits=6&period=30`;
