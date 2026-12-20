/**
 * F02 — listing lifetime (same rule as the server's functions/src/listingExpiry/core.ts and the
 * app's ExpiryPanel; numbers checked against contracts/bratsho_contracts.json → listingLifetime).
 *
 * A published listing lives 60 days; «تجديد» (the owner writes renewedAt) makes the server restart
 * the 60 days and republish an expired listing. The end date is server-only (rules).
 */
export const LISTING_LIFETIME_DAYS = 60;
export const REMINDER_DAYS_BEFORE = [3, 1] as const;
/** The renew prompt shows in the last week, and always once expired. */
export const RENEW_PROMPT_WITHIN_DAYS = 7;
const DAY_MS = 86_400_000;

export function toMillis(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const x = v as { toMillis?: () => number; seconds?: number } | null;
  if (!x) return null;
  if (typeof x.toMillis === "function") return x.toMillis();
  if (typeof x.seconds === "number") return x.seconds * 1000;
  return null;
}

/** Whole days left, rounded up; 0 when the date has passed; null without a date. */
export function daysLeft(expiresAt: unknown, nowMs: number): number | null {
  const e = toMillis(expiresAt);
  if (e === null) return null;
  const left = e - nowMs;
  return left <= 0 ? 0 : Math.ceil(left / DAY_MS);
}

export interface ExpiryView {
  expired: boolean;
  daysLeft: number | null;
  /** show the renew prompt */
  prompt: boolean;
  /** amber/red tone */
  urgent: boolean;
  title: string;
}

export function expiryView(
  l: { status?: string | null; sold?: boolean | null; expiresAt?: unknown },
  nowMs: number,
): ExpiryView | null {
  if (!l || l.sold === true) return null;
  const expired = l.status === "expired";
  const left = daysLeft(l.expiresAt, nowMs);
  if (!expired && (l.status !== "approved" || left === null)) return null;
  const prompt = expired || (left !== null && left <= RENEW_PROMPT_WITHIN_DAYS);
  const title = expired
    ? "انتهى إعلانك"
    : left === 0
      ? "إعلانك ينتهي اليوم"
      : left === 1
        ? "إعلانك ينتهي غداً"
        : `إعلانك ينتهي خلال ${left} أيام`;
  return { expired, daysLeft: left, prompt, urgent: expired || (left !== null && left <= 3), title };
}
