import "server-only";
import { cache } from "react";
import { getAdminApp, getAdminFirestore } from "@/lib/admin/api-helpers";
import { readMerchant, type MerchantState } from "./read";

/** Null: the showroom page as it was (closed, not approved, hidden, or not readable). */
export const merchantState = cache(async (uid: string): Promise<MerchantState | null> => {
  try {
    return await readMerchant(getAdminFirestore(getAdminApp()), uid, Date.now());
  } catch {
    return null; // no server key
  }
});
