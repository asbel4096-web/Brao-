"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { auth } from "@/lib/firebase";

const libyaDay = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Africa/Tripoli" });
const PRESETS = [
  { days: 1, label: "اليوم" },
  { days: 7, label: "٧ أيام" },
  { days: 30, label: "٣٠ يوماً" },
  { days: 90, label: "٩٠ يوماً" },
];
const countryName = (code: string) => {
  try {
    return new Intl.DisplayNames(["ar"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
};

export const cardClass = "rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900";
export const num = (n: number) => n.toLocaleString("en-US");
export const percent = (n: number | null) => (n === null ? "—" : `${(n * 100).toFixed(1)}%`);

/** يحمّل تقريراً ويعرض شريط المدى والدولة وحالات التحميل والخطأ. */
export function Report<T extends object>({ name, withCountry = true, children }: {
  name: "listings" | "services" | "users";
  withCountry?: boolean;
  children: (data: T) => ReactNode;
}) {
  const [days, setDays] = useState(7);
  const [country, setCountry] = useState("");
  const [data, setData] = useState<(T & { at: number; countries?: string[] }) | null>(null);
  const [countries, setCountries] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const now = Date.now();
      const query = new URLSearchParams({ from: libyaDay(now - (days - 1) * 86_400_000), to: libyaDay(now) });
      if (country) query.set("country", country);
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch(`/api/admin/bratsho-analytics/${name}?${query}`, {
        headers: { Authorization: `Bearer ${token ?? ""}` },
        cache: "no-store",
        signal,
      });
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error || "تعذّر تحميل البيانات");
      if (signal?.aborted) return;
      setData(body);
      setCountries((known) => [...new Set([...known, ...(body.countries ?? [])])].sort());
      setError(null);
    } catch (e) {
      if (signal?.aborted) return;
      // أرقام مدى سابق تحت اختيار جديد مضلِّلة.
      setData(null);
      setError(e instanceof Error ? e.message : "تعذّر تحميل البيانات");
    }
    setLoading(false);
  }, [name, days, country]);

  useEffect(() => {
    const abort = new AbortController();
    void load(abort.signal);
    return () => abort.abort();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="المدى" className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.days}
              type="button"
              aria-pressed={days === p.days}
              onClick={() => setDays(p.days)}
              className={`h-10 rounded-xl px-3 text-sm font-bold ${days === p.days
                ? "bg-[#1D4ED8] text-white"
                : "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {withCountry && (
          <select
            aria-label="الدولة"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="">كل الدول</option>
            {countries.map((c) => <option key={c} value={c}>{countryName(c)}</option>)}
          </select>
        )}
      </div>
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-300">
          <span>{error}</span>
          <button type="button" onClick={() => void load()} className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-white">إعادة المحاولة</button>
        </div>
      )}
      {!data && loading && <div className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900" aria-label="جارٍ التحميل" />}
      {data && (
        <div aria-busy={loading} className={`space-y-4 ${loading ? "opacity-60" : ""}`}>
          {children(data)}
          <p className="text-xs text-slate-500">تُجمَع الأرقام كل ساعة، والأيام بتوقيت ليبيا. حسابات الإدارة غير محسوبة.</p>
        </div>
      )}
    </div>
  );
}
