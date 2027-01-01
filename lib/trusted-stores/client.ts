/** What visitors read of trusted stores. Every store is written by the server only. */
import {
  collection, getDocs, limit, orderBy, query, startAfter, where, type Query, type QueryDocumentSnapshot,
} from "firebase/firestore";
import { db } from "../firebase";
import { HOME_LIMIT, askOf, fits, parseStore, type Activity, type Filter, type TrustedStore } from "./core";

export const PAGE = 20;
/** Firestore cannot look inside a name, so a search reads the stores and looks here. */
const SEARCH_MAX = 300;
const KEEP_MS = 5 * 60_000;

export interface StoresPage { items: TrustedStore[]; cursor: QueryDocumentSnapshot | null; hasMore: boolean }

async function read(q: Query): Promise<QueryDocumentSnapshot[]> {
  const s = await getDocs(q);
  // Without a connection Firestore answers with what this browser has: nothing is then a failed read.
  if (s.empty && s.metadata.fromCache) throw new Error("offline");
  return s.docs;
}
export const storesOf = (docs: QueryDocumentSnapshot[]) => docs.map((d) => parseStore(d.id, d.data())).filter((s): s is TrustedStore => s !== null);

function ask(open: readonly Activity[], f?: Filter): Query {
  const { equals, among } = askOf(open, f);
  return query(
    collection(db, "trustedStores"),
    ...Object.entries(equals).map(([k, v]) => where(k, "==", v)),
    ...(among ? [where("activity", "in", among)] : []),
    orderBy("rank"),
  );
}

const noneKey = (open: readonly Activity[]) => `bratsho:trusted-stores-none:${open.join(",")}`;
/** The last answer was nothing: no place is kept on the home page, so nothing jumps. */
export function homeWasEmpty(open: readonly Activity[]): boolean {
  try {
    return localStorage.getItem(noneKey(open)) !== null;
  } catch {
    return false;
  }
}

/** Up to twelve, kept for five minutes of the visit. */
export async function fetchHomeStores(open: readonly Activity[]): Promise<TrustedStore[]> {
  if (!open.length) return [];
  const key = `bratsho:trusted-stores:${open.join(",")}`;
  try {
    const kept = JSON.parse(sessionStorage.getItem(key) ?? "null") as { at: number; items: TrustedStore[] } | null;
    if (kept && Array.isArray(kept.items) && Date.now() - kept.at < KEEP_MS) return kept.items;
  } catch {
    // Damaged or not allowed: read it.
  }
  const items = storesOf(await read(query(ask(open), limit(HOME_LIMIT))));
  try {
    sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), items }));
    if (items.length) localStorage.removeItem(noneKey(open));
    else localStorage.setItem(noneKey(open), "1");
  } catch {
    // Only read again next time.
  }
  return items;
}

export async function fetchStores(open: readonly Activity[], f: Filter, after: QueryDocumentSnapshot | null): Promise<StoresPage> {
  if (!open.length) return { items: [], cursor: null, hasMore: false };
  if (f.text) {
    const all = storesOf(await read(query(ask(open, f), limit(SEARCH_MAX))));
    return { items: all.filter((s) => fits(s, f.text)), cursor: null, hasMore: false };
  }
  const docs = await read(query(ask(open, f), ...(after ? [startAfter(after)] : []), limit(PAGE)));
  return { items: storesOf(docs), cursor: docs[docs.length - 1] ?? null, hasMore: docs.length === PAGE };
}
