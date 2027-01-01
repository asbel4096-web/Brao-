"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useRead, useWatch, type Loaded } from "@/hooks/electronics/use-electronics";
import { useAllFeatureFlags } from "@/hooks/features/use-feature-flag";
import { CallError } from "@/lib/electronics/client";
import { readTrack, readTrial, watchCode, watchFix, watchMine, watchOffers, watchOrder } from "@/lib/delivery/client";
import { FLAG, TRACK_EVERY, type Fix, type Offer, type Order, type OrderCode, type Track } from "@/lib/delivery/core";

/** May this account use the section? null while it is not known. Staff and the accounts of the trial may while it is closed. */
export function useDeliveryOpen(): boolean | null | "failed" {
  const { user, loading, isAdmin } = useAuth();
  const { flags, loaded } = useAllFeatureFlags();
  const open = flags.get(FLAG)?.enabled === true;
  const ask = loaded && flags.size > 0 && !open && !isAdmin && !loading && user;
  const trial = useRead(ask ? `delivery trial ${user.uid}` : null, () => readTrial(user?.uid as string));
  if (isAdmin || open) return true;
  // No flags at all is a browser without a connection, not a closed section.
  if (!flags.size) return loaded ? "failed" : null;
  if (loading) return null;
  return user ? (trial.loading ? null : trial.failed ? "failed" : trial.value === true) : false;
}

export function useOrder(id: string): Loaded<Order> {
  const { user, loading } = useAuth();
  return useWatch<Order>(loading || !user ? null : `order ${id} ${user.uid}`, (cb, onErr) => watchOrder(id, cb, onErr));
}
export const useMine = (uid: string | undefined): Loaded<Order[]> => useWatch<Order[]>(uid ? `orders ${uid}` : null, (cb, onErr) => watchMine(uid as string, cb, onErr));
/** `on` false reads nothing. */
export const useCode = (id: string, on: boolean): Loaded<OrderCode> => useWatch<OrderCode>(on ? `code ${id}` : null, (cb, onErr) => watchCode(id, cb, onErr));
export const useFix = (id: string, on: boolean): Loaded<Fix> => useWatch<Fix>(on ? `fix ${id}` : null, (cb, onErr) => watchFix(id, cb, onErr));
export const useOffers = (id: string, on: boolean): Loaded<Offer[]> => useWatch<Offer[]>(on ? `offers ${id}` : null, (cb, onErr) => watchOffers(id, cb, onErr));

/** The public link, asked again every 30 seconds while the page is on screen. `gone`: it was stopped, or the order ended. */
export function useTrack(token: string): { track: Track | null; gone: boolean; failed: boolean; retry: () => void } {
  const [s, set] = useState({ track: null as Track | null, gone: false, failed: false });
  const again = useRef(() => {});
  useEffect(() => {
    let dead = false, over = false, asking = false, at = 0;
    const ask = async () => {
      if (dead || over || asking || document.visibilityState !== "visible") return;
      asking = true;
      try {
        const track = await readTrack(token);
        over = track === null;
        if (!dead) set({ track, gone: over, failed: false });
      } catch (e) {
        over = e instanceof CallError && Object.keys(e.fields).length === 0 && /انتهى هذا الرابط/.test(e.message);
        if (!dead) set((x) => (over ? { track: null, gone: true, failed: false } : { ...x, failed: true }));
      }
      asking = false;
      at = Date.now();
    };
    again.current = () => void ask();
    const back = () => void (Date.now() - at >= TRACK_EVERY && ask());
    void ask();
    const timer = setInterval(() => void ask(), TRACK_EVERY);
    document.addEventListener("visibilitychange", back);
    return () => {
      dead = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [token]);
  return { ...s, retry: () => again.current() };
}
