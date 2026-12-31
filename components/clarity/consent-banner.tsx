"use client";

import Link from "next/link";
import { writeConsent } from "@/lib/clarity/consent";

const button = "h-11 flex-1 rounded-xl px-4 text-sm font-bold sm:flex-none";

/** ثابت فوق شريط التنقل فلا يحرّك المحتوى. القبول والرفض متساويان. */
export function ConsentBanner() {
  return (
    <section
      dir="rtl"
      aria-label="الموافقة على تحليل الاستخدام"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] z-40 mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900 md:bottom-4"
    >
      <p className="text-sm leading-6 text-slate-700 dark:text-slate-200">
        هل تسمح لنا بتسجيل طريقة تصفحك (النقر والتمرير) لتحسين الموقع؟ نستخدم Microsoft Clarity، مع إخفاء
        النصوص وأرقام الهواتف وما تكتبه، ولا نسجّل الرسائل ولا المحفظة.{" "}
        <Link href="/privacy" className="font-bold text-brand-700 underline dark:text-brand-300">التفاصيل</Link>
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => writeConsent("granted")} className={`${button} bg-brand-700 text-white`}>أوافق</button>
        <button type="button" onClick={() => writeConsent("denied")} className={`${button} bg-slate-700 text-white`}>لا أوافق</button>
      </div>
    </section>
  );
}
