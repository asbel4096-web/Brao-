"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DEFAULT_P2P, parseP2pLimits, type P2pLimits } from "@/lib/wallet/user-wallet";

/**
 * Wallet Task 12: the configured P2P limits from config/wallet (world-readable; the limits only,
 * the receiving accounts live in a server-only doc). Read like the server reads it. The remaining
 * daily allowance is server-only, so the transfer sheet shows the configured limits.
 * A missing doc or p2p map means the server defaults; a failed read is `failed` (the sheet then
 * says so and disables confirm instead of assuming the defaults).
 */
export function useP2pLimits(): { limits: P2pLimits; loading: boolean; failed: boolean; retry: () => void } {
  const [limits, setLimits] = useState<P2pLimits>(DEFAULT_P2P);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setLoading(true);
    setFailed(false);
    const unsub = onSnapshot(
      doc(db, "config", "wallet"),
      (snap) => {
        setLimits(parseP2pLimits(snap.exists() ? snap.data() : undefined));
        setLoading(false);
      },
      () => {
        setFailed(true);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [attempt]);

  return { limits, loading, failed, retry: () => setAttempt((n) => n + 1) };
}
