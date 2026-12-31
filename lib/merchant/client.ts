/** Merchants: reads (Firestore) and writes (callables in functions/src/merchants of the app repository). */
import { collection, doc, getCountFromServer, getDoc, getDocFromServer, getDocsFromServer, limit, orderBy, query, startAfter, getDocs, where, type Unsubscribe } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  call, fetchPage, forgetRefused, pageOf, uploadPhoto, watch, type Cursor, type Files, type Page, type Uploaded,
} from "@/lib/electronics/client";
import { isListingVisible, parseStore } from "@/lib/electronics/core";
import { isLocalFile } from "@/lib/electronics/form";
import { parseQuery, type Item } from "@/lib/electronics/query";
import { toMs } from "@/lib/public-listing";
import { isPropertyVisible, parseProperty, type Property } from "@/lib/real-estate/core";
import type { StoreSort } from "@/lib/storefront/core";
import { parseMerchant, reviewReasonOf, type DepartmentFacts, type Doc, type Merchant } from "./core";
import { payloadOf, type Decision, type Draft, type Identity } from "./form";

/** Null: hidden from this visitor, or none. */
export const watchMerchant = (uid: string, cb: (m: Merchant | null) => void, onErr: () => void): Unsubscribe =>
  watch(doc(db, "merchants", uid), parseMerchant, cb, onErr);

/** What an owner asked to change in a shown merchant. Everyone sees the old ones until a reviewer accepts these. */
export interface Change extends Identity { rejected: boolean; revision: number | null; reviewReason: string | null; updatedAt: number }
function changeOf(d: Doc): Change {
  // The same reading of names and links as the merchant itself.
  const { name, type, logo, cover } = parseMerchant("", d);
  return {
    name, type, logo, cover, rejected: d.status === "rejected", revision: typeof d.revision === "number" ? d.revision : null,
    reviewReason: reviewReasonOf(d.review), updatedAt: toMs(d.updatedAt) ?? Infinity,
  };
}
export const watchChange = (uid: string, cb: (c: Change | null) => void, onErr: () => void): Unsubscribe =>
  watch(doc(db, "merchantChanges", uid), (_, d) => changeOf(d), cb, onErr);

/* ------------------------------ the owner ------------------------------ */
/** What the first form is filled from. One that cannot be read is only not filled in. */
export async function readSources(uid: string): Promise<{ agent?: Doc; electronics?: Doc }> {
  const [agent, electronics] = await Promise.all(["real_estate_agents", "electronicsStores"].map((c) => readOrNull(c, uid).catch(() => null)));
  return { agent: agent ?? undefined, electronics: electronics ?? undefined };
}
/** `waiting`: the new name, type or pictures are shown once a reviewer accepted them. */
export async function saveMerchant(uid: string, d: Draft, revision: number | null, files: Files, uploaded: Uploaded): Promise<{ status: string; waiting: boolean }> {
  try {
    for (const key of [d.logo, d.cover]) if (key && isLocalFile(key)) uploaded[key] ??= await uploadPhoto(uid, files[key], "merchant-images");
    const r = await call("saveMerchant", { merchant: payloadOf(d, uploaded), revision });
    return { status: String(r.status), waiting: r.waiting === true };
  } catch (e) {
    forgetRefused(e, uploaded, ["logo", "cover"]);
  }
}
export const deleteMerchant = () => call("deleteMerchant", {});

/* ------------------------------ reviewers ------------------------------ */
export interface Review { merchant: Merchant; change: Change | null }
const readReview = async (uid: string): Promise<Review | null> => {
  const [m, c] = await Promise.all(["merchants", "merchantChanges"].map((name) => getDocFromServer(doc(db, name, uid))));
  const raw = m.data();
  return raw ? { merchant: parseMerchant(uid, raw), change: c.exists() ? changeOf(c.data()) : null } : null;
};
const WAITING_MAX = 200;
/** Oldest first. «changes»: shown merchants that wait with a new name, type or picture; sorted here, so they need no index. */
export async function fetchReviews(list: string, cursor: Cursor): Promise<Page<Review>> {
  if (list !== "changes") {
    const page = await pageOf(query(collection(db, "merchants"), where("status", "==", list), orderBy("createdAt", "asc")), cursor, (d) => parseMerchant(d.id, d.data()));
    return { ...page, items: page.items.map((merchant) => ({ merchant, change: null })) };
  }
  const s = await getDocsFromServer(query(collection(db, "merchantChanges"), where("status", "==", "pending"), limit(WAITING_MAX)));
  const ids = s.docs.sort((a, b) => changeOf(a.data()).updatedAt - changeOf(b.data()).updatedAt).map((d) => d.id);
  const items = (await Promise.all(ids.map(readReview))).filter((r): r is Review => r !== null);
  // The change of a stopped merchant waits until it is back.
  return { items: items.filter((r) => r.merchant.status === "approved" && r.merchant.needsRecheck), cursor: null, hasMore: false };
}
export const findReview = async (uid: string): Promise<Review | null> => (/^[A-Za-z0-9_-]{1,128}$/.test(uid) ? readReview(uid) : null);
/** About the merchant as the reviewer read it. */
export const reviewMerchant = (m: Merchant, decision: Decision, why: { reasonCode: string; note: string } = { reasonCode: "", note: "" }) =>
  call("reviewMerchant", { merchantId: m.uid, revision: m.revision, decision, ...why });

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
