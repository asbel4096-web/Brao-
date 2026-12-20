"use client";

import { useEffect, useState } from "react";
import { AdminPageSkeleton } from "@/components/admin/ui/admin-loading";
import Link from "next/link";
import { ArrowRight, SearchX, TrendingUp, MapPin, Smartphone, Globe, Tag, Download } from "lucide-react";
import { auth } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { AdminPermissionGate } from "@/components/admin/ui/admin-permission-gate";
import { WINDOWS_DAYS, COUNTRY_CODES, toCsv, type InsightItem } from "@/lib/search-insights/core";

type Ranked = { name: string; count: number }[];

const arNum = (v: number) => (Number(v) || 0).toLocaleString("ar-LY");

interface Insight {
  query: string;
  count: number;
  lastAt: number;
  cities: string[];
  /** F03 */
  categories?: string[];
  countries?: string[];
  app?: number;
  web?: number;
}

function SearchInsightsPageContent() {
  const { loading: authLoading } = useAuth();
  // F03: نافذة زمنية وتصفية بالدولة.
  const [days, setDays] = useState<number>(30);
  const [country, setCountry] = useState("");
  const [items, setItems] = useState<Insight[] | null>(null);
  const [meta, setMeta] = useState({ total: 0, unique: 0, app: 0, web: 0, truncated: false });
  // F03: الاتجاه اليومي والطلب حسب المدينة/القسم/الشركة.
  const [daily, setDaily] = useState<{ day: string; count: number }[]>([]);
  const [demand, setDemand] = useState<{ cities: Ranked; categories: Ranked; brands: Ranked }>({ cities: [], categories: [], brands: [] });
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    setError("");
    (async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        const qs = new URLSearchParams({ days: String(days), ...(country ? { country } : {}) });
        const res = await fetch(`/api/admin/search-insights?${qs}`, {
          headers: { Authorization: `Bearer ${token || ""}` },
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false) {
          throw new Error(json?.error || "تعذّر التحميل");
        }
        if (!cancelled) {
          setItems(json.items || []);
          setMeta({
            total: json.totalZeroSearches || 0,
            unique: json.uniqueQueries || 0,
            app: json.bySource?.app || 0,
            web: json.bySource?.web || 0,
            truncated: !!json.truncated,
          });
          setDaily(json.daily || []);
          setDemand({ cities: json.topCities || [], categories: json.topCategories || [], brands: json.topBrands || [] });
        }
      } catch (e: any) {
        if (!cancelled) {
          setError(e?.message || "خطأ");
          setItems([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [days, country]);

  if (authLoading) {
    return (
      <AdminPageSkeleton variant="table" />
    );
  }
  // F03: الصلاحية تُفحص في AdminPermissionGate (analytics.view) وفي الـAPI؛ لا شرط isAdmin إضافي
  // (كان يحجب فريق التحليلات الذي يملك الصلاحية).

  const maxCount = items && items.length ? items[0].count : 1;
  const maxDay = Math.max(1, ...daily.map((d) => d.count));
  // F03: تصدير CSV يفتحه Excel (العبارات المجمّعة فقط — لا بيانات أفراد).
  const exportCsv = () => {
    if (!items?.length) return;
    const blob = new Blob([toCsv(items as InsightItem[])], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `zero-results-${days}d${country ? "-" + country : ""}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="space-y-5" dir="rtl">
      <div className="flex items-center gap-3">
        <Link
          href="/admin"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label="رجوع"
        >
          <ArrowRight size={20} />
        </Link>
        <div>
          <h1 className="flex items-center gap-2 text-xl font-black text-slate-900 dark:text-white sm:text-2xl">
            <SearchX size={22} className="text-action-500" />
            بحث بلا نتائج
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            ماذا يبحث عنه المستخدمون ولا يجدونه
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-brand-100 bg-brand-50/60 p-4 text-xs font-bold text-brand-800 dark:border-brand-900/40 dark:bg-brand-900/20 dark:text-brand-200">
        كل عملية هنا فرصة نمو: ماركة أو سيارة مطلوبة وغير متوفّرة — استقطب
        بائعيها أو وجّه إعلاناتك نحوها.
      </div>

      {/* F03: الفترة والدولة */}
      <div className="flex flex-wrap items-center gap-2">
        {WINDOWS_DAYS.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDays(d)}
            className={`rounded-full px-3 py-1.5 text-xs font-black ${days === d ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}
          >
            آخر {arNum(d)} يوماً
          </button>
        ))}
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          aria-label="الدولة"
        >
          <option value="">كل الدول</option>
          {COUNTRY_CODES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={exportCsv}
          disabled={!items?.length}
          className="ms-auto inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-black text-white disabled:opacity-40"
        >
          <Download size={14} /> تصدير CSV / Excel
        </button>
      </div>

      {items === null ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-bold text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-300">
          {error}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <SearchX size={40} className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
          <p className="text-base font-black text-slate-900 dark:text-white">
            لا توجد بيانات بعد
          </p>
          <p className="mt-1 text-sm text-slate-400">
            ستظهر هنا عمليات البحث التي لا تُرجع نتائج مع تراكم الاستخدام.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                <SearchX size={18} />
              </div>
              <div className="text-2xl font-black tabular-nums text-slate-900 dark:text-white">
                {arNum(meta.total)}
              </div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                بحث بلا نتائج (آخر فترة)
              </div>
            </div>
            <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-2xl bg-action-50 text-action-600 dark:bg-action-500/15 dark:text-action-300">
                <TrendingUp size={18} />
              </div>
              <div className="text-2xl font-black tabular-nums text-slate-900 dark:text-white">
                {arNum(meta.unique)}
              </div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                عبارة فريدة
              </div>
            </div>
            <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Smartphone size={18} />
              </div>
              <div className="text-2xl font-black tabular-nums text-slate-900 dark:text-white">{arNum(meta.app)}</div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">من التطبيق</div>
            </div>
            <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Globe size={18} />
              </div>
              <div className="text-2xl font-black tabular-nums text-slate-900 dark:text-white">{arNum(meta.web)}</div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">من الموقع</div>
            </div>
          </div>
          {meta.truncated && (
            <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
              عُرضت أحدث 5000 عملية بحث فقط في هذه الفترة — اختر فترة أقصر لدقة أعلى.
            </p>
          )}

          {daily.length > 1 && (
            <div className="rounded-3xl border border-slate-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="mb-3 text-xs font-black text-slate-700 dark:text-slate-200">اتجاه الطلب غير الملبّى يومياً</p>
              <div className="flex h-24 items-end gap-0.5" dir="ltr">
                {daily.map((d) => (
                  <div
                    key={d.day}
                    title={`${d.day}: ${d.count}`}
                    className="flex-1 rounded-t bg-rose-400/80 dark:bg-rose-500/70"
                    style={{ height: `${Math.max(4, (d.count / maxDay) * 100)}%` }}
                  />
                ))}
              </div>
              <div className="mt-1 flex justify-between text-[10px] text-slate-400" dir="ltr">
                <span>{daily[0].day}</span>
                <span>{daily[daily.length - 1].day}</span>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            {([
              ["المدن الأعلى طلباً", demand.cities],
              ["الأقسام التي تحتاج تجاراً", demand.categories],
              ["الشركات الأكثر طلباً", demand.brands],
            ] as [string, Ranked][]).map(([title, list]) => (
              <div key={title} className="rounded-3xl border border-slate-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="mb-2 text-xs font-black text-slate-700 dark:text-slate-200">{title}</p>
                {list.length === 0 ? (
                  <p className="text-[11px] text-slate-400">لا بيانات بعد</p>
                ) : (
                  <ul className="space-y-1">
                    {list.slice(0, 6).map((r) => (
                      <li key={r.name} className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                        <span className="truncate">{r.name}</span>
                        <span className="font-black tabular-nums">{arNum(r.count)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-2">
            {items.map((it, idx) => (
              <div
                key={it.query + idx}
                className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xs font-black text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-black text-slate-900 dark:text-white">
                    {it.query}
                  </p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-action-400 to-rose-500"
                      style={{ width: `${(it.count / maxCount) * 100}%` }}
                    />
                  </div>
                  {it.cities.length > 0 && (
                    <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                      <MapPin size={10} />
                      {it.cities.join("، ")}
                    </p>
                  )}
                  {(it.categories?.length || 0) > 0 && (
                    <p className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-400">
                      <Tag size={10} />
                      {it.categories!.join("، ")}
                    </p>
                  )}
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    تطبيق {arNum(it.app || 0)} · موقع {arNum(it.web || 0)}
                    {it.countries?.length ? ` · ${it.countries.join("، ")}` : ""}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-black tabular-nums text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                  {arNum(it.count)}×
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// W0 security: per-page permission (the admin layout only checks "is staff").
export default function SearchInsightsPage() {
  return (
    <AdminPermissionGate permission="analytics.view" label="رؤية تحليلات البحث">
      <SearchInsightsPageContent />
    </AdminPermissionGate>
  );
}
