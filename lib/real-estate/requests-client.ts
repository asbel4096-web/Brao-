/** «طلب عقار»: reads and server calls. Requests and answers are written only by functions/src/realEstate/requests.ts. */
import { collection, doc, limit, onSnapshot, orderBy, query, where, type QueryConstraint, type QuerySnapshot, type Unsubscribe } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { call, COUNTRY, pageOf, refused, type Cursor } from "./client";
import type { Doc } from "./core";
import { parseReply, parseRequest, type PropertyRequest, type RequestReply } from "./requests";

const NAME = "real_estate_requests";
const parse = (d: { id: string; data(): unknown }) => parseRequest(d.id, d.data() as Doc);

/** Newest first, in every status. */
export const watchMyRequests = (uid: string, cb: (list: PropertyRequest[]) => void, onErr: () => void): Unsubscribe =>
  onSnapshot(query(collection(db, NAME), where("ownerId", "==", uid), orderBy("createdAt", "desc"), limit(50)), (s) => cb(s.docs.map(parse)), onErr);

/** For offices and companies with accepted documents, and staff: the rules refuse others. */
export function fetchOpenRequests(filter: { city: string | null; purpose: string | null }, cursor: Cursor) {
  const c: QueryConstraint[] = [where("countryCode", "==", COUNTRY), where("status", "==", "open")];
  if (filter.city) c.push(where("city", "==", filter.city));
  if (filter.purpose) c.push(where("purpose", "==", filter.purpose));
  return pageOf(NAME, parse, [...c, orderBy("createdAt", "desc")], cursor);
}

/** Null when it is hidden from this account or does not exist. */
export const watchRequest = (id: string, cb: (r: PropertyRequest | null) => void, onErr: () => void): Unsubscribe =>
  onSnapshot(doc(db, NAME, id), (d) => cb(d.exists() ? parse(d) : null), (e) => (refused(e) ? cb(null) : onErr()));

/** The answers to an own request, or with `as` "officeId" what this office answered. Newest first; sorted here, so it needs no index. */
export function watchReplies(
  requestId: string, uid: string, as: "ownerId" | "officeId", cb: (list: RequestReply[]) => void, onErr: () => void,
): Unsubscribe {
  const read = (s: QuerySnapshot) => s.docs.map((d) => parseReply(d.data())).sort((a, b) => (b.updatedAt ?? Infinity) - (a.updatedAt ?? Infinity));
  return onSnapshot(
    query(collection(db, "real_estate_request_replies"), where(as, "==", uid), where("requestId", "==", requestId), limit(100)), (s) => cb(read(s)), onErr,
  );
}

/** `requestId` is chosen by the page, so a retry after a lost answer never makes a second request. */
export const createRequest = (requestId: string, request: Doc) =>
  call("createRealEstateRequest", { requestId, request: { ...request, countryCode: COUNTRY } });
export const replyToRequest = (requestId: string, message: string, listingId: string | null) =>
  call("replyRealEstateRequest", { requestId, message, ...(listingId ? { listingId } : {}) });
/** Closes an own request; staff give a `reason` and remove it. */
export const closeRequest = (requestId: string, reason?: string) => call("closeRealEstateRequest", { requestId, ...(reason ? { reason } : {}) });
