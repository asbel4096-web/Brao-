/** رسالة خطأ مفهومة: رسالة الخادم العربية إن وُجدت. */
export function callableErrorText(e: unknown): string {
  const msg = String((e as { message?: string })?.message || "");
  // تُحذف بادئة لاتينية مثل «FirebaseError: » فقط، فيبقى النص العربي الذي فيه نقطتان (https://) كاملاً.
  if (/[؀-ۿ]/.test(msg)) return msg.replace(/^[A-Za-z0-9 .-]+:\s+/, "");
  const code = String((e as { code?: string })?.code || "");
  if (code.includes("permission-denied")) return "صلاحية إدارية مطلوبة";
  if (code.includes("unauthenticated")) return "يجب تسجيل الدخول";
  if (/network|unavailable|deadline/i.test(code + msg)) return "تحقّق من الاتصال بالإنترنت ثم أعد المحاولة.";
  return "تعذّر تنفيذ الطلب. تحقّق من اتصالك وحاول مجدداً.";
}
