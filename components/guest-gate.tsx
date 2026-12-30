"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { isGuestAllowed } from "@/lib/guest-access";

/**
 * GuestGate — بوّابة الزوّار.
 *
 * الزائر (غير المسجَّل) يقرأ الصفحات العامة فقط: الرئيسية والإعلانات المعتمدة والمعارض والأدلة
 * والصفحات القانونية. القائمة في lib/guest-access.ts. أي صفحة أخرى (محفظة، رسائل، إضافة إعلان...)
 * تحوّله إلى تسجيل الدخول مع حفظ الوجهة في ?redirect. رقم البائع والدردشة والمفضلة تحتاج دخولاً.
 *
 * ملاحظة: البوّابة عميل-side لأن حالة Firebase Auth تُقرأ في المتصفح.
 * المستخدم المسجَّل يمرّ في كل الصفحات بشكل طبيعي.
 */

function Spinner() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div
        className="h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent"
        aria-label="جارٍ التحميل"
      />
    </div>
  );
}

export function GuestGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const { user, loading } = useAuth();
  const router = useRouter();

  const allowed = isGuestAllowed(pathname);

  useEffect(() => {
    // حوّل الزائر بعيداً عن الصفحات المحمية بعد اكتمال فحص الحالة فقط.
    if (!allowed && !loading && !user) {
      const target = `/login?redirect=${encodeURIComponent(pathname)}`;
      router.replace(target);
    }
  }, [allowed, loading, user, pathname, router]);

  // الصفحات المسموحة (الرئيسية/الدخول/القانونية) تُعرض دائماً.
  if (allowed) return <>{children}</>;

  // صفحة محمية: ننتظر فحص الحالة، ثم نعرض المحتوى للمسجَّل أو مؤشّر تحويل للزائر.
  if (loading || !user) return <Spinner />;

  return <>{children}</>;
}
