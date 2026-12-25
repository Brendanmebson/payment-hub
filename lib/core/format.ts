/** "2026-12-25 16:48:56Z", or an en dash when there is no time. */
export const formatTime = (t?: number) => (t ? new Date(t).toISOString().replace("T", " ").slice(0, 19) + "Z" : "–");

/** Minor units (kobo/cents) to "1,234.50 NGN". */
export const formatMoney = (minor: number, currency = "") =>
  `${(minor / 100).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`.trim();
