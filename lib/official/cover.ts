import { getFunctions, httpsCallable } from "firebase/functions";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { auth, storage } from "@/lib/firebase";

/**
 * 2026-11-21: إدارة غلاف الحساب الرسمي من لوحة الموقع — نفس مسار التطبيق:
 *  1. الأدمن يرفع الغلاف المقصوص (JPEG 1600×800) إلى مساره المسموح أصلاً users/{uid}/cover_stage_*.jpg
 *     (قواعد Storage بلا تغيير).
 *  2. الدالة officialUpdateProfile (المدير العام/الأدمن فقط، تُسجَّل في adminLogs) تنسخه إلى
 *     users/bratsho_official/cover_* وتكتب coverURL، وتحذف الغلاف السابق والملف المؤقت.
 *  removeCover: يحذف coverURL فيعود التصميم الافتراضي في التطبيق والموقع.
 */
export { OFFICIAL_UID } from "./constants";

type UpdateInput = { coverUrl?: string; removeCover?: boolean };
type UpdateResult = { ok: boolean; coverURL: string | null; coverRemoved: boolean };

function callUpdate(input: UpdateInput) {
  return httpsCallable<UpdateInput, UpdateResult>(
    getFunctions(auth.app, "us-central1"),
    "officialUpdateProfile"
  )(input);
}

export async function uploadStagedCover(uid: string, blob: Blob): Promise<string> {
  const r = ref(storage, `users/${uid}/cover_stage_${Date.now()}.jpg`);
  await uploadBytes(r, blob, { contentType: "image/jpeg" });
  return getDownloadURL(r);
}

export async function publishOfficialCover(uid: string, blob: Blob): Promise<UpdateResult> {
  const url = await uploadStagedCover(uid, blob);
  return (await callUpdate({ coverUrl: url })).data;
}

export async function removeOfficialCover(): Promise<UpdateResult> {
  return (await callUpdate({ removeCover: true })).data;
}

export { callableErrorText as coverErrorText } from "@/lib/callable-error";
