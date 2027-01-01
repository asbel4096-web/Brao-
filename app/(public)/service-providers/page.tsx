"use client";

/**
 * F09 — «دليل الورش والخدمات»: filters (service type, city), list or map, nearest first on request.
 */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, List, LocateFixed, Map as MapIcon, Star, Store } from "lucide-react";
import { Photo } from "@/components/listing-images/photo";
import { useAuth } from "@/contexts/AuthContext";
import { libyaCities } from "@/lib/categories";
import { categoriesLabel, distanceKm, PROVIDER_ACCOUNT_TYPES, SERVICE_CATEGORIES, sortProviders, type ServiceProvider } from "@/lib/service-providers/core";
import { watchDirectory } from "@/lib/service-providers/client";
import { ProvidersMap } from "@/components/service-providers/providers-map";

const COUNTRY = "LY"; // the website serves Libya

export default function ServiceDirectoryPage() {
  const { profile } = useAuth() as any;
  const router = useRouter();
  const [category, setCategory] = useState("");
  const [city, setCity] = useState("");
  const [view, setView] = useState<"list" | "map">("list");
  const [rows, setRows] = useState<ServiceProvider[] | null>(null);
  const [error, setError] = useState(false);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("category");
    if (c && SERVICE_CATEGORIES[c]) setCategory(c);
  }, []);

  useEffect(() => {
    setRows(null);
    setError(false);
    return watchDirectory(COUNTRY, { category, city }, setRows, () => setError(true));
  }, [category, city]);

  const locate = () =>
    navigator.geolocation?.getCurrentPosition(
      (p) => setMe({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setError(false),
      { timeout: 10000 },
    );

  const list = useMemo(() => (rows ? sortProviders(rows, me?.lat ?? null, me?.lng ?? null) : null), [rows, me]);
  const isProvider = PROVIDER_ACCOUNT_TYPES.includes(profile?.accountType);

  return (
    <section className="container max-w-4xl py-6 sm:py-8" dir="rtl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">دليل الورش والخدمات</h1>
          <p className="mt-1 text-sm text-slate-500">ورش وخدمات سيارات قريبة منك، مع التقييمات وطرق التواصل.</p>
        </div>
        {isProvider && (
          <Link href="/service-providers/edit" className="btn-primary inline-flex h-11 shrink-0 items-center gap-2 px-4 text-sm">
            <Store className="h-4 w-4" /> ملفي في الدليل
          </Link>
        )}
      </div>

      <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
        {Object.entries({ "": "الكل", ...SERVICE_CATEGORIES }).map(([k, label]) => (
          <button key={k || "all"} type="button" onClick={() => setCategory(k)}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-bold ${category === k ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 dark:border-slate-700"}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select value={city} onChange={(e) => setCity(e.target.value)} aria-label="المدينة"
          className="h-11 rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950">
          <option value="">كل المدن</option>
          {libyaCities.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <button type="button" onClick={locate} className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-bold dark:border-slate-700">
          <LocateFixed className="h-4 w-4" /> الأقرب إليّ
        </button>
        <div className="inline-flex rounded-xl border border-slate-200 p-1 dark:border-slate-700" role="tablist">
          {([["list", "قائمة", List], ["map", "خريطة", MapIcon]] as const).map(([k, label, Icon]) => (
            <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-bold ${view === k ? "bg-blue-600 text-white" : "text-slate-600 dark:text-slate-300"}`}>
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="mt-4 text-sm text-rose-600">تعذّر تحميل الدليل. حاول مجدداً.</p>}
      {!list ? (
        !error && <div className="skeleton mt-4 h-28 w-full rounded-3xl" />
      ) : list.length === 0 ? (
        <p className="mt-6 text-sm text-slate-500">لا يوجد مقدمو خدمة بهذه المواصفات حالياً.</p>
      ) : view === "map" ? (
        <div className="mt-4">
          <ProvidersMap
            className="h-[28rem] w-full overflow-hidden rounded-3xl"
            me={me}
            points={list.filter((p) => p.lat != null && p.lng != null).map((p) => ({ id: p.uid, lat: p.lat!, lng: p.lng!, label: p.name, verified: p.verified }))}
            onSelect={(id) => router.push(`/service-providers/${id}`)}
          />
          {list.some((p) => p.lat == null) && (
            <p className="mt-2 text-xs text-slate-500">بعض مقدمي الخدمة لم يحدّدوا موقعهم — تجدهم في القائمة.</p>
          )}
        </div>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {list.map((p) => {
            const km = distanceKm(p, me?.lat ?? null, me?.lng ?? null);
            return (
              <li key={p.uid}>
                <Link href={`/service-providers/${p.uid}`} className="flex gap-3 rounded-3xl border border-slate-200 p-4 hover:border-blue-300 dark:border-slate-800">
                  {p.logo ? <Photo src={p.logo} size={56} alt="" className="h-14 w-14 shrink-0 rounded-2xl object-cover" /> : <div className="h-14 w-14 shrink-0 rounded-2xl bg-slate-100 dark:bg-slate-800" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-black text-slate-900 dark:text-white">{p.name}</span>
                      {p.verified && <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-label="موثّق" />}
                    </div>
                    <p className="truncate text-xs text-slate-500">{categoriesLabel(p)}</p>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        {p.rating.count > 0 ? (<><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {p.rating.avg} ({p.rating.count})</>) : "لا تقييمات بعد"}
                      </span>
                      <span>{[p.city, km != null ? `${km < 10 ? km.toFixed(1) : Math.round(km)} كم` : ""].filter(Boolean).join(" · ")}</span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
