/**
 * Electronics: reads (Firestore) and writes (callables in functions/src/electronics). Listings and stores are
 * written only by the server; the browser writes favorites, reports and its own uploads.
 */
import { getFunctions, httpsCallable } from "firebase/functions";
import {
  addDoc, collection, deleteDoc, doc, documentId, getDoc, getDocFromServer, getDocs, getDocsFromServer, limit, onSnapshot, orderBy, query,
  serverTimestamp, setDoc, startAfter, Timestamp, where, type DocumentData, type DocumentReference, type Query as FirestoreQuery,
  type QueryDocumentSnapshot, type Unsubscribe,
} from "firebase/firestore";
import { getDownloadURL, ref as storageRef, uploadBytes } from "firebase/storage";
import { auth, db, storage } from "@/lib/firebase";
import { NO_EDIT } from "@/lib/listing-image/core";
import { renderPhoto } from "@/lib/listing-image/process";
import { reportMedia, tracked } from "@/lib/media/report";
import {
  REPORT_TARGETS, VERIFICATION_STATUSES, chatSuffix, isFlash, isGoldStore, isListingVisible, parseBrand, parseCategory, parseStore, queryToken, searchTokens,
  type Brand, type Category, type Doc, type Errors, type Store,
} from "./core";
import { formPayload, isLocalFile, type Form, type Private } from "./form";
import { ROW, rotationStart } from "./deals";
import { SORTS, equalsOf, parseItem, rangeOf, tokenOf, type Item, type Query } from "./query";
import { countersOf, statsDays, statsOf, type Counters, type Stats } from "./stats";

/** The country listings are shown in and added to. */
export const COUNTRY = "LY";
export const PAGE_SIZE = 20;
/** Paid places and kept lists are read again after this. */
export const FRESH_FOR = 5 * 60_000;

export const listings = () => collection(db, "electronics");
export const stores = () => collection(db, "electronicsStores");
export const itemOf = (d: { id: string; data(): unknown }) => parseItem(d.id, d.data());
const text = (v: unknown) => (typeof v === "string" ? v : "");
/** The rules refuse what is hidden or does not exist; to the reader both mean "not there". */
export const refused = (e: unknown) => (e as { code?: string })?.code === "permission-denied";

/** Offline, Firestore answers with what this browser has. Nothing is a failed read, not an empty section. */
export async function docsOf(q: FirestoreQuery): Promise<QueryDocumentSnapshot[]> {
  const s = await getDocs(q);
  if (s.empty && s.metadata.fromCache) throw new Error("offline");
  return s.docs;
}

/* ------------------------------ categories and brands ------------------------------ */
/** Read once per visit. Only a good answer is kept: after a failed read the next page asks again. */
function once<T>(read: () => Promise<T>): (() => Promise<T>) & { forget: () => void } {
  let kept: Promise<T> | null = null;
  const get = () => (kept ??= read().catch((e) => {
    kept = null;
    throw e;
  }));
  return Object.assign(get, { forget: () => void (kept = null) });
}
const inOrder = <T extends { order: number; id: string }>(all: T[]) => all.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
/** Turned-off ones stay: older listings still need their names. */
export const readCategories = once<Category[]>(async () =>
  inOrder((await docsOf(collection(db, "electronicsCategories"))).map((d) => parseCategory(d.id, d.data()))));
export const readBrands = once<Brand[]>(async () =>
  inOrder((await docsOf(collection(db, "electronicsBrands"))).map((d) => parseBrand(d.id, d.data()))));

/** After staff changed one of them. */
export const forgetCatalog = () => (readCategories.forget(), readBrands.forget());

/* ------------------------------ lists ------------------------------ */
export type Cursor = QueryDocumentSnapshot | null;
export interface Page<T> { items: T[]; cursor: Cursor; hasMore: boolean }

export async function pageOf<T>(q: FirestoreQuery, cursor: Cursor, parse: (d: QueryDocumentSnapshot) => T, size = PAGE_SIZE): Promise<Page<T>> {
  const docs = await docsOf(query(q, ...(cursor ? [startAfter(cursor)] : []), limit(size)));
  return { items: docs.map(parse), cursor: docs[docs.length - 1] ?? null, hasMore: docs.length === size };
}

export async function fetchPage(q: Query, cursor: Cursor, size = PAGE_SIZE): Promise<Page<Item>> {
  const { field, descending } = SORTS[q.sort];
  const { min, max } = rangeOf(q, Date.now());
  const value = (n: number) => (field === "publishedAt" ? Timestamp.fromMillis(n) : n);
  const token = tokenOf(q);
  const rest = pageOf(query(
    listings(),
    ...Object.entries(equalsOf(q, COUNTRY)).map(([k, v]) => where(k, "==", v)),
    ...(token ? [where("searchTokens", "array-contains", token)] : []),
    ...(min !== null ? [where(field, ">=", value(min))] : []),
    ...(max !== null ? [where(field, "<=", value(max))] : []),
    orderBy(field, descending ? "desc" : "asc"),
  ), cursor, itemOf, size);
  if (cursor || q.sort !== "featured") return rest;
  // The caller leaves out what does not fit and what comes twice.
  const [paid, first] = await Promise.all([fetchPlace({ main: "featured" }), rest]);
  return { ...first, items: [...paid, ...first.items] };
}

/** The first `size` of a list for the home page, kept for a while so that coming back to it reads nothing. */
const latest = new Map<string, { at: number; page: Promise<Page<Item>> }>();
export function fetchLatest(q: Query, size: number, fresh = false): Promise<Page<Item>> {
  const key = JSON.stringify([q, size]);
  const kept = latest.get(key);
  if (kept && !fresh && Date.now() - kept.at < FRESH_FOR) return kept.page;
  const page = fetchPage(q, null, size);
  latest.set(key, { at: Date.now(), page });
  page.catch(() => latest.delete(key));
  return page;
}

export const fetchMine = (uid: string, cursor: Cursor) =>
  pageOf(query(listings(), where("ownerId", "==", uid), orderBy("createdAt", "desc")), cursor, itemOf);

/** Paid places. Each is its own query, so it never changes the order of the lists. */
const PROMOS = { featured: "featuredUntil", urgent: "urgentUntil", vip: "vipUntil", pinned: "pinnedUntil" } as const;
type Promo = keyof typeof PROMOS;
/** A row of paid places; `pinned` is of one category. VIP has what featured and pinned have. */
export type Place = { main: "featured" | "urgent" | "flash" | "auction" } | { main: "pinned"; category: string };
/** Those that end first come first. */
const ENDING = { flash: "flashUntil", auction: "auctionEndsAt" } as const;
const promoCache = new Map<string, { at: number; items: Item[] }>();

async function readPromo(promo: Promo, category?: string): Promise<Item[]> {
  const key = `${promo} ${category ?? ""}`;
  const kept = promoCache.get(key);
  if (kept && Date.now() - kept.at < FRESH_FOR) return kept.items;
  const from = async (ms: number) => (await docsOf(query(
    listings(), where("countryCode", "==", COUNTRY), where("status", "==", "approved"),
    ...(category ? [where("categoryId", "==", category)] : []),
    where(PROMOS[promo], ">", Timestamp.fromMillis(ms)), orderBy(PROMOS[promo]), limit(ROW),
  ))).map(itemOf);
  const items = await from(Date.now());
  // The caller leaves out what comes twice. Without the second read there is still a row.
  if (items.length === ROW) items.push(...await from(rotationStart(items[ROW - 1][PROMOS[promo]] ?? 0)).catch(() => []));
  promoCache.set(key, { at: Date.now(), items });
  return items;
}

/** Listings with a flash price, or with an auction, that end soon. */
async function fetchEnding(kind: keyof typeof ENDING): Promise<Item[]> {
  const items = (await docsOf(query(
    listings(), where("countryCode", "==", COUNTRY), where("status", "==", "approved"), where(ENDING[kind], ">", Timestamp.now()), orderBy(ENDING[kind]), limit(ROW),
  ))).map(itemOf);
  const now = Date.now();
  return items.filter((l) => isListingVisible(l.status, l.expiresAt, now) && (kind === "flash" ? isFlash(l, now) : l.auctionId !== null));
}

/** In a new order each time they are read, so no seller is always first. One that fails does not take the other away. */
export async function fetchPlace(place: Place): Promise<Item[]> {
  if (place.main === "flash" || place.main === "auction") return fetchEnding(place.main);
  const promos: Promo[] = place.main === "urgent" ? ["urgent"] : [place.main, "vip"];
  const read = await Promise.allSettled(promos.map((p) => readPromo(p, place.main === "pinned" ? place.category : undefined)));
  const now = Date.now();
  const found = new Map<string, Item>();
  for (const r of read) if (r.status === "fulfilled") for (const l of r.value) found.set(l.id, l);
  const items = [...found.values()].filter((l) =>
    isListingVisible(l.status, l.expiresAt, now) && promos.some((p) => (l[PROMOS[p]] ?? 0) > now));
  const failed = read.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (!items.length && failed) throw failed.reason;
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/* ------------------------------ one document ------------------------------ */
/** Null when it is hidden from this visitor or does not exist. Offline, "not in this browser" is not "does not exist". */
export function watch<T>(ref: DocumentReference, parse: (id: string, d: DocumentData) => T | null, cb: (v: T | null) => void, onErr: () => void): Unsubscribe {
  return onSnapshot(ref, { includeMetadataChanges: true },
    (d) => (d.exists() ? cb(parse(d.id, d.data())) : d.metadata.fromCache ? onErr() : cb(null)),
    (e) => (refused(e) ? cb(null) : onErr()));
}
export const watchListing = (id: string, cb: (l: Item | null) => void, onErr: () => void) => watch(doc(listings(), id), parseItem, cb, onErr);

export async function readListing(id: string, fresh = false): Promise<Item | null> {
  try {
    const d = await (fresh ? getDocFromServer : getDoc)(doc(listings(), id));
    return d.exists() ? itemOf(d) : null;
  } catch (e) {
    if (refused(e)) return null;
    throw e;
  }
}
/** The private part of an own listing. Fails when it is missing: an edit without it would wipe it. */
export async function readPrivate(id: string): Promise<Private> {
  const d = (await getDocFromServer(doc(db, "electronicsPrivate", id))).data();
  if (!d) throw new Error("no private part");
  return {
    contactPhone: text(d.contactPhone) || null, imei: text(d.imei) || null, serial: text(d.serial) || null,
    invoicePaths: Array.isArray(d.invoicePaths) ? d.invoicePaths.filter((p) => typeof p === "string") : [],
  };
}

/* ------------------------------ favorites ------------------------------ */
export function watchFavorites(uid: string, cb: (ids: string[]) => void, onErr: () => void): Unsubscribe {
  const q = query(collection(db, "electronicsFavorites"), where("uid", "==", uid), orderBy("createdAt", "desc"), limit(500));
  // Nothing saved in this browser yet is not "no favorites".
  let known = false;
  return onSnapshot(q, { includeMetadataChanges: true }, (s) => {
    known ||= !s.empty || !s.metadata.fromCache;
    if (!known) onErr();
    else cb(s.docs.map((d) => String(d.data().listingId)));
  }, onErr);
}
export function setFavorite(uid: string, listingId: string, on: boolean): Promise<void> {
  const ref = doc(db, "electronicsFavorites", `${uid}_${listingId}`);
  return on ? setDoc(ref, { uid, listingId, createdAt: serverTimestamp() }) : deleteDoc(ref);
}

/* ------------------------------ stores ------------------------------ */
export type MyStore = Store & { revision: number | null };
export const storeOf = (uid: string, d: DocumentData): MyStore => ({ ...parseStore(uid, d), revision: typeof d.revision === "number" ? d.revision : null });
export const watchStore = (uid: string, cb: (s: MyStore | null) => void, onErr: () => void) => watch(doc(stores(), uid), storeOf, cb, onErr);

const reasonOf = (d: DocumentData) => [text(d.review?.reason), text(d.review?.note)].filter(Boolean).join("\n") || null;
export interface BadgeRequest { status: string; reviewReason: string | null }
export const watchBadge = (uid: string, cb: (b: BadgeRequest | null) => void, onErr: () => void) =>
  watch(doc(db, "electronicsStoreApplications", uid), (_, d): BadgeRequest =>
    ({ status: VERIFICATION_STATUSES.includes(d.status) ? d.status : "pending", reviewReason: reasonOf(d) }), cb, onErr);

/** The new name and pictures of a shown store. Everyone sees the old ones until a reviewer accepts these. */
export interface StoreChange { rejected: boolean; name: string; logo: string | null; cover: string | null; revision: number | null; reviewReason: string | null }
export const watchStoreChange = (uid: string, cb: (c: StoreChange | null) => void, onErr: () => void) =>
  watch(doc(db, "electronicsStoreChanges", uid), (_, d): StoreChange => ({
    rejected: d.status === "rejected", name: text(d.name), logo: text(d.logo) || null, cover: text(d.cover) || null,
    revision: typeof d.revision === "number" ? d.revision : null, reviewReason: reasonOf(d),
  }), cb, onErr);

/** The account whose store the readable link leads to. */
export const readSlug = async (slug: string): Promise<string | null> =>
  text((await getDoc(doc(db, "electronicsStoreSlugs", slug))).data()?.uid) || null;

export interface StoreFilter { text: string; city: string | null; verified: boolean }
export const storeFits = (f: StoreFilter, s: Store) => {
  const words = searchTokens([s.name]);
  return s.visible && (!f.city || s.city === f.city) && (!f.verified || s.verified) && searchTokens([f.text]).every((w) => words.includes(w));
};
/** Stores of the golden plan, in a new order each time. Without them the list is still the list. */
async function readGold(): Promise<Store[]> {
  const now = Date.now();
  const all = (await docsOf(query(
    stores(), where("status", "==", "approved"), where("visible", "==", true), where("plan", "==", "gold"), where("planUntil", ">", Timestamp.fromMillis(now)),
    orderBy("planUntil"), limit(ROW),
  )).catch(() => [])).map((d) => parseStore(d.id, d.data())).filter((s) => isGoldStore(s, now));
  return all.map((s) => ({ s, at: Math.random() })).sort((a, b) => a.at - b.at).map((x) => x.s);
}
/** Golden ones, then those with the most products. The caller leaves out what does not fit and what comes twice. */
export async function fetchStores(f: StoreFilter, cursor: Cursor): Promise<Page<Store>> {
  const token = queryToken(f.text);
  const rest = pageOf(query(
    stores(), where("status", "==", "approved"), where("visible", "==", true),
    ...(f.city ? [where("city", "==", f.city)] : []),
    ...(f.verified ? [where("verified", "==", true)] : []),
    ...(token ? [where("searchTokens", "array-contains", token)] : []),
    orderBy("productsCount", "desc"),
  ), cursor, (d) => parseStore(d.id, d.data()));
  if (cursor) return rest;
  const [gold, first] = await Promise.all([readGold(), rest]);
  return { ...first, items: [...gold, ...first.items] };
}

/* ------------------------------ figures ------------------------------ */
/** Shown to its owner among their listings: what they deleted is gone, what staff removed stays with the reason. */
export const isListedForOwner = (l: Item) => l.status !== "removed" || l.removedBy === "staff";

export interface MyStats extends Stats { top: { listing: Item; counters: Counters }[] }
/** From the server: figures of last week must not look like those of today. */
export async function readStats(uid: string): Promise<MyStats> {
  const all = collection(db, "electronicsStats");
  const now = Date.now();
  const [total, days, most] = await Promise.all([
    getDocFromServer(doc(all, uid)),
    getDocsFromServer(query(collection(all, uid, "days"), where(documentId(), ">=", statsDays(now)[0]))),
    getDocsFromServer(query(all, where("ownerId", "==", uid), orderBy("views", "desc"), limit(20))),
  ]);
  const read = await Promise.all(most.docs.map(async (d) => ({ listing: await readListing(d.id), counters: countersOf(d.data()) })));
  return {
    ...statsOf(total.data(), Object.fromEntries(days.docs.map((d) => [d.id, d.data()])), now),
    top: read.filter((r): r is MyStats["top"][number] => r.listing !== null && isListedForOwner(r.listing)).slice(0, 5),
  };
}

/* ------------------------------ people ------------------------------ */
export interface PublicAccount { name: string; photo: string; allowMessages: boolean; followers: number; rating: number | null; reviews: number }
export async function readAccount(uid: string): Promise<PublicAccount> {
  const d = (await getDoc(doc(db, "publicProfiles", uid))).data() ?? {};
  const first = (...keys: string[]) => keys.map((k) => text(d[k]).trim()).find(Boolean) ?? "";
  const number = (k: string) => (typeof d[k] === "number" && Number.isFinite(d[k]) ? Math.max(0, d[k]) : 0);
  return {
    name: first("dealerName", "businessName", "displayName", "name"), photo: first("photoURL"), allowMessages: d.allowMessages !== false,
    followers: number("followersCount"), reviews: number("reviewsCount"), rating: number("averageRating") || null,
  };
}

type Person = { uid: string; name: string; photo: string };
/** Written without reading first: the rules refuse reading a chat that does not exist yet. */
export async function openListingChat(me: Person, other: Person, l: Item): Promise<string> {
  const pair = [me.uid, other.uid].sort();
  const suffix = chatSuffix(l.id);
  const id = `${pair[0]}_${pair[1]}_${suffix}`;
  await setDoc(doc(db, "chats", id), {
    listingId: suffix,
    listingTitle: l.title,
    listingImage: l.images[0] ?? "",
    participants: pair,
    participantsInfo: {
      [me.uid]: { name: me.name || "مستخدم", photoURL: me.photo },
      [other.uid]: { name: other.name || "بائع", photoURL: other.photo },
    },
  }, { merge: true });
  return id;
}

/** About a listing, or without one about the store. `about`: what another section reports instead. */
export function sendReport(uid: string, r: { targetUserId: string; listingId?: string; about?: { targetType: string } & Record<string, string>; reason: string; description: string }) {
  return addDoc(collection(db, "reports"), {
    targetType: r.listingId ? REPORT_TARGETS.listing : REPORT_TARGETS.store,
    listingId: "",
    targetUserId: r.targetUserId,
    ...(r.listingId ? { electronicsId: r.listingId } : {}),
    ...r.about,
    reason: r.reason,
    description: r.description.trim().slice(0, 2000),
    reporterId: uid,
    status: "pending",
    createdAt: serverTimestamp(),
  });
}

/* ------------------------------ server calls ------------------------------ */
/** Why the server did not do it. `fields` when it refused some of them, `reason` when the page can offer a way on. */
export class CallError extends Error {
  constructor(message: string, readonly fields: Errors = {}, readonly reason = "") {
    super(message);
  }
}
const FAILED = "تعذّر تنفيذ الإجراء. تحقّق من اتصالك ثم حاول مجدداً.";
/** The server answered no: the same request gets the same answer. Anything else may work again. */
export const isFinal = (e: unknown) => e instanceof CallError && e.message !== FAILED;
export const errorMessage = (e: unknown) => (e instanceof CallError ? e.message : FAILED);

/** The server writes its own Arabic text for these codes; the others carry technical text. */
const OWN_TEXT = [
  "invalid-argument", "not-found", "permission-denied", "failed-precondition", "resource-exhausted", "already-exists", "aborted", "unauthenticated",
];
export async function call(name: string, data: Doc): Promise<Doc> {
  try {
    return (await httpsCallable<unknown, Doc>(getFunctions(auth.app, "us-central1"), name)(data)).data;
  } catch (e) {
    const err = e as { code?: string; message?: string; details?: { fields?: Errors; code?: string } };
    if (OWN_TEXT.includes(text(err.code).replace(/^functions\//, "")) && /[\u0621-\u064A]/.test(err.message ?? "")) {
      throw new CallError(err.message as string, err.details?.fields ?? {}, text(err.details?.code));
    }
    throw new CallError(FAILED);
  }
}

/** pause, resume, renew, sold or delete. */
export const ownerAction = (listingId: string, action: string) => call("electronicsOwnerAction", { listingId, action });

/** A seller's number, and what they allow it for. */
export interface SellerPhone { number: string; call: boolean; whatsapp: boolean }
export async function revealPhone(listingId: string): Promise<SellerPhone> {
  const r = await call("revealElectronicsPhone", { listingId });
  return { number: text(r.phone), call: r.call === true, whatsapp: r.whatsapp === true };
}

/** For the seller's figures only: nobody waits for it, and a failure changes nothing. */
export function record(event: string, about: { listingId: string } | { storeId: string }): void {
  call("recordElectronicsEvent", { event, ...about }).catch(() => {});
}

/* ------------------------------ uploads ------------------------------ */
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
/** Returns the place in Storage. The name is public, so it says nothing; Storage takes a name once. */
export async function upload(folder: string, file: File): Promise<string> {
  let ready = file;
  let ext = "jpg";
  const isPrivate = folder.startsWith("private-docs/");
  const kind = isPrivate ? undefined : folder.startsWith("parts-images/") ? "parts" : "electronics";
  try {
    ready = await renderPhoto(file, "photo", NO_EDIT, { stamp: false, kind });
  } catch {
    reportMedia(kind ?? "other", "image", "process", "compress", file);
    // The browser could not redraw it: send the original if the rules accept it.
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new CallError("تعذّر قراءة إحدى الصور. اختر صورة أخرى.");
    ext = file.type.split("/")[1].replace("jpeg", "jpg");
  }
  if (ready.size >= MAX_IMAGE_BYTES) throw new CallError("إحدى الصور أكبر من 15 ميغابايت.");
  const path = `${folder}/${crypto.randomUUID().replace(/-/g, "")}.${ext}`;
  await tracked(kind ?? "other", "image", ready, () => uploadBytes(storageRef(storage, path), ready, {
    contentType: ready.type, cacheControl: isPrivate ? "private, max-age=0, no-store" : "public, max-age=31536000, immutable",
  }));
  return path;
}
export const uploadPhoto = async (uid: string, file: File, folder = "electronics-images") => getDownloadURL(storageRef(storage, await upload(`${folder}/${uid}`, file)));

export type Files = Record<string, File>;
/** Local key → link or place of a file already online, so a retry sends only what is missing. */
export type Uploaded = Record<string, string>;
export interface Progress { label: string; fraction: number }

/** Refused files must not be sent again with the same links. */
export function forgetRefused(e: unknown, uploaded: Uploaded, fields: string[]): never {
  if (!(e instanceof CallError)) throw new CallError("تعذّر رفع الملفات. تحقّق من اتصالك ثم حاول مجدداً.");
  if (fields.some((f) => e.fields[f])) for (const k of Object.keys(uploaded)) delete uploaded[k];
  throw e;
}

/** Uploads the files of a form, then hands it to the server. Returns the status the listing has now. */
export async function submitListing(
  uid: string, form: Form, category: Category | null, files: Files, uploaded: Uploaded, onProgress: (p: Progress) => void,
): Promise<string> {
  const invoices = form.fields.hasInvoice === true ? form.invoices : [];
  const parts = form.photos.length + invoices.length + 1;
  let done = 0;
  const report = (label: string) => onProgress({ label, fraction: done++ / parts });
  try {
    for (const [i, key] of form.photos.entries()) {
      report(`رفع الصورة ${i + 1} من ${form.photos.length}`);
      if (isLocalFile(key)) uploaded[key] ??= await uploadPhoto(uid, files[key]);
    }
    for (const key of invoices) {
      report("رفع الفاتورة");
      if (isLocalFile(key)) uploaded[key] ??= await upload(`private-docs/${uid}/electronics/${form.listingId}`, files[key]);
    }
    report("إرسال الإعلان");
    return String((await call("saveElectronicsListing", { listingId: form.listingId, listing: formPayload(form, category, uploaded) })).status);
  } catch (e) {
    forgetRefused(e, uploaded, ["images", "invoicePaths"]);
  }
}

/** `waiting`: the new name or pictures are shown once a reviewer accepted them. */
export async function saveStore(uid: string, store: Doc, revision: number | null, files: Files, uploaded: Uploaded): Promise<{ status: string; waiting: boolean }> {
  try {
    const data = { ...store };
    for (const f of ["logo", "cover"]) {
      const key = text(data[f]);
      if (isLocalFile(key)) data[f] = uploaded[key] ??= await uploadPhoto(uid, files[key]);
    }
    const r = await call("saveElectronicsStore", { store: data, revision });
    return { status: text(r.status), waiting: r.waiting === true };
  } catch (e) {
    forgetRefused(e, uploaded, ["logo", "cover"]);
  }
}
export const deleteStore = () => call("deleteElectronicsStore", {});
export const claimSlug = (slug: string) => call("claimElectronicsStoreSlug", { slug });

/** Uploads the papers and asks for the verified badge. */
export async function requestBadge(uid: string, keys: string[], note: string, files: Files, uploaded: Uploaded): Promise<void> {
  try {
    for (const k of keys) uploaded[k] ??= await upload(`private-docs/${uid}/electronics-store`, files[k]);
    await call("requestElectronicsStoreBadge", { documents: keys.map((k) => uploaded[k]), note: note.trim() });
  } catch (e) {
    forgetRefused(e, uploaded, ["documents"]);
  }
}
