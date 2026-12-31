/**
 * The server read behind the page of a merchant, for any store with the few reads of the Admin SDK it uses (tests/merchant/server.test.ts).
 * The Admin SDK does not follow the rules, so the sections and the states are checked here. Null on any doubt: the showroom page stays as it was.
 */
import { isListingVisible } from "../electronics/core";
import { maskPhones, toMs } from "../public-listing";
import { parseMerchant, withoutPhones, type Merchant } from "./core";

export interface PublicItem { name: string; path: string; image: string | null }
export interface MerchantState {
  /** Without phone numbers. */
  merchant: Merchant;
  /** It has properties to show to those who sign in. */
  realEstate: boolean;
  /** The newest products a guest can see. */
  electronics: PublicItem[];
}
/** On "all" and in the page the server sends. */
export const FIRST = 6;

export async function readMerchant(db: any, uid: string, now: number): Promise<MerchantState | null> {
  if (!uid || uid.includes("/") || uid === "." || uid === "..") return null;
  const read = async (name: string, id: string) => {
    const d = await db.collection(name).doc(id).get();
    return d.exists ? d.data() ?? {} : null;
  };
  const isOpen = async (flag: string) => (await read("featureFlags", flag))?.enabled === true;
  try {
    const [open, raw, profile] = await Promise.all([isOpen("unified_merchant"), read("merchants", uid), read("publicProfiles", uid)]);
    if (!open || !raw || !profile) return null;
    const merchant = withoutPhones(parseMerchant(uid, raw));
    if (!merchant.visible) return null;
    const has = (d: string) => merchant.departments.includes(d);
    const [realEstate, electronics] = await Promise.all([
      has("real_estate") && Promise.all([isOpen("real_estate"), read("real_estate_agents", uid)]).then(([on, agent]) => on && agent?.visible === true),
      has("electronics") ? readProducts() : [],
    ]);
    return { merchant, realEstate, electronics };
  } catch (e) {
    console.error("[merchant] read failed", (e as Error).message);
    return null;
  }

  async function readProducts(): Promise<PublicItem[]> {
    const [on, store] = await Promise.all([isOpen("electronics"), read("electronicsStores", uid)]);
    if (!on || store?.visible !== true || store.status !== "approved") return [];
    const found = await db.collection("electronics").where("ownerId", "==", uid).where("status", "==", "approved").orderBy("publishedAt", "desc").limit(FIRST).get();
    return found.docs.map((d: any) => ({ id: d.id, ...d.data() })).filter((l: any) => isListingVisible(l.status, toMs(l.expiresAt), now) && l.title)
      .map((l: any) => ({ name: maskPhones(l.title), path: `/electronics/${l.id}`, image: typeof l.images?.[0] === "string" ? l.images[0] : null }));
  }
}
