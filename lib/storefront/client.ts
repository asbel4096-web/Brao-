/**
 * F06 — calls to the store callables (functions/src/storefront/handlers.ts) and the @handle lookup.
 * Counting failures never break the page: tracking is fire-and-forget.
 */
import { getFunctions, httpsCallable } from "firebase/functions";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { normalizeHandle, type StoreEvent, type StoreStats } from "./core";

const fns = () => getFunctions(auth.app, "us-central1");

/** usernames/{handle} → uid (public read), or null. */
export async function resolveStoreHandle(raw: string): Promise<string | null> {
  const h = normalizeHandle(raw);
  if (!h) return null;
  const snap = await getDoc(doc(db, "usernames", h));
  const uid = snap.exists() ? snap.data()?.uid : null;
  return typeof uid === "string" && uid ? uid : null;
}

/** The account's store handle if it really owns it (the profile name alone can be typed by anyone). */
export async function ownedHandle(uid: string, username?: string | null): Promise<string | null> {
  const h = username ? normalizeHandle(username) : null;
  if (!h) return null;
  try {
    return (await resolveStoreHandle(h)) === uid ? h : null;
  } catch {
    return null;
  }
}

export function trackStoreEvent(storeUid: string, event: StoreEvent): void {
  httpsCallable(fns(), "recordStoreEvent")({ storeUid, event }).catch(() => {});
}

export async function claimStoreHandle(handle: string): Promise<string> {
  const r = await httpsCallable<{ handle: string }, { ok: boolean; handle: string }>(fns(), "claimStoreHandle")({ handle });
  return r.data.handle;
}

export async function fetchStoreStats(uid?: string): Promise<StoreStats> {
  const r = await httpsCallable<{ uid?: string }, StoreStats>(fns(), "getStoreStats")(uid ? { uid } : {});
  return r.data;
}
