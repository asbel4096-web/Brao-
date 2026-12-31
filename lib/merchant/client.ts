/** Merchants: reads (Firestore) and writes (callables in functions/src/merchants of the app repository). */
import { getFunctions, httpsCallable } from "firebase/functions";
import { collection, doc, getCountFromServer, getDoc, limit, orderBy, query, startAfter, getDocs, where, type Unsubscribe } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { fetchPage, watch, type Cursor, type Page } from "@/lib/electronics/client";
import { isListingVisible, parseStore } from "@/lib/electronics/core";
import { parseQuery, type Item } from "@/lib/electronics/query";
import { isPropertyVisible, parseProperty, type Property } from "@/lib/real-estate/core";
import type { StoreSort } from "@/lib/storefront/core";
import { parseMerchant, type DepartmentFacts, type Merchant } from "./core";

/** Null: hidden from this visitor, or none. */
export const watchMerchant = (uid: string, cb: (m: Merchant | null) => void, onErr: () => void): Unsubscribe =>
  watch(doc(db, "merchants", uid), parseMerchant, cb, onErr);

export const callMerchant = async <T = { ok: true }>(name: "saveMerchant" | "deleteMerchant" | "reviewMerchant", data: object): Promise<T> =>
  (await httpsCallable<object, T>(getFunctions(auth.app, "us-central1"), name)(data)).data;

/* ------------------------------ sections ------------------------------ */
/** The rules refuse what is hidden or does not exist; to the reader both mean "not there". */
async function readOrNull(name: string, uid: string): Promise<Record<string, unknown> | null> {
  try {
    return (await getDoc(doc(db, name, uid))).data() ?? null;
  } catch (e) {
    if ((e as { code?: string })?.code === "permission-denied") return null;
    throw e;
  }
}
const approvedOf = (name: string, uid: string) => query(collection(db, name), where("ownerId", "==", uid), where("status", "==", "approved"));
const countOf = async (name: string, uid: string) => (await getCountFromServer(approvedOf(name, uid))).data().count;

export type SectionFacts = Partial<DepartmentFacts> & { storeVerified?: boolean };
/** What one section adds to DepartmentFacts, beside the listings, which come with the page. Fails when it could not be read. */
export async function sectionFacts(department: string, uid: string, signedIn: boolean): Promise<SectionFacts> {
  if (department === "electronics") {
    const raw = await readOrNull("electronicsStores", uid);
    const store = raw && parseStore(uid, raw);
    if (!store?.visible) return { electronicsStoreVisible: false };
    return { electronicsStoreVisible: true, storeVerified: store.verified, counts: { electronics: await countOf("electronics", uid) } };
  }
  if (department === "real_estate" && signedIn) {
    if ((await readOrNull("real_estate_agents", uid))?.visible !== true) return { agentVisible: false };
    return { agentVisible: true, counts: { real_estate: await countOf("real_estate_listings", uid) } };
  }
  if (department === "services") return { providerVisible: (await readOrNull("serviceProviders", uid))?.visible === true };
  return {};
}

const ORDERS = { newest: ["publishedAt", "desc"], price_asc: ["price", "asc"], price_desc: ["price", "desc"] } as const;
const PRODUCT_SORTS = { newest: "newest", price_asc: "cheapest", price_desc: "dearest" } as const;
export async function productsPage(uid: string, sort: StoreSort, cursor: Cursor, size: number): Promise<Page<Item>> {
  const page = await fetchPage({ ...parseQuery({ store: uid }), sort: PRODUCT_SORTS[sort] }, cursor, size);
  return { ...page, items: page.items.filter((l) => isListingVisible(l.status, l.expiresAt, Date.now())) };
}
export async function propertiesPage(uid: string, sort: StoreSort, cursor: Cursor, size: number): Promise<Page<Property>> {
  const [field, way] = ORDERS[sort];
  const s = await getDocs(query(approvedOf("real_estate_listings", uid), orderBy(field, way), ...(cursor ? [startAfter(cursor)] : []), limit(size)));
  // Offline, nothing is a failed read, not an empty section.
  if (s.empty && s.metadata.fromCache) throw new Error("offline");
  const items = s.docs.map((d) => parseProperty(d.id, d.data())).filter((p) => isPropertyVisible(p.status, p.expiresAt, Date.now()));
  return { items, cursor: s.docs[s.docs.length - 1] ?? null, hasMore: s.docs.length === size };
}
