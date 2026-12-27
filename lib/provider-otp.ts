/**
 * رمز الدخول بالهاتف عبر خادمنا ومزوّد الرسائل الليبي «رسالة» — نفس دوال التطبيق.
 * مفتاح التشغيل: featureFlags/otp_via_provider. مفتاح المزوّد والرمز لا يصلان للمتصفح.
 */
import { signInWithCustomToken } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { auth, db } from "@/lib/firebase";

const fns = () => getFunctions(auth.app, "us-central1");

/** يُقرأ لحظة الإرسال حتى لا يُستخدم مسار Firebase بالخطأ قبل اكتمال تحميل المفاتيح. */
export async function isProviderOtpEnabled(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, "featureFlags", "otp_via_provider"));
    return snap.data()?.enabled === true;
  } catch {
    return false;
  }
}

export async function sendProviderOtp(phone: string): Promise<void> {
  await httpsCallable(fns(), "sendLoginCode")({ phone, channel: "sms" });
}

/** يتحقّق الخادم من الرمز ويعيد رمز دخول للحساب صاحب الرقم (نفس uid). */
export async function signInWithProviderOtp(phone: string, code: string): Promise<void> {
  const r = await httpsCallable<{ phone: string; code: string }, { token: string }>(
    fns(),
    "verifyLoginCode"
  )({ phone, code });
  await signInWithCustomToken(auth, r.data.token);
}

/** يضيف الخادم الرقم إلى حساب المستخدم الحالي بعد التحقّق من الرمز (لا دخول ولا حساب جديد). */
export async function linkPhoneWithProviderOtp(phone: string, code: string): Promise<void> {
  await httpsCallable(fns(), "linkPhoneWithCode")({ phone, code });
  // الرقم أُضيف في الخادم؛ نحدّث الجلسة المحلية فقط، وفشل ذلك لا يلغي النجاح.
  try {
    await auth.currentUser?.reload();
    await auth.currentUser?.getIdToken(true);
  } catch {
    /* يتحدّث تلقائياً لاحقاً */
  }
}
