/**
 * رسائل أخطاء رمز الدخول عبر خادمنا (sendLoginCode / verifyLoginCode → رسالة SMS).
 * الخادم يعيد رسالة عربية دقيقة لكل حالة؛ أمّا أعطال الاتصال فتصل من حزمة Firebase
 * بنص إنجليزي تقني («internal»)، فنستبدلها برسالة مفهومة.
 */
const NETWORK_MESSAGE = "تعذّر الاتصال بالخادم. تحقّق من الإنترنت ثم حاول مجدداً.";

export function providerOtpErrorMessage(err: unknown): string {
  const msg = String((err as { message?: unknown } | null)?.message ?? "");
  return /[\u0600-\u06FF]/.test(msg) ? msg : NETWORK_MESSAGE;
}
