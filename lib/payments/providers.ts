/**
 * Test and live credentials live side by side. Whichever one authenticates a webhook decides
 * whether the payment is stored as test or live, so the mode can't drift out of sync with a flag.
 */
export type Credential = { value: string; live: boolean };

const set = (v: string | undefined): v is string => !!v && v.trim() !== "";

export function paystackKeys(): Credential[] {
  const out: Credential[] = [];
  const test = process.env.PAYSTACK_SECRET_KEY_TEST;
  const live = process.env.PAYSTACK_SECRET_KEY_LIVE;
  if (set(test)) out.push({ value: test.trim(), live: false });
  if (set(live)) out.push({ value: live.trim(), live: true });
  // Legacy single key: the sk_test_ / sk_live_ prefix says which mode it is.
  const single = process.env.PAYSTACK_SECRET_KEY;
  if (set(single) && !out.some((c) => c.value === single.trim())) out.push({ value: single.trim(), live: !single.trim().startsWith("sk_test_") });
  return out;
}

export function flutterwaveHashes(): Credential[] {
  const out: Credential[] = [];
  const test = process.env.FLUTTERWAVE_SECRET_HASH_TEST;
  const live = process.env.FLUTTERWAVE_SECRET_HASH_LIVE;
  if (set(test)) out.push({ value: test.trim(), live: false });
  if (set(live)) out.push({ value: live.trim(), live: true });
  // Legacy single hash: FLUTTERWAVE_MODE says which mode it is (default live).
  const single = process.env.FLUTTERWAVE_SECRET_HASH;
  if (set(single) && !out.some((c) => c.value === single.trim())) out.push({ value: single.trim(), live: (process.env.FLUTTERWAVE_MODE ?? "live").toLowerCase() !== "test" });
  return out;
}
