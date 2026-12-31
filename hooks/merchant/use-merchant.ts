"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useElectronicsOpen, useWatch, type Loaded } from "@/hooks/electronics/use-electronics";
import { useAllFeatureFlags } from "@/hooks/features/use-feature-flag";
import { useRealEstateOpen } from "@/hooks/real-estate/use-real-estate";
import type { Cursor, Page } from "@/lib/electronics/client";
import { sectionFacts, watchMerchant, type SectionFacts } from "@/lib/merchant/client";
import { departmentOf, departmentsToShow, sectionOpen, type DepartmentFacts, type Merchant } from "@/lib/merchant/core";
import type { Listing } from "@/lib/types";

/** The live record. The own version of a hidden one depends on who asks, so the watch starts again when the account changes. */
export function useMerchant(uid: string | null): Loaded<Merchant> {
  const { user, loading } = useAuth();
  return useWatch<Merchant>(loading || !uid ? null : `${uid} ${user?.uid ?? ""}`, (cb, onErr) => watchMerchant(uid as string, cb, onErr));
}

const LISTED = ["cars", "parts", "services"];
export interface Departments {
  shown: string[];
  /** Null when it is not known: not read, or a guest. */
  count: (d: string) => number | null;
  failed: (d: string) => boolean;
  retry: (d: string) => void;
  listings: Record<string, Listing[]>;
  facts: DepartmentFacts;
  storeVerified: boolean;
  providerVisible: boolean;
  loading: boolean;
}

/** The sections of a page. Each is read on its own: one that fails does not take the others away. */
export function useDepartments(uid: string, chosen: string[], items: Listing[], itemsRead: boolean | null, realEstateForGuests: boolean): Departments {
  const { user, loading: signingIn } = useAuth();
  const signedIn = !!user;
  const electronics = useElectronicsOpen(), realEstate = sectionOpen(useRealEstateOpen(), useAllFeatureFlags().flags.size > 0);
  const [facts, setFacts] = useState<Record<string, SectionFacts | "failed">>({});
  const run = useRef(0);
  const wanted = chosen.join(" ");
  const read = useCallback((d: string) => {
    const mine = run.current;
    const put = (v: SectionFacts | "failed") => { if (run.current === mine) setFacts((x) => ({ ...x, [d]: v })); };
    sectionFacts(d, uid, signedIn).then(put, () => put("failed"));
  }, [uid, signedIn]);
  useEffect(() => {
    run.current++;
    setFacts({});
    if (!signingIn && wanted) wanted.split(" ").forEach(read);
    return () => void run.current++;
  }, [wanted, read, signingIn]);

  const listings = useMemo(() => {
    const by: Record<string, Listing[]> = { cars: [], parts: [], services: [] };
    for (const l of items) by[departmentOf(l)].push(l);
    return by;
  }, [items]);
  const read1 = Object.values(facts).filter((f): f is SectionFacts => f !== "failed");
  const all: DepartmentFacts = {
    agentVisible: !signedIn && realEstateForGuests, electronicsStoreVisible: false, providerVisible: false, ...Object.assign({}, ...read1),
    signedIn, realEstateOpen: signedIn ? realEstate === true : realEstateForGuests, electronicsOpen: electronics === true,
    counts: { ...Object.fromEntries(LISTED.map((d) => [d, listings[d].length])), ...Object.assign({}, ...read1.map((f) => f.counts ?? {})) },
  };
  const failed = (d: string) => (LISTED.includes(d) && itemsRead === false)
    || (facts[d] === "failed" && !listings[d]?.length && !(d === "electronics" && electronics === false) && !(d === "real_estate" && realEstate === false))
    || (d === "electronics" && electronics === "failed") || (d === "real_estate" && signedIn && realEstate === "failed");
  return {
    shown: departmentsToShow(chosen, all, chosen.filter(failed)), failed, listings, facts: all,
    count: (d) => (failed(d) || (d === "real_estate" && !signedIn) ? null : all.counts[d] ?? null),
    // The listings and the flags come with the page.
    retry: (d) => (facts[d] === "failed" && !(LISTED.includes(d) && itemsRead === false) ? read(d) : window.location.reload()),
    storeVerified: read1.some((f) => f.storeVerified), providerVisible: all.providerVisible,
    loading: signingIn || itemsRead === null || chosen.some((d) => !(d in facts)) 
      || (electronics === null && chosen.includes("electronics")) || (realEstate === null && signedIn && chosen.includes("real_estate")),
  };
}

/** Pages of a section, read on by a button. `key`: what is asked; another key starts over. */
export function usePaged<T>(key: string, fetch: (cursor: Cursor) => Promise<Page<T>>) {
  const EMPTY = { items: [] as T[], cursor: null as Cursor, hasMore: true, loading: false, failed: false };
  const [s, set] = useState(EMPTY);
  const latest = useRef(fetch);
  latest.current = fetch;
  const run = useRef(0);
  const load = useCallback((from: Cursor, before: T[]) => {
    const mine = ++run.current;
    set({ items: before, cursor: from, hasMore: true, loading: true, failed: false });
    latest.current(from).then(
      (p) => { if (run.current === mine) set({ items: [...before, ...p.items], cursor: p.cursor, hasMore: p.hasMore, loading: false, failed: false }); },
      () => { if (run.current === mine) set({ items: before, cursor: from, hasMore: true, loading: false, failed: true }); },
    );
  }, []);
  useEffect(() => {
    load(null, []);
    return () => void run.current++;
  }, [key, load]);
  return { ...s, more: () => { if (!s.loading) load(s.cursor, s.items); } };
}
