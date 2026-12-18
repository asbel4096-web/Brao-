"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DEFAULT_P2P, parseP2pLimits, type P2pLimits } from "@/lib/wallet/user-wallet";

/**
 * Wallet Task 12: the configured P2P limits from config/wallet (world-readable; the limits only,
 * the receiving accounts live in a server-only doc). Read like the server reads it. The remaining
 * daily allowance is server-only, so the transfer sheet shows the configured limits.
 */
export function useP2pLimits(): { limits: P2pLimits; loading: boolean } {
  const [limits, setLimits] = useState<P2pLimits>(DEFAULT_P2P);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, "config", "wallet"),
      (snap) => {
        setLimits(parseP2pLimits(snap.exists() ? snap.data() : undefined));
        setLoading(false);
      },
      () => {
        setLimits(DEFAULT_P2P);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return { limits, loading };
}
