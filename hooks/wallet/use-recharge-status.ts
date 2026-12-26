"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { rechargeStatus, type RechargeStatus } from "@/lib/wallet/recharge";
import { rechargeCardsStatus } from "@/lib/wallet/recharge-callables";

/** Whether recharge by card is on, asked once each time `active` turns true. Null until the answer. */
export function useRechargeStatus(active = true): RechargeStatus | null {
  const uid = useAuth().user?.uid;
  const [status, setStatus] = useState<RechargeStatus | null>(null);

  useEffect(() => {
    if (!active || !uid) return;
    let current = true;
    setStatus(null);
    void rechargeStatus(() => rechargeCardsStatus({})).then((s) => {
      if (current) setStatus(s);
    });
    return () => {
      current = false;
    };
  }, [active, uid]);

  return status;
}
