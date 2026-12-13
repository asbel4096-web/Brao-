"use client";

import { useEffect, useState } from "react";
import { androidIntentUrl } from "@/lib/reels/watch";

/**
 * «افتح في التطبيق»: يظهر على أندرويد فقط. عند فشل فتح التطبيق يعود المتصفح
 * إلى الصفحة نفسها مع ?app=missing فتظهر رسالة أن التطبيق غير مثبت.
 * الكشف كله داخل useEffect واحد (لا useSearchParams) ليبقى العرض على الخادم آمناً.
 */
export function OpenInAppButton({ reelId }: { reelId: string }) {
  const [intentUrl, setIntentUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (/Android/i.test(window.navigator.userAgent)) {
      const pageUrl = window.location.origin + window.location.pathname;
      setIntentUrl(androidIntentUrl(reelId, pageUrl));
    }
    setMissing(new URLSearchParams(window.location.search).get("app") === "missing");
  }, [reelId]);

  return (
    <div className="space-y-2">
      {missing && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
          تطبيق براتشو كار غير مثبت على هذا الجهاز
        </p>
      )}
      {intentUrl && (
        <a
          href={intentUrl}
          className="inline-flex w-full items-center justify-center rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700"
        >
          افتح في التطبيق
        </a>
      )}
    </div>
  );
}
