/**
 * Wallet Phase 0 (2026-12-17): client side of the money-route idempotency keys.
 *
 * The money sheets keep a key across retries with lib/wallet/user-wallet.ts (attemptKey/keyAfter).
 */
export function newIdempotencyKey(): string {
  const c: Crypto | undefined = typeof crypto !== "undefined" ? crypto : undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

