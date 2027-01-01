/**
 * F08 — reads (Firestore) and writes (callables in functions/src/partRequests/handlers.ts).
 * Photos go to Storage under the caller's own users/{uid}/ folder; the server refuses others.
 */
import { getFunctions, httpsCallable } from "firebase/functions";
import {
  collection, doc, limit, onSnapshot, orderBy, query, setDoc, where, type Unsubscribe,
} from "firebase/firestore";
import { getDownloadURL, ref as storageRef, uploadBytes } from "firebase/storage";
import { auth, db, storage } from "@/lib/firebase";
import { lighter } from "@/lib/media/lighter";
import { tracked } from "@/lib/media/report";
import { ACCEPTS_OFFERS, directChatId, parseOffer, parseRequest, sortOffers, type PartOffer, type PartRequest } from "./core";

const fns = () => getFunctions(auth.app, "us-central1");
function call<I, O>(name: string) {
  return async (input: I): Promise<O> => (await httpsCallable<I, O>(fns(), name)(input)).data;
}

async function upload(path: string, file: File): Promise<string> {
  const ready = await lighter(file, "parts");
  const up = await tracked("parts", "image", ready, () => uploadBytes(storageRef(storage, path), ready, { contentType: ready.type || "image/jpeg" }));
  return getDownloadURL(up.ref);
}

export interface RequestForm {
  partName: string;
  brand: string;
  model: string;
  year: string;
  engine: string;
  vin: string;
  city: string;
  description: string;
  condition: string;
}

export async function createPartRequest(uid: string, requestId: string, f: RequestForm, image?: File | null) {
  const imageUrl = image ? await upload(`users/${uid}/part-requests/${requestId}.jpg`, image) : undefined;
  const y = f.year.trim();
  return call<Record<string, unknown>, { ok: true; id: string; duplicate?: boolean; existing?: boolean }>("createPartRequest")({
    requestId,
    partName: f.partName,
    brand: f.brand,
    model: f.model,
    ...(y ? { year: Number(y) } : {}),
    engine: f.engine,
    vin: f.vin,
    city: f.city,
    description: f.description,
    condition: f.condition,
    ...(imageUrl ? { imageUrl } : {}),
  });
}

export interface OfferForm {
  price: string;
  condition: string;
  city: string;
  validDays: string;
  deliveryDays: string;
  note: string;
}

export async function submitPartOffer(uid: string, requestId: string, f: OfferForm, keep: string[], files: File[]) {
  const images = [...keep];
  for (let i = 0; i < files.length; i++) {
    images.push(await upload(`users/${uid}/part-offers/${requestId}_${Date.now()}_${i}.jpg`, files[i]));
  }
  const d = f.deliveryDays.trim();
  return call<Record<string, unknown>, { ok: true; created: boolean }>("submitPartOffer")({
    requestId,
    price: Number(f.price),
    condition: f.condition,
    city: f.city,
    validDays: Number(f.validDays),
    ...(d ? { deliveryDays: Number(d) } : {}),
    note: f.note,
    images,
  });
}

export const withdrawPartOffer = (requestId: string) => call<{ requestId: string }, { ok: true }>("withdrawPartOffer")({ requestId });
export const actOnPartRequest = (requestId: string, action: string, offerId?: string) =>
  call<Record<string, unknown>, { ok: true; status: string }>("updatePartRequest")({ requestId, action, ...(offerId ? { offerId } : {}) });

const col = () => collection(db, "partRequests");

export function watchMyRequests(uid: string, cb: (r: PartRequest[]) => void, onErr: () => void): Unsubscribe {
  const q = query(col(), where("buyerId", "==", uid), orderBy("createdAt", "desc"), limit(50));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => parseRequest(d.id, d.data()))), onErr);
}

export function watchOpenRequests(uid: string, cb: (r: PartRequest[]) => void, onErr: () => void): Unsubscribe {
  const q = query(col(), where("status", "in", ACCEPTS_OFFERS), orderBy("createdAt", "desc"), limit(100));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => parseRequest(d.id, d.data())).filter((r) => r.buyerId !== uid)), onErr);
}

export function watchRequest(id: string, cb: (r: PartRequest | null) => void, onErr: () => void): Unsubscribe {
  return onSnapshot(doc(db, "partRequests", id), (d) => cb(d.exists() ? parseRequest(d.id, d.data()) : null), onErr);
}

/** All offers — the rules let only the buyer (and staff) list them. */
export function watchOffers(id: string, cb: (o: PartOffer[]) => void, onErr: () => void): Unsubscribe {
  return onSnapshot(collection(db, "partRequests", id, "offers"), (s) => cb(sortOffers(s.docs.map((d) => parseOffer(d.id, d.data())))), onErr);
}

export function watchMyOffer(id: string, uid: string, cb: (o: PartOffer | null) => void): Unsubscribe {
  return onSnapshot(doc(db, "partRequests", id, "offers", uid), (d) => cb(d.exists() ? parseOffer(d.id, d.data()) : null), () => cb(null));
}

export interface SellerOfferRow {
  requestId: string;
  partName: string;
  car: string;
  buyerCity: string;
  price: number;
  currency: string;
  offerStatus: string;
}

export function watchMySellerOffers(uid: string, cb: (r: SellerOfferRow[]) => void, onErr: () => void): Unsubscribe {
  const q = query(collection(db, "users", uid, "partOffers"), orderBy("updatedAt", "desc"), limit(50));
  return onSnapshot(
    q,
    (s) =>
      cb(
        s.docs.map((d) => {
          const x = d.data();
          return {
            requestId: d.id,
            partName: String(x.partName ?? ""),
            car: String(x.car ?? ""),
            buyerCity: String(x.buyerCity ?? ""),
            price: typeof x.price === "number" ? x.price : 0,
            currency: String(x.currency ?? "LYD"),
            offerStatus: String(x.offerStatus ?? ""),
          };
        }),
      ),
    onErr,
  );
}

/** Opens (or reuses) the same direct thread the app opens, and returns its id. */
export async function openDirectChat(me: string, other: string): Promise<string> {
  const id = directChatId(me, other);
  await setDoc(doc(db, "chats", id), { participants: [me, other].sort() }, { merge: true });
  return id;
}

/** The server's Arabic message, or a generic one. */
export function partRequestError(e: unknown): string {
  const m = (e as { message?: unknown })?.message;
  return typeof m === "string" && m && !m.startsWith("internal") && !/[a-z]{4,}\//.test(m) ? m : "تعذّر إتمام العملية. حاول مجدداً.";
}
