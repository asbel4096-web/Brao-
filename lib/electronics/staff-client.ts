/** Reads and calls of the staff pages. Everything is written by callables in functions/src/electronics. */
import {
  collection, doc, getDocFromServer, getDocsFromServer, orderBy, query, Timestamp, where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  call, fetchPage, forgetCatalog, itemOf, listings, pageOf, storeOf, stores, uploadPhoto, watch, type Cursor, type MyStore, type Page,
} from "./client";
import { results, resultOf, type Result } from "./deals-client";
import { QUOTA_DEFAULTS, VERIFICATION_STATUSES, parseBrand, parseCategory, type Brand, type Category, type Priced } from "./core";
import { parseQuery, type Item } from "./query";
import { categoryPayload, type EditCategory, type ListingDecision, type PromoKind, type StoreDecision } from "./staff";

const text = (v: unknown) => (typeof v === "string" ? v : "");
const number = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/* ------------------------------ reviews ------------------------------ */
/** Oldest first: who waited longest is served first. */
export const fetchByStatus = (status: string, cursor: Cursor): Promise<Page<Item>> =>
  pageOf(query(listings(), where("status", "==", status), orderBy("createdAt", "asc")), cursor, itemOf);
export const fetchStoresByStatus = (status: string, cursor: Cursor): Promise<Page<MyStore>> =>
  pageOf(query(stores(), where("status", "==", status), orderBy("createdAt", "asc")), cursor, (d) => storeOf(d.id, d.data()));

/** Stores that wait with a new name or pictures, or with papers for the badge. */
export async function fetchStoreRequests(of: "changes" | "badges", cursor: Cursor): Promise<Page<MyStore>> {
  const from = collection(db, of === "changes" ? "electronicsStoreChanges" : "electronicsStoreApplications");
  const page = await pageOf(query(from, where("status", "==", "pending"), orderBy("updatedAt", "asc")), cursor, (d) => d.id);
  const read = await Promise.all(page.items.map((uid) => getDocFromServer(doc(stores(), uid))));
  return { ...page, items: read.flatMap((d) => (d.exists() ? [storeOf(d.id, d.data())] : []))
    // The change of a stopped store waits until the store is back.
    .filter((s) => of !== "changes" || (s.status === "approved" && s.needsRecheck)) };
}

/** The request for the badge as a reviewer needs it. */
export interface BadgePapers { status: string; note: string; documents: number; revision: number | null }
export const watchPapers = (uid: string, cb: (b: BadgePapers | null) => void, onErr: () => void) =>
  watch(doc(db, "electronicsStoreApplications", uid), (_, d): BadgePapers => ({
    status: VERIFICATION_STATUSES.includes(d.status) ? d.status : "pending", note: text(d.note),
    documents: Array.isArray(d.documents) ? d.documents.length : 0, revision: typeof d.revision === "number" ? d.revision : null,
  }), cb, onErr);

type Why = { reasonCode?: string; note?: string; reportId?: string | null };
const why = (o: Why) => ({ reasonCode: o.reasonCode ?? "", note: o.note ?? "", ...(o.reportId ? { reportId: o.reportId } : {}) });
/** About the listing as the reviewer read it. */
export const reviewListing = (l: Item, decision: ListingDecision, o: Why & { invoiceVerified?: boolean; refund?: boolean } = {}) =>
  call("reviewElectronicsListing", {
    listingId: l.id, revision: l.revision, decision, ...why(o),
    ...(o.invoiceVerified === undefined ? {} : { invoiceVerified: o.invoiceVerified }), ...(o.refund === undefined ? {} : { refund: o.refund }),
  });
export const reviewStore = (s: MyStore, decision: StoreDecision, requestRevision: number | null, o: Why = {}) =>
  call("reviewElectronicsStore", { storeId: s.uid, revision: s.revision, requestRevision, decision, ...why(o) });
export const retireSlug = (storeId: string, slug: string, reasonCode: string, note: string) => call("retireElectronicsStoreSlug", { storeId, slug, reasonCode, note });

/** A private paper as a picture for this page only. The server records who opened it. */
export async function openPaper(about: { listingId: string } | { storeId: string }, index: number): Promise<string> {
  const r = await call("electronicsStaffFile", { ...about, index });
  const type = /^image\/(jpeg|png|webp)$/.test(text(r.type)) ? r.type : "image/jpeg";
  return `data:${type};base64,${text(r.data)}`;
}

/* ------------------------------ free places ------------------------------ */
export const grantPromo = (listingId: string, kind: PromoKind, days: number, reason = "") => call("grantElectronicsPromo", { listingId, kind, days, reason });
/** Those that end first come first. */
export const fetchPromoted = (kind: PromoKind, cursor: Cursor): Promise<Page<Item>> =>
  pageOf(query(listings(), where(kind, ">", Timestamp.now()), orderBy(kind)), cursor, itemOf);

/* ------------------------------ categories and brands ------------------------------ */
export type EditBrand = Brand & { version: number };
/** From the server: the version opened here is the one the server compares with. */
export async function readCatalogNow(): Promise<{ categories: Category[]; brands: EditBrand[] }> {
  const [c, b] = await Promise.all([getDocsFromServer(collection(db, "electronicsCategories")), getDocsFromServer(collection(db, "electronicsBrands"))]);
  const inOrder = <T extends { order: number; id: string }>(all: T[]) => all.sort((x, y) => x.order - y.order || (x.id < y.id ? -1 : 1));
  return {
    categories: inOrder(c.docs.map((d) => parseCategory(d.id, d.data()))),
    brands: inOrder(b.docs.map((d) => ({ ...parseBrand(d.id, d.data()), version: number(d.data().version) || 1 }))),
  };
}
/** `version` 0 is a new one. */
export async function saveCategory(c: EditCategory, version: number): Promise<void> {
  await call("saveElectronicsCategory", { categoryId: c.id, category: categoryPayload(c), version });
  forgetCatalog();
}
/** `file`: a new logo. */
export async function saveBrand(uid: string, { id, version, ...brand }: EditBrand, file: File | null): Promise<void> {
  const logo = file ? await uploadPhoto(uid, file) : brand.logo;
  await call("saveElectronicsBrand", { brandId: id, brand: { ...brand, logo }, version });
  forgetCatalog();
}
export async function seedCatalog(): Promise<number> {
  const r = await call("seedElectronicsCatalog", {});
  forgetCatalog();
  return number(r.created);
}
/** Names sellers typed for brands we do not have, in the newest public listings: the most used first. */
export async function readOtherBrands(): Promise<{ name: string; count: number }[]> {
  const q = parseQuery({ brand: "other", sort: "newest" });
  const seen = new Map<string, { name: string; count: number }>();
  let cursor: Cursor = null;
  for (let pages = 0; pages < 5; pages++) {
    const page: Page<Item> = await fetchPage(q, cursor);
    for (const l of page.items) {
      const name = l.brandText?.trim();
      if (!name) continue;
      const key = name.toLowerCase(), had = seen.get(key);
      seen.set(key, { name: had?.name ?? name, count: (had?.count ?? 0) + 1 });
    }
    cursor = page.cursor;
    if (!page.hasMore) break;
  }
  return [...seen.values()].sort((a, b) => b.count - a.count);
}

/* ------------------------------ quotas ------------------------------ */
export interface AccountQuota { uid: string; name: string; isStore: boolean; used: number; own: number | null; limit: number; plan: string; planUntil: number | null; bidBanned: boolean }
/** Without `quota` it only reads; null goes back to the general number. */
export async function accountQuota(uid: string, quota?: number | null): Promise<AccountQuota> {
  const r = await call("electronicsAccountQuota", { uid, ...(quota === undefined ? {} : { quota }) });
  return {
    uid, name: text(r.name), isStore: r.isStore === true, used: number(r.used), own: typeof r.own === "number" ? r.own : null, limit: number(r.limit),
    plan: text(r.plan), planUntil: number(r.planUntil) || null, bidBanned: r.bidBanned === true,
  };
}
export const liftBidBan = (uid: string, note: string) => call("liftElectronicsBidBan", { uid, note });
export type Quotas = { individual: number; store: number };
export async function readQuotas(): Promise<Quotas> {
  const q = (await getDocFromServer(doc(db, "config", "electronics"))).data()?.quota ?? {};
  const of = (k: keyof Quotas) => (Number.isInteger(q[k]) && q[k] >= 0 ? q[k] : QUOTA_DEFAULTS[k]);
  return { individual: of("individual"), store: of("store") };
}
export const saveQuotas = (q: Quotas) => call("setElectronicsQuota", { ...q });

/* ------------------------------ prices and auctions ------------------------------ */
export const savePrices = (prices: Record<Priced, number>, auctions: boolean) => call("setElectronicsPrices", { prices, auctions });
/** Reports of sellers whose winner did not buy: the oldest first. */
export async function readWinnerReports(): Promise<Result[]> {
  const s = await getDocsFromServer(query(results(), where("report.status", "==", "pending")));
  return s.docs.map((d) => resultOf(d.id, d.data())).sort((a, b) => (a.report?.at ?? 0) - (b.report?.at ?? 0));
}
export const reviewWinner = (auctionId: string, decision: "confirm" | "dismiss", note: string) => call("reviewElectronicsWinner", { auctionId, decision, note });

/* ------------------------------ figures and record ------------------------------ */
type Counts = Record<string, number>;
export interface Figures {
  statuses: Counts; stores: Counts; promos: Counts; plans: Counts; auctions: number; winners: number; reports: number; at: number;
  categories: Record<string, { live: number; sold: number }>;
  sold: Record<"all" | "days30", { count: number; value: number }>;
  added: Record<"days7" | "days30", number>;
}
export const readFigures = async () => (await call("electronicsFigures", {})) as unknown as Figures;

export interface LogEntry { id: string; action: string; by: string; targetType: string; targetId: string; reason: string; at: number | null }
export const fetchLog = (cursor: Cursor): Promise<Page<LogEntry>> =>
  pageOf(query(collection(db, "adminLogs"), where("source", "==", "electronics"), orderBy("createdAt", "desc")), cursor, (s) => {
    const d = s.data();
    return {
      id: s.id, action: text(d.action), by: text(d.adminName) || text(d.adminUid), targetType: text(d.targetType), targetId: text(d.targetId),
      reason: text(d.reason), at: d.createdAt?.toMillis?.() ?? null,
    };
  });
