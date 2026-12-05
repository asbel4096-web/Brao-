import { getFunctions, httpsCallable } from "firebase/functions";
import { collection, doc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import type { CampaignView, OrphanView } from "./admin-types";

export type { CampaignView, OrphanView } from "./admin-types";

/**
 * لوحة البنرات في الموقع ← دوال البانر في الخادم (العقد B5). لا كتابة مباشرة في Firestore:
 * الحملة ونسختها العامة وسجلّ الإدارة يكتبها الخادم.
 */
function callable<I, O>(name: string) {
  return httpsCallable<I, O>(getFunctions(auth.app, "us-central1"), name);
}

export type StateOp = "publish" | "pause" | "resume" | "archive";

/** الحملات غير المحذوفة والبانرات القديمة، مرتّبة حسب order ثم المعرّف. */
export async function listBanners(): Promise<{
  nowMs: number;
  campaigns: CampaignView[];
  orphans: OrphanView[];
}> {
  const res = await callable<
    { includeArchived: boolean },
    { nowMs: number; campaigns: CampaignView[]; orphans: OrphanView[] }
  >("adminBannerList")({ includeArchived: false });
  return res.data;
}

export async function saveBanner(
  payload: Record<string, unknown>
): Promise<{ id: string; state: string; updatedAt: number }> {
  const res = await callable<
    Record<string, unknown>,
    { id: string; state: string; updatedAt: number }
  >("adminBannerSave")(payload);
  return res.data;
}

export async function setBannerState(
  id: string,
  op: StateOp
): Promise<{ id: string; state: string; updatedAt?: number }> {
  const res = await callable<
    { id: string; op: StateOp },
    { id: string; state: string; updatedAt?: number }
  >("adminBannerSetState")({ id, op });
  return res.data;
}

/** كل الحملات غير المحذوفة بالترتيب الجديد. */
export async function reorderBanners(ids: string[]): Promise<{ count: number }> {
  const res = await callable<{ ids: string[] }, { count: number }>("adminBannerReorder")({ ids });
  return res.data;
}

/** معرّف حملة جديدة يُولَّد محلياً (بلا قراءة ولا كتابة)، لتُرفع صورها قبل أول حفظ. */
export function newBannerId(): string {
  return doc(collection(db, "bannerCampaigns")).id;
}
