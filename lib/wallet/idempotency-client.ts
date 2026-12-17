/**
 * Wallet Phase 0 (2026-12-17): client side of the money-route idempotency keys.
 *
 * Rule: keep the same key while the outcome is UNKNOWN (network error, no response), so a retry
 * can never charge twice; start a new key once the server has answered (success or a clear error).
 */
export function newIdempotencyKey(): string {
  const c: Crypto | undefined = typeof crypto !== "undefined" ? crypto : undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

/** One pending key per action name (e.g. "boost:<listingId>:vip"). */
export class PendingKeys {
  private keys = new Map<string, string>();

  get(action: string): string {
    let k = this.keys.get(action);
    if (!k) {
      k = newIdempotencyKey();
      this.keys.set(action, k);
    }
    return k;
  }

  /** Call once the server answered: the next attempt is a new operation. */
  settle(action: string): void {
    this.keys.delete(action);
  }
}
