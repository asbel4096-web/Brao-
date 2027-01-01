/** The shop's own reads and changes. Every change is checked again by the server. */
import { collection, doc, documentId, getCountFromServer, getDocsFromServer, limit, orderBy, query, startAfter, where, type QueryDocumentSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { call, forgetRefused, upload, uploadPhoto, watch, type Files, type Uploaded } from "@/lib/electronics/client";
import { isLocalFile } from "@/lib/electronics/form";
import { contactsOf, countersOf, statsDays } from "@/lib/electronics/stats";
import { items, itemsOf, pageOfItems, readItem, readOne } from "./client";
import { parsePrivate, type PartsItem, type PartsPrivate } from "./core";
import { itemPayload, parseReview, type ItemForm, type PartsReview } from "./desk";
import type { Answer, Batch } from "./import";
import { searchKeys, type PartsPage } from "./search";

/* ------------------------------ reads ------------------------------ */
export const watchReview = (uid: string, cb: (r: PartsReview | null) => void, onErr: () => void) =>
  watch(doc(db, "partsStoreReviews", uid), (_, d) => parseReview(d), cb, onErr);

export type StockFilter = "all" | "out" | "hidden" | "noPhoto" | "noPrice";
/** One condition at a time has an index; the others are checked by the caller. */
export function readMine(uid: string, filter: StockFilter, text: string, cursor: unknown): Promise<PartsPage> {
  const words = searchKeys(text);
  const one = words.length ? [where("words", "array-contains-any", words)]
    : filter === "out" ? [where("availability", "==", "out")] : filter === "hidden" ? [where("hidden", "==", true)] : [];
  return pageOfItems(query(items(), where("ownerId", "==", uid), ...one), cursor);
}
const readOwn = (id: string) => readOne("partsItemsPrivate", id, (_, d) => parsePrivate(d));
export const readPrivates = async (ids: string[]): Promise<Map<string, PartsPrivate>> =>
  new Map((await Promise.all(ids.map(async (id) => [id, await readOwn(id)] as const))).filter((x): x is [string, PartsPrivate] => x[1] !== null));
/** A part of this shop to change or copy; null when it is gone or not theirs. */
export async function readMyItem(uid: string, id: string): Promise<{ item: PartsItem; own: PartsPrivate } | null> {
  const [item, own] = await Promise.all([readItem(id), readOwn(id)]);
  return item && own && item.ownerId === uid && !item.removed ? { item, own } : null;
}

export async function readCounts(uid: string): Promise<{ out: number; low: number }> {
  const [out, low] = await Promise.all(["out", "low"].map((a) => getCountFromServer(query(items(), where("ownerId", "==", uid), where("availability", "==", a)))));
  return { out: out.data().count, low: low.data().count };
}
export interface Figures { visits: number; contacts: number; top: { item: PartsItem; views: number }[] }
export async function readFigures(uid: string): Promise<Figures> {
  const all = collection(db, "partsStats");
  const [days, most] = await Promise.all([
    getDocsFromServer(query(collection(all, uid, "days"), where(documentId(), ">=", statsDays(Date.now())[0]))),
    getDocsFromServer(query(all, where("ownerId", "==", uid), orderBy("views", "desc"), limit(5))),
  ]);
  const counters = days.docs.map((d) => countersOf(d.data()));
  const top = await Promise.all(most.docs.map(async (d) => ({ item: await readItem(d.id), views: countersOf(d.data()).views })));
  return {
    visits: counters.reduce((n, c) => n + c.storeViews, 0), contacts: counters.reduce((n, c) => n + contactsOf(c), 0),
    top: top.filter((t): t is Figures["top"][number] => t.item !== null && t.views > 0),
  };
}

const PAGE = 500;
async function everyDoc(name: string, uid: string, on: (n: number) => void): Promise<QueryDocumentSnapshot[]> {
  const all: QueryDocumentSnapshot[] = [];
  for (;;) {
    const last = all[all.length - 1];
    const s = await getDocsFromServer(query(collection(db, name), where("ownerId", "==", uid), orderBy(documentId()), ...(last ? [startAfter(last)] : []), limit(PAGE)));
    all.push(...s.docs);
    on(s.docs.length);
    if (s.docs.length < PAGE) return all;
  }
}
/** The whole stock, for a file. What staff took away is left out: it cannot be changed. */
export async function readStock(uid: string, on: (read: number) => void): Promise<{ item: PartsItem; own: PartsPrivate | null }[]> {
  let read = 0;
  const count = (n: number) => on((read += n));
  const [pub, priv] = await Promise.all([everyDoc("partsItems", uid, count), everyDoc("partsItemsPrivate", uid, () => {})]);
  const own = new Map(priv.map((d) => [d.id, parsePrivate(d.data())]));
  return itemsOf(pub).filter((i) => !i.removed).map((item) => ({ item, own: own.get(item.id) ?? null }));
}

/* ------------------------------ changes ------------------------------ */
/** `waiting`: the new name or pictures are shown once a reviewer accepted them. `papers` only while the shop is not approved. */
export async function saveShop(
  uid: string, store: Record<string, unknown>, papers: string[], revision: number | null, files: Files, uploaded: Uploaded,
): Promise<{ status: string; waiting: boolean }> {
  try {
    const data = { ...store };
    for (const f of ["logo", "cover"]) {
      const key = data[f];
      if (typeof key === "string" && isLocalFile(key)) data[f] = uploaded[key] ??= await uploadPhoto(uid, files[key], "parts-images");
    }
    const documents: string[] = [];
    for (const key of papers) documents.push(isLocalFile(key) ? uploaded[key] ??= await upload(`private-docs/${uid}/parts-store`, files[key]) : key);
    const r = await call("savePartsStore", { store: data, documents, ...(revision !== null && { revision }) });
    return { status: String(r.status), waiting: r.waiting === true };
  } catch (e) {
    return forgetRefused(e, uploaded, ["logo", "cover", "documents"]);
  }
}
export const closeShop = (closed: boolean) => call("setPartsStoreClosed", { closed });
export const deleteShop = () => call("deletePartsStore", {});

/** Adds a part or saves its whole form. `id` stays the same when it is sent again, so a lost answer leaves one part. */
export async function saveItem(uid: string, id: string, form: ItemForm, at: { revision: number; stockVersion: number } | null, files: Files, uploaded: Uploaded): Promise<void> {
  try {
    for (const key of form.images) if (isLocalFile(key)) uploaded[key] ??= await uploadPhoto(uid, files[key], "parts-images");
    await call("savePartsItem", { itemId: id, item: itemPayload(form, uploaded), ...at });
  } catch (e) {
    forgetRefused(e, uploaded, ["images"]);
  }
}
/** Added to what the server has. */
export const changeStock = async (itemId: string, delta: number): Promise<{ quantity: number; availability: string }> => {
  const r = await call("changePartsStock", { itemId, delta });
  return { quantity: Number(r.quantity), availability: String(r.availability) };
};
export type BulkAction = "hide" | "show" | "delete" | "price";
export const changeMany = async (itemIds: string[], action: BulkAction, percent?: number): Promise<number> =>
  Number((await call("bulkPartsItems", { itemIds, action, ...(percent !== undefined && { percent }) })).changed ?? 0);
export const sendRows = async (b: Batch) => (await call("importPartsItems", { ...b })) as unknown as { rows: Answer[] };
