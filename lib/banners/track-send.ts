import { getFunctions, httpsCallable } from "firebase/functions";
import { auth } from "@/lib/firebase";
import { isStaffClaim } from "./track-client";

/** يرسل دفعة عدّ إلى الدالة bannerTrack (B7). يرمي عند الفشل، فيُبقي الطابور أحداثه. */
export async function sendBannerTrack(payload: unknown): Promise<void> {
  await httpsCallable(getFunctions(auth.app, "us-central1"), "bannerTrack")(payload);
}

/**
 * حساب موظف؟ (B12: الـClaim role في رمز الدخول ضمن STAFF_ROLES). ينتظر استعادة جلسة الدخول
 * أولاً، والزائر بلا حساب ليس موظفاً. يرمي ما دام الدور غير معروف (تعذّر قراءة الرمز)،
 * فتبقى الأحداث في الطابور ولا تُرسل.
 */
export async function viewerIsStaff(): Promise<boolean> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return false;
  const { claims } = await user.getIdTokenResult();
  return isStaffClaim(claims.role);
}
