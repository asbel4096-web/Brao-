/**
 * F09 — reads (Firestore) and writes (callables in functions/src/serviceProviders/handlers.ts).
 * Photos go to Storage under the caller's own users/{uid}/service/ folder; the server refuses others.
 */
import { getFunctions, httpsCallable } from "firebase/functions";
import { collection, doc, limit, onSnapshot, orderBy, query, where, type QueryConstraint, type Unsubscribe } from "firebase/firestore";
import { getDownloadURL, ref as storageRef, uploadBytes } from "firebase/storage";
import { auth, db, storage } from "@/lib/firebase";
import { NO_EDIT } from "@/lib/listing-image/core";
import { renderPhoto } from "@/lib/listing-image/process";
import { tracked } from "@/lib/media/report";
import { parseProvider, parseReview, type ServiceProvider, type ServiceReview } from "./core";

const fns = () => getFunctions(auth.app, "us-central1");
function call<I, O>(name: string) {
  return async (input: I): Promise<O> => (await httpsCallable<I, O>(fns(), name)(input)).data;
}

export async function uploadServicePhoto(uid: string, picked: File): Promise<string> {
  // تصغير وضغط قبل الرفع؛ ما لا يستطيع المتصفح رسمه يُرفع كما هو.
  const file = await renderPhoto(picked, "photo", NO_EDIT, { stamp: false, kind: "service" }).catch(() => picked);
  const up = await tracked("service", "image", file, () => uploadBytes(storageRef(storage, `users/${uid}/service/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`), file, {
    contentType: file.type || "image/jpeg",
  }));
  return getDownloadURL(up.ref);
}

export const saveServiceProfile = call<Record<string, unknown>, { ok: true; visible: boolean }>("saveServiceProfile");
export const submitServiceReview = (providerId: string, rating: number, comment: string) =>
  call<Record<string, unknown>, { ok: true; verifiedExperience: boolean }>("submitServiceReview")({ providerId, rating, comment });
export const deleteServiceReview = (providerId: string, raterId?: string) =>
  call<Record<string, unknown>, { ok: true }>("deleteServiceReview")({ providerId, ...(raterId ? { raterId } : {}) });

/** Visible cards in a country, optionally by category and city (rules require visible == true). */
export function watchDirectory(
  country: string,
  f: { category: string; city: string },
  cb: (list: ServiceProvider[]) => void,
  onErr: () => void,
): Unsubscribe {
  const c: QueryConstraint[] = [where("visible", "==", true), where("countryCode", "==", country)];
  if (f.category) c.push(where("categories", "array-contains", f.category));
  if (f.city) c.push(where("city", "==", f.city));
  return onSnapshot(query(collection(db, "serviceProviders"), ...c, limit(300)), (s) => cb(s.docs.map((d) => parseProvider(d.id, d.data()))), onErr);
}

export function watchProvider(uid: string, cb: (p: ServiceProvider | null) => void, onErr: () => void): Unsubscribe {
  return onSnapshot(doc(db, "serviceProviders", uid), (d) => cb(d.exists() ? parseProvider(d.id, d.data()) : null), onErr);
}

export function watchReviews(uid: string, cb: (r: ServiceReview[]) => void): Unsubscribe {
  const q = query(collection(db, "serviceProviders", uid, "reviews"), orderBy("updatedAt", "desc"), limit(100));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => parseReview(d.id, d.data()))), () => cb([]));
}

/** The server's Arabic message, or a generic one. */
export function serviceError(e: unknown): string {
  const m = (e as { message?: unknown })?.message;
  return typeof m === "string" && m && !m.startsWith("internal") && !/[a-z]{4,}\//.test(m) ? m : "تعذّر إتمام العملية. حاول مجدداً.";
}
