/** What staff read about parts shops, and the calls of their decisions. Everything is from the server: a list the browser kept is no base for a decision. */
import { collection, doc, getDocFromServer, getDocsFromServer, limit, orderBy, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { call, pageOf, type Cursor, type Page } from "@/lib/electronics/client";
import { items, shops } from "./client";
import { REPORT_TARGETS, parseItem, parseShop, type PartsItem, type PartsShop } from "./core";

const shown = <T>(p: Page<T | null>): Page<T> => ({ ...p, items: p.items.filter((x): x is T => x !== null) as T[] });

/** `status` null: all, newest first. Otherwise those that wait the longest come first. */
export const fetchStaffShops = async (status: string | null, cursor: Cursor): Promise<Page<PartsShop>> =>
  shown(await pageOf(status ? query(shops(), where("status", "==", status), orderBy("createdAt", "asc")) : query(shops(), orderBy("createdAt", "desc")), cursor, (d) => parseShop(d.id, d.data())));

/** Shown shops that asked for a new name or pictures. */
export async function fetchChanges(cursor: Cursor): Promise<Page<PartsShop>> {
  const page = await pageOf(query(collection(db, "partsStoreReviews"), where("change.status", "==", "pending"), orderBy("updatedAt", "asc")), cursor, (d) => d.id);
  const read = await Promise.all(page.items.map((uid) => getDocFromServer(doc(shops(), uid))));
  // The change of a stopped shop waits until the shop is back.
  return shown({ ...page, items: read.map((d) => (d.exists() ? parseShop(d.id, d.data()) : null)).filter((s) => s?.status === "approved") });
}
export const fetchRecent = async (cursor: Cursor): Promise<Page<PartsItem>> =>
  shown(await pageOf(query(items(), orderBy("createdAt", "desc")), cursor, (d) => parseItem(d.id, d.data())));

export interface PartsReport { id: string; targetType: string; partsItemId: unknown; targetUserId: unknown; reason: string; description: string }
/** Open reports, oldest first. */
export async function readReports(): Promise<PartsReport[]> {
  const s = await getDocsFromServer(query(collection(db, "reports"), where("status", "==", "pending"), where("targetType", "in", Object.values(REPORT_TARGETS)), limit(100)));
  const words = (v: unknown) => (typeof v === "string" ? v : "");
  return s.docs
    .map((d) => ({ at: d.data().createdAt?.toMillis?.() ?? 0, id: d.id, targetType: words(d.data().targetType), partsItemId: d.data().partsItemId, targetUserId: d.data().targetUserId, reason: words(d.data().reason), description: words(d.data().description) }))
    .sort((a, b) => a.at - b.at);
}
/** Accounts that use the section while it is closed. */
export const readTrials = async (): Promise<string[]> => (await getDocsFromServer(query(collection(db, "partsTrial"), limit(100)))).docs.map((d) => d.id);

export const setTrial = (uid: string, on: boolean) => call("setPartsTrial", { uid, on });
export const setLimit = (storeId: string, limit: number) => call("setPartsStoreLimit", { storeId, limit });
export const reviewShop = (payload: object) => call("reviewPartsStore", { ...payload });
export const removeItem = (itemId: string, why: object) => call("removePartsItem", { itemId, ...why });
export const restoreItem = (itemId: string) => call("restorePartsItem", { itemId });
/** A private paper as a picture for this page only. The server records who opened it. */
export async function openShopPaper(storeId: string, index: number): Promise<string> {
  const r = await call("partsStaffFile", { storeId, index });
  return `data:${/^image\/(jpeg|png|webp)$/.test(String(r.type)) ? r.type : "image/jpeg"};base64,${r.data}`;
}
