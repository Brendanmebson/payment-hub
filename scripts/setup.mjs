#!/usr/bin/env node
// Generates the admin password hash, TOTP secret and random secrets. Nothing is written to disk.
import { randomBytes, scryptSync } from "node:crypto";

const N = 32768, r = 8, p = 1, keylen = 64, maxmem = 128 * 1024 * 1024; // keep in sync with lib/password.ts
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function ask(q) {
  return new Promise((resolve) => {
    process.stdout.write(q);
    const stdin = process.stdin;
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let s = "";
    const onData = (c) => {
      for (const ch of c) {
        if (ch === "\r" || ch === "\n") { stdin.setRawMode?.(false); stdin.pause(); stdin.off("data", onData); process.stdout.write("\n"); return resolve(s); }
        if (ch === "\u0003") process.exit(1);
        if (ch === "\u007f") s = s.slice(0, -1); else s += ch;
      }
    };
    stdin.on("data", onData);
  });
}

function base32(buf) {
  let bits = 0, v = 0, out = "";
  for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5) { out += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(v << (5 - bits)) & 31];
  return out;
}

const pw = await ask("Choose an admin password (14+ chars): ");
if (pw.length < 14) { console.error("Too short."); process.exit(1); }
if (pw !== (await ask("Repeat it: "))) { console.error("Passwords differ."); process.exit(1); }

const salt = randomBytes(16);
const hash = scryptSync(pw.normalize("NFKC"), salt, keylen, { N, r, p, maxmem });

console.log("\n# Add these to Vercel env vars (Production). Never commit them.\n");
console.log(`ADMIN_PASSWORD_HASH=scrypt:${salt.toString("hex")}:${hash.toString("hex")}`);
console.log(`SESSION_SECRET=${randomBytes(32).toString("hex")}`);
console.log(`CRON_SECRET=${randomBytes(32).toString("hex")}`);
console.log(`FLUTTERWAVE_SECRET_HASH=${randomBytes(32).toString("hex")}   # paste the same value into Flutterwave`);
console.log(`<APP>_HUB_SECRET=${randomBytes(32).toString("hex")}   # one per app; also set in that app`);
console.log("\nNo authenticator setup needed here: the first sign-in shows a QR code to scan.");
console.log("Sign in promptly after deploying, because whoever completes that first step owns the 2FA.");
