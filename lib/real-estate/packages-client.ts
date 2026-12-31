/** Packages of offices: reads and server calls. Buying goes through /api/real-estate/package/purchase. */
import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, where, type Unsubscribe } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { call, COUNTRY } from "./client";
import { parseAgent, type Doc, type PropertyAgent } from "./core";
import { orderOffices, parsePackages, parsePeriods, type OfficePackage, type PackagePeriod } from "./packages";

/** Those on sale. */
export const watchPackages = (cb: (list: OfficePackage[]) => void, onErr: () => void): Unsubscribe =>
  onSnapshot(doc(db, "config", "realEstatePackages"), (d) => cb(parsePackages(d.data()).filter((p) => p.active)), onErr);
/** The periods this office bought, ended ones too; empty when it never had one. */
export const watchPeriods = (uid: string, cb: (list: PackagePeriod[]) => void, onErr: () => void): Unsubscribe =>
  onSnapshot(doc(db, "real_estate_subscriptions", uid), (d) => cb(d.exists() ? parsePeriods(d.data() as Doc) : []), onErr);

const cards = () => collection(db, "real_estate_agents");
/** Offices and companies with a running package, the highest place first. */
export async function fetchOffices(): Promise<PropertyAgent[]> {
  const snap = await getDocs(query(cards(), where("countryCode", "==", COUNTRY), where("visible", "==", true), orderBy("packagePriority", "desc"), limit(30)));
  const now = Date.now();
  return orderOffices(snap.docs.map((d) => parseAgent(d.id, d.data())).filter((a) => a.packageUntil !== null && a.packageUntil > now));
}
/** The account behind a short link, or null. */
export async function officeByHandle(handle: string): Promise<string | null> {
  return (await getDocs(query(cards(), where("handle", "==", handle), where("visible", "==", true), limit(1)))).docs[0]?.id ?? null;
}

/** One key for one use: sent again after a lost answer it never uses the quota twice. */
export const featureFromPackage = (listingId: string, idempotencyKey: string) =>
  call<{ left: number; until: string }>("featureFromRealEstatePackage", { listingId, idempotencyKey });
export const claimHandle = async (handle: string) => String((await call("claimRealEstateHandle", { handle })).handle);
