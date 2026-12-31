"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAllFeatureFlags } from "@/hooks/features/use-feature-flag";
import {
  readAccount, setFavorite, watchAgent, watchBusiness, watchFavorites, watchProperty, type Cursor, type Page, type PublicAccount,
} from "@/lib/real-estate/client";
import { isPropertyVisible, type Property, type PropertyAgent, type PropertyBusiness } from "@/lib/real-estate/core";

/** May this account use the section? null while the flags are loading. Staff may test it while it is closed. */
export function useRealEstateOpen(): boolean | null {
  const { isAdmin } = useAuth();
  const { flags, loaded } = useAllFeatureFlags();
  if (isAdmin) return true;
  return loaded ? flags.get("real_estate")?.enabled === true : null;
}

/** Pages read in one go while none has a listing to show; then the person decides whether to go on. */
const SCAN_PAGES = 5;

export interface Feed<T = Property> {
  items: T[];
  loading: boolean;
  failed: boolean;
  hasMore: boolean;
  /** Stopped after several pages with nothing to show; loadMore goes on. */
  paused: boolean;
  loadMore: () => void;
  refresh: () => void;
}

const visible = (p: Property) => isPropertyVisible(p.status, p.expiresAt, Date.now());
/** Listings; without `keep` those everybody may see. */
export const useFeed = (key: string, fetch: ((cursor: Cursor) => Promise<Page<Property>>) | null, keep = visible) => useList(key, fetch, keep);

/** A paged list. `key` names the list: a new key starts it over. `fetch` null waits. */
export function useList<T extends { id: string }>(
  key: string,
  fetch: ((cursor: Cursor) => Promise<Page<T>>) | null,
  keep: (x: T) => boolean = () => true,
): Feed<T> {
  const [state, setState] = useState({ items: [] as T[], loading: true, failed: false, hasMore: true, paused: false });
  const now = useRef({ fetch, keep, cursor: null as Cursor, items: [] as T[], run: 0, busy: false });
  now.current.fetch = fetch;
  now.current.keep = keep;

  const load = useCallback(async (restart: boolean) => {
    const c = now.current;
    if (!c.fetch || (c.busy && !restart)) return;
    const run = restart ? ++c.run : c.run;
    c.busy = true;
    setState((s) => ({ ...s, loading: true, failed: false, paused: false }));
    try {
      const before = restart ? [] : c.items;
      const seen = new Set(before.map((p) => p.id));
      const fresh: T[] = [];
      let cursor = restart ? null : c.cursor, page: Page<T>, pages = 0;
      do {
        page = await c.fetch(cursor);
        if (run !== c.run) return;
        cursor = page.cursor;
        for (const p of page.items) if (c.keep(p) && !seen.has(p.id)) seen.add(p.id), fresh.push(p);
      } while (!fresh.length && page.hasMore && ++pages < SCAN_PAGES);
      c.cursor = cursor;
      c.items = [...before, ...fresh];
      c.busy = false;
      setState({ items: c.items, loading: false, failed: false, hasMore: page.hasMore, paused: !fresh.length && page.hasMore });
    } catch (e) {
      if (run !== c.run) return;
      c.busy = false;
      console.error("[real-estate] list failed:", (e as { code?: string })?.code);
      setState((s) => ({ ...s, loading: false, failed: true }));
    }
  }, []);

  const ready = fetch !== null;
  useEffect(() => {
    const c = now.current;
    c.items = [];
    setState({ items: [], loading: true, failed: false, hasMore: true, paused: false });
    if (ready) void load(true);
    return () => void c.run++;
  }, [key, ready, load]);

  const loadMore = useCallback(() => void load(now.current.items.length === 0 && now.current.cursor === null), [load]);
  const refresh = useCallback(() => void load(true), [load]);
  return { ...state, loadMore, refresh };
}

export type Loaded<T> = { value: T | null; loading: boolean; failed: boolean };

type Watch<T> = (cb: (v: T | null) => void, onErr: () => void) => () => void;
/** Something read as it changes. `key` names it: a new key starts over. `watch` null waits, and so does a signed-out reader. */
export function useWatch<T>(key: string, watch: Watch<T> | null): Loaded<T> {
  const { user } = useAuth();
  const [s, set] = useState<Loaded<T>>({ value: null, loading: true, failed: false });
  const now = useRef(watch);
  now.current = watch;
  const ready = watch !== null;
  useEffect(() => {
    set({ value: null, loading: true, failed: false });
    if (!user || !ready) return;
    return now.current!((value) => set({ value, loading: false, failed: false }), () => set((x) => ({ ...x, loading: false, failed: true })));
  }, [key, user, ready]);
  return s;
}

export const useProperty = (id: string) => useWatch<Property>(`property:${id}`, id ? (cb, err) => watchProperty(id, cb, err) : null);

/** The proof of business of this account; value null: none was sent. */
export function useMyBusiness(): Loaded<PropertyBusiness> {
  const { user } = useAuth();
  const uid = user?.uid;
  const [s, set] = useState<Loaded<PropertyBusiness>>({ value: null, loading: true, failed: false });
  useEffect(() => {
    set({ value: null, loading: true, failed: false });
    if (!uid) return;
    return watchBusiness(uid, (value) => set({ value, loading: false, failed: false }), () => set({ value: null, loading: false, failed: true }));
  }, [uid]);
  return s;
}

/** An advertiser: their card when they have one, else the name and photo of the account. */
export function useAdvertiser(uid: string) {
  const { user } = useAuth();
  const [card, setCard] = useState<Loaded<PropertyAgent>>({ value: null, loading: true, failed: false });
  const [account, setAccount] = useState<PublicAccount | null>(null);
  useEffect(() => {
    setCard({ value: null, loading: true, failed: false });
    setAccount(null);
    if (!user || !uid) return;
    let alive = true;
    readAccount(uid).then((a) => alive && setAccount(a)).catch(() => {});
    const stop = watchAgent(uid, (value) => setCard({ value, loading: false, failed: false }), () => setCard({ value: null, loading: false, failed: true }));
    return () => {
      alive = false;
      stop();
    };
  }, [uid, user]);
  return {
    card: card.value,
    loading: card.loading,
    failed: card.failed,
    account,
    name: card.value?.name || account?.name || "معلن",
    picture: card.value?.logo || account?.photo || "",
  };
}

export interface Favorites {
  ids: string[] | null;
  failed: boolean;
  has: (id: string) => boolean;
  toggle: (id: string) => void;
}

export function useFavorites(): Favorites {
  const { user } = useAuth();
  const toast = useToast();
  const [ids, setIds] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setIds(null);
    if (!user) return;
    return watchFavorites(user.uid, (v) => (setIds(v), setFailed(false)), () => setFailed(true));
  }, [user]);
  const set = useMemo(() => new Set(ids ?? []), [ids]);
  return {
    ids,
    failed,
    has: (id) => set.has(id),
    toggle: (id) => {
      if (!user || !ids) return;
      setFavorite(user.uid, id, !set.has(id)).catch(() => toast.error("تعذّر تحديث المفضلة. حاول مجدداً."));
    },
  };
}
