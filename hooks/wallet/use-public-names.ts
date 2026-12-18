"use client";

import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { publicName } from "@/lib/wallet/user-wallet";

/**
 * Wallet Task 12 (R23/R24): the public names of transfer counterparts, read from publicProfiles
 * (never users). A uid with no public profile or name maps to null, and the UI shows «مستخدم».
 * The uid itself is never shown. Names are cached for the page's lifetime.
 */
const cache = new Map<string, string | null>();

export function usePublicNames(uids: Array<string | null | undefined>): Record<string, string | null> {
  const wanted = Array.from(new Set(uids.filter((u): u is string => !!u && !u.includes("/")))).sort();
  const keyList = wanted.join(",");
  const [names, setNames] = useState<Record<string, string | null>>(() => fromCache(wanted));

  useEffect(() => {
    let alive = true;
    const list = keyList ? keyList.split(",") : [];
    setNames(fromCache(list));
    const missing = list.filter((u) => !cache.has(u));
    if (missing.length === 0) return;
    Promise.all(
      missing.map((u) =>
        getDoc(doc(db, "publicProfiles", u))
          .then((s) => cache.set(u, s.exists() ? publicName(s.data()) : null))
          .catch(() => {
            /* not cached: a later render tries again */
          })
      )
    ).then(() => {
      if (alive) setNames(fromCache(list));
    });
    return () => {
      alive = false;
    };
  }, [keyList]);

  return names;
}

function fromCache(uids: string[]): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const u of uids) out[u] = cache.get(u) ?? null;
  return out;
}
