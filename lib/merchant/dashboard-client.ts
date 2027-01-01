/** The dashboard's read, and its buttons. A button goes the way the existing pages go; the rules and the server decide whether it may. */
import { doc, serverTimestamp, updateDoc, type DocumentData, type UpdateData } from "firebase/firestore";
import { call, CallError, ownerAction as electronicsAction } from "@/lib/electronics/client";
import { db } from "@/lib/firebase";
import { renewListing } from "@/lib/listing-expiry/renew";
import { ownerAction as propertyAction, PropertyCallError } from "@/lib/real-estate/client";
import { parseDashboard, type Dashboard, type Row } from "./dashboard";

export const fetchDashboard = async (): Promise<Dashboard> => parseDashboard(await call("getMerchantDashboard", {}));

const SERVER_ACTIONS: Record<string, string> = { pause: "pause", republish: "resume", renew: "renew", sold: "sold" };
export async function runAction(r: Row, action: string): Promise<void> {
  if (r.source !== "listings") {
    const name = SERVER_ACTIONS[action];
    if (!name) throw new Error(`unknown action ${action}`);
    await (r.source === "electronics" ? electronicsAction : propertyAction)(r.id, name);
    return;
  }
  const write = (fields: UpdateData<DocumentData>) => updateDoc(doc(db, "listings", r.id), fields);
  switch (action) {
    case "pause": return write({ status: "paused", updatedAt: serverTimestamp() });
    case "republish": return write({ status: "pending", updatedAt: serverTimestamp() });
    case "renew": return renewListing(r.id);
    case "sold": return write({ sold: true, soldAt: serverTimestamp() });
    case "unsold": return write({ sold: false, soldAt: null });
    default: throw new Error(`unknown action ${action}`);
  }
}

/** What the seller reads when a button did not work. The rules give no reason; a full quota is the usual one for publishing again. */
export function actionError(e: unknown, r: Row, action: string): string {
  if (e instanceof CallError || e instanceof PropertyCallError) return e.message;
  if ((e as { code?: string } | null)?.code !== "permission-denied") return "تعذّر تنفيذ الإجراء. تحقّق من اتصالك ثم حاول مجدداً.";
  return r.source === "listings" && (action === "republish" || action === "unsold")
    ? "لم تُقبل إعادة الإعلان. إن كانت حصتك ممتلئة فأوقف إعلاناً آخر أو احذفه، ثم حاول مجدداً."
    : "لم يعد هذا الإجراء متاحاً لهذا الإعلان.";
}
