"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useBlocked, useMember, useRead, useWatch, type Favorites, type Feed, type Loaded } from "@/hooks/electronics/use-electronics";
import { useAllFeatureFlags } from "@/hooks/features/use-feature-flag";
import { FRESH_FOR } from "@/lib/electronics/client";
import { openPart, readItems, readTrial, setFavorite, shopIsShown, watchFavorites, watchShop } from "@/lib/parts-stores/client";
import { FLAG, type PartsItem, type PartsShop } from "@/lib/parts-stores/core";
import type { Car } from "@/lib/parts-stores/fit";
import { PartsSearch, type Hit, type Query } from "@/lib/parts-stores/search";

/**
 * May this visitor use the section? null while it is not known. Staff and the accounts of the trial may while it is closed.
 * `known`: the server saw it open.
 */
export function usePartsOpen(known = false): boolean | null | "failed" {
  const { user, loading, isAdmin } = useAuth();
  const { flags, loaded } = useAllFeatureFlags();
  const open = flags.get(FLAG)?.enabled === true;
  const ask = loaded && flags.size > 0 && !open && !isAdmin && !loading && user;
  const trial = useRead(ask ? `parts trial ${user.uid}` : null, () => readTrial(user?.uid as string));
  if (isAdmin || open) return true;
  // No flags at all is a browser without a connection, not a closed section.
  if (!flags.size) return known || (loaded ? "failed" : null);
  if (loading) return null;
  return user ? (trial.loading ? null : trial.failed ? "failed" : trial.value === true) : false;
}

/* ------------------------------ the buyer's car ------------------------------ */
export interface ChosenCar { label: string; car: Car }
const CAR_KEY = "bratsho:parts-car";
const watchers = new Set<() => void>();
let chosen: ChosenCar | null | undefined;
function current(): ChosenCar | null {
  if (chosen === undefined) {
    try {
      const kept = JSON.parse(sessionStorage.getItem(CAR_KEY) ?? "null") as ChosenCar | null;
      chosen = typeof kept?.label === "string" && kept.car && typeof kept.car === "object" ? kept : null;
    } catch {
      chosen = null;
    }
  }
  return chosen;
}
/** The car parts are looked for. Kept for the visit, so each shop does not ask again. */
export function useCar(): [ChosenCar | null, (c: ChosenCar | null) => void] {
  const car = useSyncExternalStore((cb) => (watchers.add(cb), () => void watchers.delete(cb)), current, () => null);
  const choose = useCallback((c: ChosenCar | null) => {
    chosen = c;
    try {
      if (c) sessionStorage.setItem(CAR_KEY, JSON.stringify(c));
      else sessionStorage.removeItem(CAR_KEY);
    } catch {
      // Only asked again next time.
    }
    watchers.forEach((w) => w());
  }, []);
  return [car, choose];
}

/* ------------------------------ lists ------------------------------ */
/** `reading`: a page on its way; whoever asks meanwhile waits for the same one. */
interface Kept { search: PartsSearch; items: Hit[]; at: number; reading: Promise<void> | null }
const KEPT_LISTS = 6;
/** Coming back from a part does not pay for the same pages again, and the list is where it was. */
const kept = new Map<string, Kept>();
function listOf(key: string, query: Query, fresh = false): Kept {
  const old = kept.get(key);
  if (old && !fresh && Date.now() - old.at < FRESH_FOR) return old;
  const made: Kept = { search: new PartsSearch(readItems, shopIsShown, query), items: [], at: Date.now(), reading: null };
  kept.delete(key);
  kept.set(key, made);
  if (kept.size > KEPT_LISTS) kept.delete(kept.keys().next().value as string);
  return made;
}

/** The answers to `query`, page after page. Null waits. Sellers this person blocked are left out. */
export function usePartsFeed(query: Query | null): Feed<Hit> {
  const blocked = useBlocked();
  const key = query && JSON.stringify(query);
  const [state, setState] = useState({ key: null as string | null, items: [] as Hit[], loading: true, failed: false, hasMore: true });
  const shown = useRef<string | null>(null);

  const load = useCallback(async (k: string, fresh = false) => {
    const list = listOf(k, JSON.parse(k) as Query, fresh);
    const show = (more: object = {}) => shown.current === k && kept.get(k) === list
      && setState({ key: k, items: list.items, loading: false, failed: false, hasMore: !list.search.done, ...more });
    if (list.search.done) return show();
    show({ loading: true });
    try {
      await (list.reading ??= list.search.next().then((page) => void (list.items = [...list.items, ...page])).finally(() => (list.reading = null)));
      show();
    } catch (e) {
      console.error("[parts] list failed:", (e as { code?: string })?.code ?? "offline");
      show({ failed: true });
    }
  }, []);

  useEffect(() => {
    shown.current = key;
    if (!key) return;
    const list = listOf(key, JSON.parse(key) as Query);
    if (!list.items.length || list.reading) void load(key);
    else setState({ key, items: list.items, loading: false, failed: false, hasMore: !list.search.done });
    return () => void (shown.current = null);
  }, [key, load]);

  const now = state.key === key;
  return {
    items: now ? state.items.filter((h) => !blocked(h.item.ownerId)) : [],
    loading: !now || state.loading, failed: now && state.failed, hasMore: !now || state.hasMore, paused: false,
    loadMore: useCallback(() => void (key && load(key)), [key, load]),
    refresh: useCallback(() => void (key && load(key, true)), [key, load]),
  };
}

/* ------------------------------ one document ------------------------------ */
export function usePart(id: string): Loaded<{ item: PartsItem; shop: PartsShop }> & { retry: () => void } {
  const { user, loading, isAdmin } = useAuth();
  return useRead(loading || !id ? null : `part ${id} ${user?.uid ?? ""} ${isAdmin}`, () => openPart(id, isAdmin));
}
export function useShop(uid: string | null | undefined): Loaded<PartsShop> {
  const { user, loading } = useAuth();
  return useWatch<PartsShop>(loading || !uid ? null : `parts shop ${uid} ${user?.uid ?? ""}`, (cb, onErr) => watchShop(uid as string, cb, onErr));
}

export function usePartFavorites(): Favorites {
  const { user } = useAuth();
  const toast = useToast();
  const member = useMember();
  const { value: ids, failed } = useWatch<string[]>(user?.uid ?? null, (cb, onErr) => watchFavorites(user?.uid as string, cb, onErr));
  const all = useMemo(() => new Set(ids ?? []), [ids]);
  return {
    ids, failed,
    has: (id) => all.has(id),
    toggle: (id) => member(() => {
      if (user && ids) setFavorite(user.uid, id, !all.has(id)).catch(() => toast.error("تعذّر تحديث المفضلة. حاول مجدداً."));
    }),
  };
}
