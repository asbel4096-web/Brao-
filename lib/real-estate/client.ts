/**
 * Real estate: reads (Firestore) and writes (callables in functions/src/realEstate). Listings and cards are
 * written only by the server; the browser writes favorites, reports and its own uploads.
 */
import { getFunctions, httpsCallable } from "firebase/functions";
import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocFromServer, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp,
  setDoc, startAfter, Timestamp, where, type QueryConstraint, type QueryDocumentSnapshot, type Unsubscribe,
} from "firebase/firestore";
import { getDownloadURL, ref as storageRef, uploadBytes, uploadBytesResumable } from "firebase/storage";
import { auth, db, storage } from "@/lib/firebase";
import { NO_EDIT } from "@/lib/listing-image/core";
import { renderPhoto } from "@/lib/listing-image/process";
import type { Reason } from "@/lib/media-admin/errors";
import { reportMedia, tracked } from "@/lib/media/report";
import { videoLimits } from "@/lib/media/settings";
import { compressVideo, videoSize } from "@/lib/video-compress";
import {
  LIMITS, REPORT_TARGET, isFeatured, isPropertyVisible, parseAgent, parseBusiness, parseLocation, parseProperty, propertyChatId, propertyChatSuffix,
  type Property, type PropertyAgent, type PropertyBusiness, type ReviewDecision,
} from "./core";
import { formPayload, type PropertyForm } from "./form";
import { MAP_CELL_LIMIT } from "./map";
import { equalityFilters, serverPrice, type PropertyQuery } from "./query";

/** The country listings are shown in and added to. */
export const COUNTRY = "LY";
export const PAGE_SIZE = 20;

const listings = () => collection(db, "real_estate_listings");
const parse = (d: { id: string; data(): unknown }) => parseProperty(d.id, d.data() as Record<string, unknown>);
/** The rules refuse what is hidden or does not exist; to the reader both mean "not there". */
export const refused = (e: unknown) => (e as { code?: string })?.code === "permission-denied";

/* ------------------------------ lists ------------------------------ */
export type Cursor = QueryDocumentSnapshot | null;
export interface Page<T> {
  items: T[];
  cursor: Cursor;
  hasMore: boolean;
}
export type PropertyPage = Page<Property>;
type Read<T> = (d: { id: string; data(): unknown }) => T;

export async function pageOf<T>(name: string, read: Read<T>, constraints: QueryConstraint[], cursor: Cursor): Promise<Page<T>> {
  const snap = await getDocs(query(collection(db, name), ...constraints, ...(cursor ? [startAfter(cursor)] : []), limit(PAGE_SIZE)));
  return { items: snap.docs.map(read), cursor: snap.docs[snap.docs.length - 1] ?? null, hasMore: snap.size === PAGE_SIZE };
}

const page = (constraints: QueryConstraint[], cursor: Cursor) => pageOf("real_estate_listings", parse, constraints, cursor);

export function fetchPage(q: PropertyQuery, cursor: Cursor): Promise<PropertyPage> {
  const c: QueryConstraint[] = Object.entries(equalityFilters(q, COUNTRY)).map(([k, v]) => where(k, "==", v));
  const [min, max] = serverPrice(q);
  if (min !== null) c.push(where("price", ">=", min));
  if (max !== null) c.push(where("price", "<=", max));
  c.push(q.sort === "newest" ? orderBy("publishedAt", "desc") : orderBy(q.sort === "cheapest" ? "price" : "pricePerMeter", "asc"));
  return page(c, cursor);
}

export const fetchMine = (uid: string, cursor: Cursor) => page([where("ownerId", "==", uid), orderBy("createdAt", "desc")], cursor);
export const fetchByAdvertiser = (uid: string, cursor: Cursor) =>
  page([where("ownerId", "==", uid), where("status", "==", "approved"), orderBy("publishedAt", "desc")], cursor);
/** The published units of a project. */
export const fetchUnits = (projectId: string, cursor: Cursor) =>
  page([where("projectId", "==", projectId), where("status", "==", "approved"), orderBy("publishedAt", "desc")], cursor);
/** For reviewers: oldest first. */
export const fetchByStatus = (status: string, cursor: Cursor) =>
  page([where("status", "==", status), orderBy("createdAt", "asc")], cursor);

/** In a new order each time, so no advertiser is always first. */
export async function fetchFeatured(): Promise<Property[]> {
  const snap = await getDocs(query(
    listings(), where("countryCode", "==", COUNTRY), where("status", "==", "approved"),
    where("featuredUntil", ">", Timestamp.now()), orderBy("featuredUntil"), limit(30),
  ));
  const now = Date.now();
  const out = snap.docs.map(parse).filter((p) => isFeatured(p, now) && isPropertyVisible(p.status, p.expiresAt, now));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export async function fetchCell(cell: string): Promise<{ items: Property[]; complete: boolean }> {
  const snap = await getDocs(query(
    listings(), where("countryCode", "==", COUNTRY), where("status", "==", "approved"),
    where("geohash", ">=", cell), where("geohash", "<", `${cell}~`), orderBy("geohash"), limit(MAP_CELL_LIMIT),
  ));
  return { items: snap.docs.map(parse), complete: snap.size < MAP_CELL_LIMIT };
}

/* ------------------------------ one listing ------------------------------ */
export function watchProperty(id: string, cb: (p: Property | null) => void, onErr: () => void): Unsubscribe {
  return onSnapshot(doc(listings(), id), (d) => cb(d.exists() ? parse(d) : null), (e) => (refused(e) ? cb(null) : onErr()));
}

export async function readProperty(id: string, fresh = false): Promise<Property | null> {
  try {
    const d = await (fresh ? getDocFromServer : getDoc)(doc(listings(), id));
    return d.exists() ? parse(d) : null;
  } catch (e) {
    if (refused(e)) return null;
    throw e;
  }
}

/** The private point of an own listing whose public one is rounded. */
export async function readExactPoint(id: string) {
  return parseLocation((await getDocFromServer(doc(db, "real_estate_private", id))).data()?.location);
}

/* ------------------------------ favorites ------------------------------ */
export function watchFavorites(uid: string, cb: (ids: string[]) => void, onErr: () => void): Unsubscribe {
  const q = query(collection(db, "real_estate_favorites"), where("uid", "==", uid), orderBy("createdAt", "desc"), limit(500));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => String(d.data().listingId))), onErr);
}

export function setFavorite(uid: string, listingId: string, on: boolean): Promise<void> {
  const ref = doc(db, "real_estate_favorites", `${uid}_${listingId}`);
  return on ? setDoc(ref, { uid, listingId, createdAt: serverTimestamp() }) : deleteDoc(ref);
}

/* ------------------------------ advertisers ------------------------------ */
export function watchAgent(uid: string, cb: (a: PropertyAgent | null) => void, onErr: () => void): Unsubscribe {
  return onSnapshot(
    doc(db, "real_estate_agents", uid),
    (d) => cb(d.exists() ? parseAgent(uid, d.data()) : null),
    (e) => (refused(e) ? cb(null) : onErr()),
  );
}

/* ------------------------------ proof of business ------------------------------ */
export function watchBusiness(uid: string, cb: (b: PropertyBusiness | null) => void, onErr: () => void): Unsubscribe {
  return onSnapshot(doc(db, "real_estate_business", uid), (d) => cb(d.exists() ? parseBusiness(uid, d.data()) : null), onErr);
}
/** For reviewers, oldest first. Sorted here, so the query needs no index of its own. */
export function watchBusinessQueue(status: string, cb: (list: PropertyBusiness[]) => void, onErr: () => void): Unsubscribe {
  const q = query(collection(db, "real_estate_business"), where("status", "==", status), limit(200));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => parseBusiness(d.id, d.data())).sort((a, b) => (a.submittedAt ?? Infinity) - (b.submittedAt ?? Infinity))), onErr);
}

export interface PublicAccount { name: string; photo: string; allowMessages: boolean }
export async function readAccount(uid: string): Promise<PublicAccount> {
  const d = (await getDoc(doc(db, "publicProfiles", uid))).data() ?? {};
  const text = (...keys: string[]) => keys.map((k) => d[k]).find((v): v is string => typeof v === "string" && !!v.trim())?.trim() ?? "";
  return { name: text("dealerName", "businessName", "displayName", "name"), photo: text("photoURL"), allowMessages: d.allowMessages !== false };
}

type Person = { uid: string; name: string; photo: string };
/** Written without reading first: the rules refuse reading a chat that does not exist yet. */
export async function openPropertyChat(me: Person, other: Person, p: Property): Promise<string> {
  const id = propertyChatId(me.uid, other.uid, p.id);
  await setDoc(doc(db, "chats", id), {
    listingId: propertyChatSuffix(p.id),
    listingTitle: p.title,
    listingImage: p.images[0] ?? "",
    participants: [me.uid, other.uid].sort(),
    participantsInfo: {
      [me.uid]: { name: me.name || "مستخدم", photoURL: me.photo },
      [other.uid]: { name: other.name || "معلن", photoURL: other.photo },
    },
  }, { merge: true });
  return id;
}

/** About a listing or a project, or without one about the advertiser's card. */
export function sendReport(uid: string, r: { targetUserId: string; propertyId?: string; projectId?: string; reason: string; description: string }) {
  return addDoc(collection(db, "reports"), {
    targetType: REPORT_TARGET,
    listingId: "",
    targetUserId: r.targetUserId,
    ...(r.propertyId ? { propertyId: r.propertyId } : {}),
    ...(r.projectId ? { projectId: r.projectId } : {}),
    reason: r.reason,
    description: r.description.trim().slice(0, 2000),
    reporterId: uid,
    status: "pending",
    createdAt: serverTimestamp(),
  });
}

/* ------------------------------ server calls ------------------------------ */
/** Why the server did not do it. `fields` when it refused some of them, `code` when a case needs its own step. */
export class PropertyCallError extends Error {
  constructor(message: string, readonly fields: Record<string, string> = {}, readonly code: string | null = null) {
    super(message);
  }
}

/** The server writes its own Arabic text for these codes; the others carry technical text. */
const OWN_TEXT = [
  "invalid-argument", "not-found", "permission-denied", "failed-precondition", "resource-exhausted", "already-exists", "aborted", "unauthenticated",
];
export async function call<T = Record<string, unknown>>(name: string, data: Record<string, unknown>): Promise<T> {
  try {
    return (await httpsCallable<unknown, T>(getFunctions(auth.app, "us-central1"), name)(data)).data;
  } catch (e) {
    const err = e as { code?: string; message?: string; details?: { fields?: Record<string, string>; code?: string } };
    const code = String(err.code ?? "").replace(/^functions\//, "");
    if (OWN_TEXT.includes(code) && /[\u0621-\u064A]/.test(err.message ?? ""))
      throw new PropertyCallError(err.message!, err.details?.fields ?? {}, err.details?.code ?? null);
    throw new PropertyCallError("تعذّر تنفيذ العملية. تحقّق من اتصالك ثم حاول مجدداً.");
  }
}

export const ownerAction = (listingId: string, action: string) => call("realEstateOwnerAction", { listingId, action });
/** Counts a view or a contact; a figure that fails to arrive is never the reader's problem. Needs a signed-in reader. */
export function recordProperty(event: string, listingId: string): void {
  call("recordRealEstateEvent", { listingId, event }).catch(() => {});
}
/** Marks days of an own daily rental as booked, or frees them. */
export const setBookedDays = (listingId: string, days: { book: string[]; free: string[] }) => call("setRealEstateBookedDays", { listingId, ...days });

/** A reviewer's decision about the listing as they read it. */
export const reviewListing = (
  p: Property, decision: ReviewDecision,
  o: { reasonCode?: string; note?: string; reportId?: string | null; confirmPaid?: boolean } = {},
) => call("reviewRealEstateListing", {
  listingId: p.id, revision: p.revision, decision, reasonCode: o.reasonCode ?? "", note: o.note ?? "",
  ...(o.reportId ? { reportId: o.reportId } : {}), ...(o.confirmPaid ? { confirmPaid: true } : {}),
});
export const reviewAgent = (uid: string, hidden: boolean, reasonCode = "", note = "", reportId?: string | null) =>
  call("reviewRealEstateAgent", { uid, hidden, reasonCode, note, ...(reportId ? { reportId } : {}) });
/** approve, reject, suspend or reinstate, on the proof as the reviewer read it. */
export const reviewBusiness = (b: PropertyBusiness, action: string, reason = "") =>
  call("reviewRealEstateBusiness", { uid: b.uid, action, revision: b.revision, reason });
/** For reviewers: a link that works for 10 minutes. The server logs every opening. */
export const businessDocUrl = async (uid: string, doc: string) =>
  String((await call<{ url: string }>("getRealEstateBusinessDocUrl", { uid, doc })).url);
export const grantFeature = (listingId: string, days: number, reason = "") => call("grantRealEstateFeature", { listingId, days, reason });

/* ------------------------------ uploads ------------------------------ */
const CACHE = "public, max-age=31536000, immutable";
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

async function readyPhoto(file: File): Promise<{ file: File; ext: string }> {
  let ready = file, ext = "jpg";
  try {
    ready = await renderPhoto(file, "photo", NO_EDIT, { stamp: false, kind: "property" });
  } catch {
    reportMedia("property", "image", "process", "compress", file);
    // The browser could not redraw it: send the original if the rules accept it.
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new PropertyCallError("تعذّر قراءة إحدى الصور. اختر صورة أخرى.");
    ext = file.type.split("/")[1].replace("jpeg", "jpg");
  }
  if (ready.size >= MAX_IMAGE_BYTES) throw new PropertyCallError("إحدى الصور أكبر من 15 ميغابايت.");
  return { file: ready, ext };
}

export async function uploadImage(uid: string, file: File): Promise<string> {
  const { file: ready, ext } = await readyPhoto(file);
  // Storage accepts a name once, so every attempt takes a new one.
  const target = storageRef(storage, `real-estate-images/${uid}/${crypto.randomUUID()}.${ext}`);
  await tracked("property", "image", ready, () => uploadBytes(target, ready, { contentType: ready.type, cacheControl: CACHE }));
  return getDownloadURL(target);
}

function durationOf(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video"), url = URL.createObjectURL(file);
    const end = (f: () => void) => (URL.revokeObjectURL(url), f());
    v.preload = "metadata";
    v.onloadedmetadata = () => end(() => (Number.isFinite(v.duration) && v.duration > 0 ? resolve(v.duration) : reject(new Error("duration"))));
    v.onerror = () => end(() => reject(new Error("video")));
    v.src = url;
  });
}

/** An mp4 within the limits, made smaller where the browser can. */
export async function prepareVideo(file: File, onProgress: (v: number) => void): Promise<{ file: File; durationSec: number }> {
  const limits = await videoLimits("property");
  const maxSeconds = Math.min(limits.seconds ?? Infinity, LIMITS.videoMaxSeconds);
  const refuse = (reason: Reason, text: string): never => {
    reportMedia("property", "video", "rejected", reason, file);
    throw new PropertyCallError(text);
  };
  const seconds = await durationOf(file).catch(() => {
    reportMedia("property", "video", "rejected", "unreadable", file);
    throw new PropertyCallError("تعذّر قراءة الفيديو. اختر ملفاً آخر.");
  });
  // Phones report 60.02 for a 60 second clip; the server's limit is exact.
  if (seconds > maxSeconds + 0.5) refuse("duration", `الفيديو أطول من ${maxSeconds} ثانية.`);
  if (limits.mb && file.size > limits.mb * 1024 * 1024) refuse("size", `الفيديو أكبر من ${limits.mb} ميغابايت.`);
  const isMp4 = (f: File) => f.type.startsWith("video/mp4");
  let ready = await compressVideo(file, { onProgress, ...(await videoSize(file, limits.height)), ...(isMp4(file) ? {} : { minBytesToCompress: 0 }) });
  if (!isMp4(ready)) ready = file;
  if (!isMp4(ready)) refuse("type", "اختر فيديو بصيغة MP4.");
  if (ready.size > LIMITS.videoMaxBytes) refuse("size", "الفيديو أكبر من 60 ميغابايت.");
  return { file: ready, durationSec: Math.min(LIMITS.videoMaxSeconds, Math.round(seconds * 10) / 10) };
}

async function uploadVideo(uid: string, file: File, onProgress: (v: number) => void): Promise<string> {
  const task = uploadBytesResumable(storageRef(storage, `real-estate-videos/${uid}/${crypto.randomUUID()}.mp4`), file, {
    contentType: "video/mp4", cacheControl: CACHE,
  });
  task.on("state_changed", (s) => onProgress(s.totalBytes ? s.bytesTransferred / s.totalBytes : 0));
  await tracked("property", "video", file, async () => await task);
  return getDownloadURL(task.snapshot.ref);
}

export type SendProgress = { label: string; fraction: number };

/**
 * Uploads the local files of a form, then hands it to the server. `uploaded` (local key → link) is filled as it
 * goes, so a retry uploads only what is missing. Returns the status the listing has now.
 */
export async function submitProperty(
  uid: string, form: PropertyForm, files: Record<string, File>, uploaded: Record<string, string>, edit: boolean,
  onProgress: (p: SendProgress) => void,
): Promise<string> {
  const parts = form.images.length + (form.video ? 1 : 0) + 1;
  try {
    for (const [i, key] of form.images.entries()) {
      onProgress({ label: `رفع الصورة ${i + 1} من ${form.images.length}`, fraction: i / parts });
      if (files[key]) uploaded[key] ??= await uploadImage(uid, files[key]);
    }
    const video = form.video?.url;
    if (video && files[video]) {
      const report = (v: number) => onProgress({ label: "رفع الفيديو", fraction: (form.images.length + v) / parts });
      report(0);
      uploaded[video] ??= await uploadVideo(uid, files[video], report);
    }
    onProgress({ label: "إرسال الإعلان", fraction: (parts - 1) / parts });
    const data = { listingId: form.listingId, listing: formPayload(form, uploaded) };
    let r = await call(edit ? "updateRealEstateListing" : "createRealEstateListing", data);
    // An earlier try got through but its answer was lost; the form may have changed since.
    if (!edit && r.existing === true) r = await call("updateRealEstateListing", data);
    return String(r.status);
  } catch (e) {
    if (!(e instanceof PropertyCallError)) throw new PropertyCallError("تعذّر رفع الملفات. تحقّق من اتصالك ثم حاول مجدداً.");
    // Refused files must not be sent again with the same links.
    if (e.fields.images || e.fields.video) for (const k of Object.keys(uploaded)) delete uploaded[k];
    throw e;
  }
}

export async function saveAgentCard(uid: string, card: Record<string, unknown> | null, logo?: File | null): Promise<void> {
  let agent = card;
  if (card && logo) {
    try {
      agent = { ...card, logo: await uploadImage(uid, logo) };
    } catch (e) {
      throw e instanceof PropertyCallError ? e : new PropertyCallError("تعذّر رفع الصورة. تحقّق من اتصالك ثم حاول مجدداً.");
    }
  }
  await call("saveRealEstateAgent", { agent });
}

/** Sends the proof of business. `files` (field → photo) are uploaded first and kept in `uploaded` for a retry. */
export async function submitBusiness(
  uid: string, proof: Record<string, unknown>, files: Record<string, File | null>, uploaded: Map<File, string>,
): Promise<void> {
  const docs: Record<string, string> = {};
  try {
    for (const [field, picked] of Object.entries(files)) {
      if (!picked) continue;
      if (!uploaded.has(picked)) {
        const { file, ext } = await readyPhoto(picked);
        const path = `private-docs/${uid}/real-estate-business/${crypto.randomUUID()}.${ext}`;
        await uploadBytes(storageRef(storage, path), file, { contentType: file.type });
        uploaded.set(picked, path);
      }
      docs[field] = uploaded.get(picked)!;
    }
  } catch (e) {
    throw e instanceof PropertyCallError ? e : new PropertyCallError("تعذّر رفع الصور. تحقّق من اتصالك ثم حاول مجدداً.");
  }
  await call("submitRealEstateBusiness", { business: { ...proof, ...docs } });
}

export const errorMessage = (e: unknown) =>
  e instanceof PropertyCallError ? e.message : "تعذّر إتمام العملية. تحقّق من اتصالك ثم حاول مجدداً.";
