import { getAdminApp, getAdminFirestore } from "@/lib/admin/api-helpers";
import { FLAG } from "./core";

/** Whether everybody may open the page. A failed read is thrown: the caller decides what it means. */
export const trustedStoresOpen = async (): Promise<boolean> =>
  (await getAdminFirestore(getAdminApp()).doc(`featureFlags/${FLAG}`).get()).data()?.enabled === true;
