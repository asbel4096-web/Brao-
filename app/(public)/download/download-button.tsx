"use client";

import { useEffect, useState } from "react";
import { Download, Sparkles } from "lucide-react";

const STORAGE_KEY = "bratsho-apk-version";

/** زر التحميل + تنبيه لمن سبق أن حمّل إصداراً أقدم من هذا المتصفح. */
export function DownloadButton({ versionCode, versionName }: { versionCode: number; versionName: string }) {
  const [hasNewer, setHasNewer] = useState(false);

  useEffect(() => {
    try {
      const last = Number(localStorage.getItem(STORAGE_KEY));
      setHasNewer(last > 0 && last < versionCode);
    } catch {
      // التخزين محجوب: نتخطّى التنبيه فقط.
    }
  }, [versionCode]);

  const remember = () => {
    try {
      localStorage.setItem(STORAGE_KEY, String(versionCode));
      setHasNewer(false);
    } catch {
      /* لا شيء */
    }
  };

  return (
    <div className="space-y-3">
      {hasNewer && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-bold text-brand-800"
        >
          <Sparkles className="h-5 w-5 shrink-0" aria-hidden />
          يتوفر إصدار جديد ({versionName}). حمّله وثبّته فوق النسخة الحالية دون حذفها.
        </p>
      )}
      <a
        href="/download/apk"
        onClick={remember}
        className="flex w-full items-center justify-center gap-3 rounded-2xl bg-white px-6 py-4 text-lg font-extrabold text-ink shadow-xl transition hover:bg-brand-50 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-white sm:inline-flex sm:w-auto"
      >
        <Download className="h-6 w-6" aria-hidden />
        تحميل التطبيق APK
      </a>
    </div>
  );
}
