/**
 * F10 — reads (own application/proof, staff queue) and callables (functions/src/sellerVerification).
 * Documents are uploaded to the caller's private Storage folder; only their paths are sent.
 */
import { getFunctions, httpsCallable } from "firebase/functions";
import { collection, doc, limit, onSnapshot, orderBy, query, where, type Unsubscribe } from "firebase/firestore";
import { ref as storageRef, uploadBytes } from "firebase/storage";
import { auth, db, storage } from "@/lib/firebase";
import { statusOf, type VStatus } from "./core";

const fns = () => getFunctions(auth.app, "us-central1");
async function call(name: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
  return (await httpsCallable<Record<string, unknown>, Record<string, unknown>>(fns(), name)(data)).data;
}

export async function uploadPrivateDoc(folder: string, file: File): Promise<string> {
  const path = `${folder}${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
  await uploadBytes(storageRef(storage, path), file, { contentType: file.type || "image/jpeg" });
  return path;
}

export const submitApplication = (data: Record<string, unknown>) => call("submitSellerVerification", data);
export const submitOwnership = (data: Record<string, unknown>) => call("submitOwnershipProof", data);
export const reviewApplication = (uid: string, action: string, reason = "") =>
  call("reviewSellerVerification", { uid, action, ...(reason ? { reason } : {}) });
export const reviewOwnership = (listingId: string, action: string, reason = "") =>
  call("reviewOwnershipProof", { listingId, action, ...(reason ? { reason } : {}) });
export async function docUrl(t: { uid?: string; listingId?: string }, index: number): Promise<string> {
  const r = await call("getVerificationDocUrl", { stage: t.listingId ? "ownership" : "account", ...t, index });
  return String(r.url ?? "");
}

export type Row = Record<string, any> & { id: string; status: VStatus };
const row = (id: string, d: Record<string, any>): Row => ({ ...d, id, status: statusOf(d.status) });

export function watchDoc(path: string, cb: (r: Row | null) => void): Unsubscribe {
  return onSnapshot(doc(db, path), (s) => cb(s.exists() ? row(s.id, s.data()) : null), () => cb(null));
}

export function watchEvents(path: string, cb: (e: Record<string, any>[]) => void): Unsubscribe {
  return onSnapshot(query(collection(db, `${path}/events`), orderBy("at", "desc"), limit(50)), (s) => cb(s.docs.map((d) => d.data())), () => cb([]));
}

export function watchQueue(ownership: boolean, status: VStatus, cb: (r: Row[]) => void, onErr: () => void): Unsubscribe {
  const q = query(collection(db, ownership ? "ownershipProofs" : "verificationApplications"), where("status", "==", status), orderBy("submittedAt", "desc"), limit(100));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => row(d.id, d.data()))), onErr);
}

export function verificationError(e: unknown): string {
  const m = (e as { message?: unknown })?.message;
  return typeof m === "string" && m && !m.startsWith("internal") && !/[a-z]{4,}\//.test(m) ? m : "تعذّر إتمام العملية. حاول مجدداً.";
}
