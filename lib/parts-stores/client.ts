/** Car parts shops: what the browser reads, and the calls that change them. Only the server writes shops and parts. */
import {
  collection, deleteDoc, doc, getDocFromServer, getDocsFromServer, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, startAfter, where,
  type DocumentData, type Query as FirestoreQuery, type QueryDocumentSnapshot, type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { call, refused, watch, type Cursor, type Page } from "@/lib/electronics/client";
import { COUNTRY, chatSuffix, parseItem, parseShop, type PartsItem, type PartsShop } from "./core";
import { PAGE, questionOf, type Ask, type PartsPage } from "./search";

export const items = () => collection(db, "partsItems");
export const shops = () => collection(db, "partsStores");

/** In stock first, then newest. From the server: a part is sold and a shop is stopped while the browser keeps the old answer. */
export async function pageOfItems(q: FirestoreQuery, cursor: unknown, size = PAGE): Promise<PartsPage> {
  const s = await getDocsFromServer(query(q, orderBy("inStock", "desc"), orderBy("updatedAt", "desc"), ...(cursor ? [startAfter(cursor as QueryDocumentSnapshot)] : []), limit(size)));
  return { items: itemsOf(s.docs), read: s.docs.length, cursor: s.docs[s.docs.length - 1] ?? null, more: s.docs.length === size };
}
export const itemsOf = (docs: QueryDocumentSnapshot[]) => docs.map((d) => parseItem(d.id, d.data())).filter((i): i is PartsItem => i !== null);
export const readItems = (a: Ask, cursor: unknown) => pageOfItems(query(items(), ...questionOf(a).map(([f, op, v]) => where(f, op, v))), cursor);

/** Null when it does not exist or is hidden from this visitor: the rules refuse both. */
export async function readOne<T>(name: string, id: string, parse: (id: string, d: DocumentData) => T | null): Promise<T | null> {
  try {
    const d = await getDocFromServer(doc(db, name, id));
    return d.exists() ? parse(d.id, d.data()) : null;
  } catch (e) {
    if (refused(e)) return null;
    throw e;
  }
}
export const readItem = (id: string) => readOne("partsItems", id, parseItem);
export const readShop = (uid: string) => readOne("partsStores", uid, parseShop);
export const shopIsShown = async (uid: string) => (await readShop(uid))?.visible === true;
export const readTrial = async (uid: string) => (await readOne("partsTrial", uid, () => true)) === true;
export const watchShop = (uid: string, cb: (s: PartsShop | null) => void, onErr: () => void) => watch(doc(shops(), uid), parseShop, cb, onErr);

/** A part with its shop. The shop is asked too: after it is stopped, its parts follow a little later. `staff` see it in a hidden shop too. */
export async function openPart(id: string, staff = false): Promise<{ item: PartsItem; shop: PartsShop } | null> {
  const item = await readItem(id);
  const shop = item && (await readShop(item.ownerId));
  return item && shop && (shop.visible || staff) ? { item, shop } : null;
}

/** Shops that are shown, those with the most parts first. */
export async function fetchShops(city: string | null, cursor: Cursor): Promise<Page<PartsShop>> {
  const s = await getDocsFromServer(query(
    shops(), where("visible", "==", true), where("countryCode", "==", COUNTRY), ...(city ? [where("city", "==", city)] : []), orderBy("itemsCount", "desc"),
    ...(cursor ? [startAfter(cursor)] : []), limit(PAGE),
  ));
  const found = s.docs.map((d) => parseShop(d.id, d.data())).filter((x): x is PartsShop => x !== null);
  return { items: found, cursor: s.docs[s.docs.length - 1] ?? null, hasMore: s.docs.length === PAGE };
}

/* ------------------------------ favorites ------------------------------ */
/** Ids of parts, newest first. */
export function watchFavorites(uid: string, cb: (ids: string[]) => void, onErr: () => void): Unsubscribe {
  const q = query(collection(db, "partsFavorites"), where("uid", "==", uid), orderBy("createdAt", "desc"), limit(500));
  // Nothing saved in this browser yet is not "no favorites".
  let known = false;
  return onSnapshot(q, { includeMetadataChanges: true }, (s) => {
    known ||= !s.empty || !s.metadata.fromCache;
    if (!known) onErr();
    else cb(s.docs.map((d) => String(d.data().itemId)));
  }, onErr);
}
export function setFavorite(uid: string, itemId: string, on: boolean): Promise<void> {
  const ref = doc(db, "partsFavorites", `${uid}_${itemId}`);
  return on ? setDoc(ref, { uid, itemId, createdAt: serverTimestamp() }) : deleteDoc(ref);
}

/* ------------------------------ people ------------------------------ */
type Person = { uid: string; name: string; photo: string };
/** Written without reading first: the rules refuse reading a chat that does not exist yet. */
export async function openPartChat(me: Person, other: Person, i: PartsItem): Promise<string> {
  const pair = [me.uid, other.uid].sort();
  const suffix = chatSuffix(i.id);
  const id = `${pair[0]}_${pair[1]}_${suffix}`;
  await setDoc(doc(db, "chats", id), {
    listingId: suffix,
    listingTitle: i.name,
    listingImage: i.images[0] ?? "",
    participants: pair,
    participantsInfo: {
      [me.uid]: { name: me.name || "مستخدم", photoURL: me.photo },
      [other.uid]: { name: other.name || "محل قطع غيار", photoURL: other.photo },
    },
  }, { merge: true });
  return id;
}

/** For the figures of the shop only: nobody waits for it, and a failure changes nothing. */
export function record(event: "view" | "phone" | "whatsapp" | "chat", about: { itemId: string } | { storeId: string }): void {
  call("recordPartsEvent", { event, ...about }).catch(() => {});
}
