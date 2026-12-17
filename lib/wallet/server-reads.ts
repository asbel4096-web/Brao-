import { getAdminApp, getAdminFirestore } from "@/lib/admin/api-helpers";

/**
 * Wallet Task 9 (2026-12-17): read-only lookups the proxies use to fill old response fields the
 * callables do not return (e.g. the balance after a transfer). Called only AFTER the callable
 * succeeded, so they never throw: a failed read gives null, and the route still reports success.
 */

async function readDoc(path: string): Promise<Record<string, unknown> | null> {
  try {
    const snap = await getAdminFirestore(getAdminApp()).doc(path).get();
    return snap.exists ? snap.data() ?? null : null;
  } catch {
    return null;
  }
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/** The ledger entry written by the callable: signed amount, the owner's balance after it, owner. */
export async function readLedgerEntry(
  txId: unknown
): Promise<{ amount: number | null; balanceAfter: number | null; userId: string | null } | null> {
  if (typeof txId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(txId)) return null;
  const d = await readDoc(`walletTransactions/${txId}`);
  return d ? { amount: num(d.amount), balanceAfter: num(d.balanceAfter), userId: str(d.userId) } : null;
}

/** A top-up request's owner and amount (for the admin log and the awaiting_second response). */
export async function readTopupRequest(
  requestId: string
): Promise<{ userId: string | null; amount: number | null } | null> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(requestId)) return null;
  const d = await readDoc(`topupRequests/${requestId}`);
  return d ? { userId: str(d.userId), amount: num(d.amount) } : null;
}
