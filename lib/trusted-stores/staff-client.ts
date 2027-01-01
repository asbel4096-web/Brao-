/** Staff reads and changes of trusted stores, and the owner's own. The server checks every change again. */
import {
  collection, doc, getCountFromServer, getDocFromServer, getDocsFromServer, limit, onSnapshot, orderBy, query, startAfter, where,
  type QueryDocumentSnapshot, type Unsubscribe,
} from "firebase/firestore";
import { call } from "@/lib/electronics/client";
import { db } from "@/lib/firebase";
import { PAGE, storesOf, type StoresPage } from "./client";
import { STATUSES, reviewLink, type Activity, type Choice, type TrustedStore } from "./core";

const cards = () => collection(db, "trustedStores");

export async function fetchStaffStores(status: string, activity: Activity | null, after: QueryDocumentSnapshot | null): Promise<StoresPage> {
  const { docs } = await getDocsFromServer(query(
    cards(), where("status", "==", status), ...(activity ? [where("activity", "==", activity)] : []), orderBy("rank"),
    ...(after ? [startAfter(after)] : []), limit(PAGE),
  ));
  return { items: storesOf(docs), cursor: docs[docs.length - 1] ?? null, hasMore: docs.length === PAGE };
}

export async function fetchStatusCounts(): Promise<Record<string, number>> {
  const ids = Object.keys(STATUSES);
  const counts = await Promise.all(ids.map((s) => getCountFromServer(query(cards(), where("status", "==", s)))));
  return Object.fromEntries(ids.map((s, i) => [s, counts[i].data().count]));
}

/** The screen where this store is verified; a showroom's request is in one of two places, or there is none. */
export async function findReview(s: TrustedStore): Promise<string | null> {
  if (s.activity !== "cars") return reviewLink(s.activity);
  const [application, old] = await Promise.all([
    getDocFromServer(doc(db, "verificationApplications", s.uid)),
    getDocsFromServer(query(collection(db, "dealerVerificationRequests"), where("userId", "==", s.uid))),
  ]);
  return reviewLink("cars", {
    application: application.exists() ? { type: application.data().type, status: application.data().status } : null,
    oldRequest: old.docs.some((d) => d.data().status === "pending"),
  });
}

export const manageStore = (id: string, change: Partial<Choice>) => call("manageTrustedStore", { id, ...change });
/** Reads every store again. */
export const refreshStores = () => call("refreshTrustedStoresNow", {});

export const watchMyStores = (uid: string, cb: (s: TrustedStore[]) => void): Unsubscribe =>
  onSnapshot(query(cards(), where("uid", "==", uid)), (s) => cb(storesOf(s.docs)), (e) => {
    console.error("[trusted-stores] mine failed:", e.code);
    cb([]);
  });
