/** Delivery: what the customer reads, and the calls of their decisions. Orders are written only by the server. */
import { collection, doc, getDoc, limit, onSnapshot, orderBy, query, setDoc, where } from "firebase/firestore";
import { getDownloadURL, ref as storageRef, uploadBytes } from "firebase/storage";
import { loadContact } from "@/lib/contact";
import { CallError, call, forgetRefused, readListing, refused, watch, type Files, type Uploaded } from "@/lib/electronics/client";
import { isLocalFile } from "@/lib/electronics/form";
import { db, storage } from "@/lib/firebase";
import { NO_EDIT } from "@/lib/listing-image/core";
import { renderPhoto } from "@/lib/listing-image/process";
import { tracked } from "@/lib/media/report";
import { openPart } from "@/lib/parts-stores/client";
import {
  LIMITS, draftFromDevice, draftFromListing, draftFromPart, orderPayload, parseCode, parseFix, parseOffer, parseOrder, parseTrack,
  type Draft, type Fix, type Form, type Offer, type Order, type OrderCode, type Track,
} from "./core";

export const orders = () => collection(db, "delivery_orders");
const orderRef = (id: string) => doc(orders(), id);

/** Accounts that use the section while it is closed. */
export async function readTrial(uid: string): Promise<boolean> {
  try {
    return (await getDoc(doc(db, "delivery_trial", uid))).exists();
  } catch (e) {
    if (refused(e)) return false;
    throw e;
  }
}

export const watchOrder = (id: string, cb: (o: Order | null) => void, onErr: () => void) => watch(orderRef(id), parseOrder, cb, onErr);
export const watchCode = (id: string, cb: (c: OrderCode | null) => void, onErr: () => void) =>
  watch(doc(orderRef(id), "private", "customer"), (_, d) => parseCode(d), cb, onErr);
/** Changes at most every 15 seconds: that is how often a driver's phone sends it. */
export const watchFix = (id: string, cb: (f: Fix | null) => void, onErr: () => void) => watch(doc(db, "delivery_tracking", id), (_, d) => parseFix(d), cb, onErr);
/** Those that can still be taken, the cheapest first. */
export const watchOffers = (id: string, cb: (o: Offer[]) => void, onErr: () => void) =>
  onSnapshot(query(collection(orderRef(id), "offers"), limit(50)), (s) =>
    cb(s.docs.map((d) => parseOffer(d.id, d.data())).filter((o): o is Offer => o !== null && o.open).sort((a, b) => a.amount - b.amount)), onErr);
/** The latest orders of this account. */
export const watchMine = (uid: string, cb: (o: Order[]) => void, onErr: () => void) =>
  onSnapshot(query(orders(), where("customerId", "==", uid), orderBy("createdAt", "desc"), limit(50)), { includeMetadataChanges: true }, (s) =>
    (s.empty && s.metadata.fromCache ? onErr() : cb(s.docs.map((d) => parseOrder(d.id, d.data())).filter((o): o is Order => o !== null))), onErr);

/** What the listing, the part or the device says about an order; null when it cannot be ordered. The phone is read as on its own page. */
export async function readDraft(kind: Draft["kind"], id: string, uid: string): Promise<Draft | null> {
  if (kind === "partsItem") {
    const p = await openPart(id);
    return p && draftFromPart(p.item, p.shop, uid);
  }
  if (kind === "electronics") {
    const l = await readListing(id);
    return l && draftFromDevice(l, uid, Date.now());
  }
  try {
    const d = (await getDoc(doc(db, "listings", id))).data();
    const draft = d ? draftFromListing(id, d, uid, Date.now()) : null;
    if (!draft) return null;
    // Without the number the form still opens; the customer writes it.
    const contact = await loadContact("listing", id, { phone: draft.phone ?? undefined }).catch(() => null);
    return { ...draft, phone: contact?.phone || draft.phone };
  } catch (e) {
    if (refused(e)) return null;
    throw e;
  }
}

/** Small before it is sent: the long side is at most 1600 pixels. */
async function uploadImage(uid: string, file: File): Promise<string> {
  let ready: File;
  try {
    ready = await renderPhoto(file, "photo", NO_EDIT, { stamp: false, maxSide: LIMITS.imagePixels });
  } catch {
    throw new CallError("تعذّر قراءة إحدى الصور. اختر صورة أخرى.");
  }
  const to = storageRef(storage, `delivery-images/${uid}/${crypto.randomUUID().replace(/-/g, "")}.jpg`);
  await tracked("other", "image", ready, () => uploadBytes(to, ready, { contentType: "image/jpeg", cacheControl: "public, max-age=31536000, immutable" }));
  return getDownloadURL(to);
}
/** `uploaded` keeps what was sent, for a retry. */
export async function createOrder(uid: string, form: Form, files: Files, uploaded: Uploaded): Promise<void> {
  try {
    for (const key of form.images) if (isLocalFile(key)) uploaded[key] ??= await uploadImage(uid, files[key]);
    await call("createDeliveryOrder", orderPayload(form, uploaded));
  } catch (e) {
    forgetRefused(e, uploaded, ["images"]);
  }
}

export const acceptOffer = (orderId: string, o: Offer) => call("acceptDeliveryOffer", { orderId, driverId: o.driverId, amountLYD: o.amount });
export const cancelOrder = (orderId: string, reason: string) => call("cancelDeliveryOrder", { orderId, reason });
export const reportIssue = (orderId: string, words: string) => call("reportDeliveryIssue", { orderId, text: words });
export const rateOrder = (orderId: string, stars: number) => call("rateDelivery", { orderId, stars });
export const newCode = (orderId: string) => call("resetDeliveryPin", { orderId });
export const shareOrder = (orderId: string, on: boolean) => call("shareDelivery", { orderId, on });
/** Without an account. */
export const readTrack = async (token: string): Promise<Track | null> => parseTrack(await call("getDeliveryTracking", { token }));

/** The same chat the app opens: its name ends with the order. */
export async function openOrderChat(me: string, other: string, orderId: string): Promise<string> {
  const pair = [me, other].sort(), id = `${pair[0]}_${pair[1]}_${orderId}`;
  await setDoc(doc(db, "chats", id), { listingId: orderId, participants: pair }, { merge: true });
  return id;
}
