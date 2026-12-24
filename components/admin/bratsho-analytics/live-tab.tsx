"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, Radio, UserRound, Users, type LucideIcon } from "lucide-react";
import { auth } from "@/lib/firebase";
import type { Live } from "@/lib/analytics/live";

const POLL_MS = 30_000;

const CATEGORY_LABELS: Record<string, string> = {
  listings: "الإعلانات", reels: "الريلز", search: "البحث",
  services: "الخدمات", account: "الحساب", session: "زيارة",
};
const EVENT_LABELS: Record<string, string> = {
  session_start: "بدأ زيارة", login: "تسجيل دخول", logout: "تسجيل خروج",
  user_registration: "تسجيل حساب جديد", listing_view: "مشاهدة إعلان", search_performed: "عملية بحث",
  ad_published: "نشر إعلان", chat_started: "بدء محادثة",
};
const PLATFORM_LABELS: Record<string, string> = { android: "أندرويد", ios: "آيفون", web: "الموقع" };

const CARDS: { key: keyof Omit<Live, "feed">; label: string; hint: string; Icon: LucideIcon }[] = [
  { key: "onlineUsers", label: "المتصلون الآن", hint: "أعضاء التطبيق أو الموقع مفتوح لديهم", Icon: Radio },
  { key: "activeSessions", label: "الجلسات النشطة", hint: "كل جهاز أو لسان جلسة", Icon: Activity },
  { key: "active5m", label: "نشطون خلال ٥ دقائق", hint: "أعضاء وزوار", Icon: Users },
  { key: "guestsActive5m", label: "زوار بلا حساب", hint: "خلال آخر ٥ دقائق", Icon: UserRound },
];

export function LiveTab() {
  const [data, setData] = useState<(Live & { at: number }) | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch("/api/admin/bratsho-analytics/live", {
        headers: { Authorization: `Bearer ${token ?? ""}` },
        cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error || "تعذّر تحميل البيانات");
      setData(body);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر تحميل البيانات");
    }
  }, []);

  useEffect(() => {
    let timer: number | undefined;
    const sync = () => {
      window.clearInterval(timer);
      if (document.visibilityState !== "visible") return;
      void load();
      timer = window.setInterval(() => void load(), POLL_MS);
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [load]);

  if (!data && !error) {
    return <div className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900" aria-label="جارٍ التحميل" />;
  }

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-300">
          <span>{error}{data ? " — الأرقام المعروضة قديمة" : ""}</span>
          <button type="button" onClick={() => void load()} className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-white">إعادة المحاولة</button>
        </div>
      )}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {CARDS.map(({ key, label, hint, Icon }) => (
              <div key={key} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <Icon className="h-5 w-5 text-[#1D4ED8] dark:text-blue-400" aria-hidden />
                <div className="mt-3 text-3xl font-extrabold tabular-nums text-slate-950 dark:text-white">{data[key].toLocaleString("en-US")}</div>
                <div className="mt-1 text-sm font-bold text-slate-800 dark:text-slate-200">{label}</div>
                <div className="text-xs text-slate-500">{hint}</div>
              </div>
            ))}
          </div>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-extrabold text-slate-950 dark:text-white">آخر النشاط</h2>
            {data.feed.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">لا يوجد نشاط مسجَّل بعد.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                {data.feed.map((item, i) => (
                  <li key={`${item.atMs}-${i}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="font-bold text-slate-800 dark:text-slate-200">{EVENT_LABELS[item.name] ?? CATEGORY_LABELS[item.category] ?? item.name}</span>
                    <span className="text-xs text-slate-500">
                      {PLATFORM_LABELS[item.platform] ?? item.platform} · {new Date(item.atMs).toLocaleTimeString("ar-LY", { timeZone: "Africa/Tripoli", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className="text-xs text-slate-500">
            آخر تحديث {new Date(data.at).toLocaleTimeString("ar-LY", { timeZone: "Africa/Tripoli" })} — يتجدّد كل ٣٠ ثانية.
          </p>
        </>
      )}
    </div>
  );
}
