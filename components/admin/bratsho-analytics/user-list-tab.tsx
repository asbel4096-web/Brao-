"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Globe, Search, Smartphone } from "lucide-react";
import { auth } from "@/lib/firebase";
import type { Activity, Place, Seen, UserListPage } from "@/lib/analytics/user-activity";
import { cardClass, num } from "./use-report";

const POLL_MS = 30_000;
const PLACE_LABELS: [Place, string][] = [
  ["all", "الكل"], ["app", "يستعمل التطبيق"], ["web", "يستعمل الموقع"], ["app_only", "التطبيق فقط"],
  ["web_only", "الموقع فقط"], ["both", "الاثنان معاً"], ["unknown", "غير معروف"],
];
const ACTIVITY_LABELS: [Activity, string][] = [
  ["any", "أي وقت"], ["online", "متصل الآن"], ["today", "نشط اليوم"], ["7d", "آخر ٧ أيام"],
  ["30d", "آخر ٣٠ يوماً"], ["inactive", "غير نشط"],
];
const PLATFORM_LABELS: Record<string, string> = { android: "أندرويد", ios: "آيفون" };

const relative = new Intl.RelativeTimeFormat("ar", { numeric: "auto" });
function ago(ms: number, now: number): string {
  const minutes = Math.round((now - ms) / 60_000);
  if (minutes < 1) return "قبل لحظات";
  if (minutes < 60) return relative.format(-minutes, "minute");
  if (minutes < 24 * 60) return relative.format(-Math.round(minutes / 60), "hour");
  if (minutes < 30 * 24 * 60) return relative.format(-Math.round(minutes / 1440), "day");
  return new Date(ms).toLocaleDateString("ar-LY", { timeZone: "Africa/Tripoli", year: "numeric", month: "short", day: "numeric" });
}

function SeenCell({ seen, now }: { seen: Seen | null; now: number }) {
  if (!seen) return <span className="text-xs text-slate-500">لا نشاط مسجَّل</span>;
  const platform = PLATFORM_LABELS[seen.platform];
  return (
    <span className="block leading-tight">
      {seen.online ? (
        <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden />متصل الآن
        </span>
      ) : (
        <span className="text-sm font-bold text-slate-700 dark:text-slate-300">{ago(seen.lastMs, now)}</span>
      )}
      {platform && <span className="block text-xs text-slate-500">{platform}</span>}
    </span>
  );
}

function Chips<T extends string>({ label, options, counts, value, onChange }: {
  label: string; options: [T, string][]; counts?: Record<T, number>; value: T; onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map(([id, name]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`h-10 rounded-xl px-3 text-sm font-bold ${value === id
            ? "bg-[#1D4ED8] text-white"
            : "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"}`}
        >
          {name}
          {counts && <span className="ms-1.5 tabular-nums opacity-75">{num(counts[id])}</span>}
        </button>
      ))}
    </div>
  );
}

export function UserListTab() {
  const [place, setPlace] = useState<Place>("all");
  const [activity, setActivity] = useState<Activity>("any");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<(UserListPage & { at: number; capped: boolean }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => { setQ(typed.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [typed]);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const token = await auth.currentUser?.getIdToken();
      const query = new URLSearchParams({ place, activity, q, page: String(page) });
      const response = await fetch(`/api/admin/bratsho-analytics/user-list?${query}`, {
        headers: { Authorization: `Bearer ${token ?? ""}` },
        cache: "no-store",
        signal,
      });
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error || "تعذّر تحميل البيانات");
      if (signal?.aborted) return;
      setData(body);
      setError(null);
    } catch (e) {
      if (signal?.aborted) return;
      // أسماء فلتر سابق تحت اختيار جديد مضلِّلة.
      setData(null);
      setError(e instanceof Error ? e.message : "تعذّر تحميل البيانات");
    }
    setLoading(false);
  }, [place, activity, q, page]);

  useEffect(() => {
    const abort = new AbortController();
    let timer: number | undefined;
    const sync = () => {
      window.clearInterval(timer);
      if (document.visibilityState !== "visible") return;
      void load(abort.signal);
      timer = window.setInterval(() => void load(abort.signal), POLL_MS);
    };
    setLoading(true);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      abort.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Chips label="المكان" options={PLACE_LABELS} counts={data?.places} value={place} onChange={(v) => { setPlace(v); setPage(1); }} />
        <Chips label="النشاط" options={ACTIVITY_LABELS} counts={data?.activities} value={activity} onChange={(v) => { setActivity(v); setPage(1); }} />
        <div className="relative">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden />
          <input
            type="search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            aria-label="بحث بالاسم"
            placeholder="بحث بالاسم"
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-3 pr-10 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-300">
          <span>{error}</span>
          <button type="button" onClick={() => { setLoading(true); void load(); }} className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-white">إعادة المحاولة</button>
        </div>
      )}
      {!data && loading && <div className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900" aria-label="جارٍ التحميل" />}

      {data && (
        <section aria-busy={loading} className={`${cardClass} ${loading ? "opacity-60" : ""}`}>
          {data.rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">لا يوجد مستخدمون بهذا الاختيار.</p>
          ) : (
            <table className="w-full table-fixed text-right">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th scope="col" className="w-[44%] pb-2 font-bold">المستخدم</th>
                  <th scope="col" className="pb-2 font-bold"><span className="inline-flex items-center gap-1"><Smartphone className="h-3.5 w-3.5" aria-hidden />التطبيق</span></th>
                  <th scope="col" className="pb-2 font-bold"><span className="inline-flex items-center gap-1"><Globe className="h-3.5 w-3.5" aria-hidden />الموقع</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.rows.map((u) => (
                  <tr key={u.uid}>
                    <th scope="row" className="py-2.5 pe-2 font-normal">
                      <Link href={`/admin/users/${u.uid}`} className="flex min-w-0 items-center gap-2.5 hover:underline">
                        <span className="relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#1D4ED8] text-sm font-extrabold text-white">
                          <span aria-hidden>{u.name.charAt(0)}</span>
                          {u.photo && (
                            // eslint-disable-next-line @next/next/no-img-element -- صور من نطاقات لا يقبلها next/image
                            <img src={u.photo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true; }} className="absolute inset-0 h-full w-full object-cover" />
                          )}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold text-slate-900 dark:text-white">{u.name}</span>
                          {!u.app && !u.web && (
                            <span className="block text-xs text-slate-500">{u.lastSeenMs ? `آخر ظهور ${ago(u.lastSeenMs, data.at)}` : "لم يظهر بعد"}</span>
                          )}
                        </span>
                      </Link>
                    </th>
                    <td className="py-2.5"><SeenCell seen={u.app} now={data.at} /></td>
                    <td className="py-2.5"><SeenCell seen={u.web} now={data.at} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {data.pages > 1 && (
            <nav aria-label="الصفحات" className="mt-3 flex items-center justify-center gap-3 text-sm font-bold">
              <button type="button" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)} className="h-10 rounded-xl border border-slate-200 px-4 disabled:opacity-40 dark:border-slate-700">السابق</button>
              <span className="tabular-nums">{num(data.page)} من {num(data.pages)}</span>
              <button type="button" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)} className="h-10 rounded-xl border border-slate-200 px-4 disabled:opacity-40 dark:border-slate-700">التالي</button>
            </nav>
          )}
        </section>
      )}
      <p className="text-xs leading-relaxed text-slate-500">
        {data?.capped && "العدد كبير، فالقائمة لا تشمل كل المستخدمين. "}
        بدأ التسجيل يوم 24 ديسمبر 2026، والنسخ القديمة من التطبيق لا تُسجَّل؛ «غير معروف» من لا نشاط مسجَّلاً له. حسابات الإدارة والزوار بلا حساب غير معروضين.
      </p>
    </div>
  );
}
