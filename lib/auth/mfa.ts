import { redis } from "@/lib/core/store";

/** Env var wins (for pinned setups); otherwise the secret saved during first-time enrolment. */
export async function getTotpSecret(): Promise<string | null> {
  return process.env.ADMIN_TOTP_SECRET || (await redis().get<string>("admin:totp")) || null;
}

export type PendingLogin = { enrollSecret?: string };

export async function getPending(id: string): Promise<PendingLogin | null> {
  const v = await redis().get<PendingLogin | string>(`pre:${id}`);
  if (!v) return null;
  return typeof v === "string" ? (JSON.parse(v) as PendingLogin) : v;
}
