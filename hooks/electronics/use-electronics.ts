"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAllFeatureFlags } from "@/hooks/features/use-feature-flag";
import {
  FRESH_FOR, readAccount, readBrands, readCategories, setFavorite, watchFavorites, watchListing, watchStore,
  type Cursor, type MyStore, type Page, type PublicAccount,
} from "@/lib/electronics/client";
import type { Brand, Category } from "@/lib/electronics/core";
import type { Item } from "@/lib/electronics/query";

/** May this visitor use the section? null while the flags are loading. Staff may test it while it is closed. `known`: the server saw it open. */
export function useElectronicsOpen(known = false): boolean | null | "failed" {
  const { isAdmin } = useAuth();
  const { flags, loaded } = useAllFeatureFlags();
  if (isAdmin) return true;
  // No flags at all is a browser without a connection, not a closed section.
  if (!flags.size) return known || (loaded ? "failed" : null);
  return flags.get("electronics")?.enabled === true;
}

/** Sellers this person blocked: their listings and stores are not shown in lists. */
export function useBlocked(): (uid: string) => boolean {
  const list = (useAuth().profile as { blockedUsers?: unknown } | null)?.blockedUsers;
  const all = useMemo(() => new Set(Array.isArray(list) ? list : []), [list]);
  return (uid) => all.has(uid);
}

/** Runs an action that needs an account; a guest goes to sign in and comes back to this page. */
export function useMember(): (action: () => void) => void {
  const { user } = useAuth();
  const router = useRouter();
  const path = usePathname();
  return (action) => (user ? action() : router.push(`/login?redirect=${encodeURIComponent(path || "/electronics")}`));
}

export type Loaded<T> = { value: T | null; loading: boolean; failed: boolean };
const WAITING = { value: null, loading: true, failed: false };

/** What `start` watches while `key` is the same; null waits. */
export function useWatch<T>(key: string | null, start: (cb: (v: T | null) => void, onErr: () => void) => () => void): Loaded<T> {
  const [s, set] = useState<Loaded<T>>(WAITING);
  const latest = useRef(start);
  latest.current = start;
  useEffect(() => {
    set(WAITING);
    if (key === null) return;
    return latest.current((value) => set({ value, loading: false, failed: false }), () => set((x) => ({ ...x, loading: false, failed: true })));
  }, [key]);
  return s;
}

/** Read once while `key` is the same; null waits. */
export function useRead<T>(key: string | null, read: () => Promise<T>): Loaded<T> & { retry: () => void } {
  const [tries, setTries] = useState(0);
  const s = useWatch<T>(key === null ? null : `${key}#${tries}`, (cb, onErr) => {
    let alive = true;
    read().then((v) => alive && cb(v), () => alive && onErr());
    return () => void (alive = false);
  });
  return { ...s, retry: () => setTries((n) => n + 1) };
}

/** The clock of a page, for what is counted down. Null until the page runs in the browser: the server's clock would not match. */
export function useNow(every = 1000): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}

/** Draws again when `until` comes, for what is shown only until then. */
export function useUntil(until: number | null): void {
  const [, again] = useState(0);
  useEffect(() => {
    const left = until === null ? 0 : until - Date.now();
    if (left <= 0 || left > 2 ** 31 - 1000) return;
    const id = setTimeout(() => again((n) => n + 1), left + 50);
    return () => clearTimeout(id);
  }, [until]);
}

export interface Catalog { categories: Category[]; brands: Brand[]; loading: boolean; failed: boolean; retry: () => void }
export function useCatalog(): Catalog {
  const r = useRead("catalog", () => Promise.all([readCategories(), readBrands()]));
  return { categories: r.value?.[0] ?? [], brands: r.value?.[1] ?? [], loading: r.loading, failed: r.failed, retry: r.retry };
}

/** The own version of a hidden listing depends on who asks, so the watch starts again when the account changes. */
export function useListing(id: string): Loaded<Item> {
  const { user, loading } = useAuth();
  return useWatch<Item>(loading || !id ? null : `${id} ${user?.uid ?? ""}`, (cb, onErr) => watchListing(id, cb, onErr));
}
export function useStore(uid: string | null | undefined): Loaded<MyStore> {
  const { user, loading } = useAuth();
  return useWatch<MyStore>(loading || !uid ? null : `${uid} ${user?.uid ?? ""}`, (cb, onErr) => watchStore(uid as string, cb, onErr));
}
export const useAccount = (uid: string | null | undefined): PublicAccount | null =>
  useRead(uid || null, () => readAccount(uid as string)).value;

/* ------------------------------ lists ------------------------------ */
/** Pages read in one go while none has anything to show; then the person decides whether to go on. */
const SCAN_PAGES = 5;
const KEPT_FEEDS = 6;

export interface Feed<T> {
  items: T[];
  loading: boolean;
  failed: boolean;
  hasMore: boolean;
  /** Stopped after several pages with nothing to show; loadMore goes on. */
  paused: boolean;
  loadMore: () => void;
  refresh: () => void;
}
type Kept = { items: unknown[]; cursor: Cursor; hasMore: boolean; paused: boolean; at: number };
/** Going back to a list, or taking a filter off again, does not pay for the same pages twice. The latest last. */
const kept = new Map<string, Kept>();
function keepFeed(key: string, value: Kept) {
  kept.delete(key);
  kept.set(key, value);
  if (kept.size > KEPT_FEEDS) kept.delete(kept.keys().next().value as string);
}

/**
 * A paged list. `key` names the list: a new key starts it over; null waits. `cached` lists open again as they were
 * for five minutes: only for what everyone sees the same.
 */
export function useFeed<T>(
  key: string | null, fetch: (cursor: Cursor) => Promise<Page<T>>, idOf: (x: T) => string, keep: (x: T) => boolean, cached = false,
): Feed<T> {
  const [state, setState] = useState({ items: [] as T[], loading: true, failed: false, hasMore: true, paused: false });
  const now = useRef({ key, fetch, idOf, keep, cursor: null as Cursor, items: [] as T[], at: 0, run: 0, busy: false });
  Object.assign(now.current, { key, fetch, idOf, keep });

  const load = useCallback(async (restart: boolean) => {
    const c = now.current;
    const listKey = c.key;
    if (listKey === null || (c.busy && !restart)) return;
    const run = restart ? ++c.run : c.run;
    c.busy = true;
    setState((s) => ({ ...s, loading: true, failed: false, paused: false }));
    try {
      const before = restart ? [] : c.items;
      const seen = new Set(before.map(c.idOf));
      const fresh: T[] = [];
      let cursor = restart ? null : c.cursor;
      let page: Page<T>;
      let pages = 0;
      do {
        page = await c.fetch(cursor);
        if (run !== c.run) return;
        cursor = page.cursor;
        for (const x of page.items) {
          if (!c.keep(x) || seen.has(c.idOf(x))) continue;
          seen.add(c.idOf(x));
          fresh.push(x);
        }
      } while (!fresh.length && page.hasMore && ++pages < SCAN_PAGES);
      c.cursor = cursor;
      c.items = [...before, ...fresh];
      c.busy = false;
      if (restart) c.at = Date.now();
      const paused = !fresh.length && page.hasMore;
      if (cached) keepFeed(listKey, { items: c.items, cursor, hasMore: page.hasMore, paused, at: c.at });
      setState({ items: c.items, loading: false, failed: false, hasMore: page.hasMore, paused });
    } catch (e) {
      if (run !== c.run) return;
      c.busy = false;
      console.error("[electronics] list failed:", (e as { code?: string })?.code ?? "offline");
      setState((s) => ({ ...s, loading: false, failed: true }));
    }
  }, [cached]);

  useEffect(() => {
    const c = now.current;
    c.busy = false;
    const old = key !== null && cached ? kept.get(key) : undefined;
    if (old && Date.now() - old.at < FRESH_FOR) {
      Object.assign(c, { items: (old.items as T[]).filter(c.keep), cursor: old.cursor, at: old.at });
      setState({ items: c.items, loading: false, failed: false, hasMore: old.hasMore, paused: old.paused });
    } else {
      Object.assign(c, { items: [], cursor: null });
      setState({ items: [], loading: true, failed: false, hasMore: true, paused: false });
      if (key !== null) void load(true);
    }
    return () => void c.run++;
  }, [key, cached, load]);

  const loadMore = useCallback(() => void load(now.current.cursor === null), [load]);
  const refresh = useCallback(() => void load(true), [load]);
  return { ...state, loadMore, refresh };
}

/* ------------------------------ favorites ------------------------------ */
export interface Favorites {
  ids: string[] | null;
  failed: boolean;
  has: (id: string) => boolean;
  toggle: (id: string) => void;
}
export function useFavorites(): Favorites {
  const { user } = useAuth();
  const toast = useToast();
  const member = useMember();
  const { value: ids, failed } = useWatch<string[]>(user?.uid ?? null, (cb, onErr) => watchFavorites(user?.uid as string, cb, onErr));
  const set = useMemo(() => new Set(ids ?? []), [ids]);
  return {
    ids,
    failed,
    has: (id) => set.has(id),
    toggle: (id) => member(() => {
      if (user && ids) setFavorite(user.uid, id, !set.has(id)).catch(() => toast.error("تعذّر تحديث المفضلة. حاول مجدداً."));
    }),
  };
}
