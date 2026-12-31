"use client";

import { useEffect, useState } from "react";
import { CLARITY_PROJECT_ID, onConsent, privacySignal, readConsent, writeConsent } from "@/lib/clarity/consent";

/** تغيير القرار في أي وقت، من صفحة الخصوصية (متاحة بلا حساب). */
export function ConsentSetting() {
  const [granted, setGranted] = useState<boolean | null>(null);
  useEffect(() => {
    const sync = () => setGranted(readConsent() === "granted");
    sync();
    return onConsent(sync);
  }, []);

  if (!CLARITY_PROJECT_ID || granted === null) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
      <p className="text-sm font-bold" role="status">
        تسجيل التصفح على هذا المتصفح: {granted ? "مسموح" : "متوقف"}
      </p>
      <button
        type="button"
        disabled={privacySignal()}
        onClick={() => writeConsent(granted ? "denied" : "granted")}
        className="h-11 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white disabled:opacity-60"
      >
        {granted ? "أوقف التسجيل" : "اسمح بالتسجيل"}
      </button>
    </div>
  );
}
