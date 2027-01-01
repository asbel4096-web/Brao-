"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { auth } from "@/lib/firebase";

export const cardClass = "rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900";
export const fieldClass =
  "h-11 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-white";

export const num = (n: number) => n.toLocaleString("en-US");

/** «12.4 MB» — معزول الاتجاه كي لا ينقلب داخل النص العربي. */
export function Size({ bytes }: { bytes: number }) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let n = bytes, i = 0;
  while (n >= 1024 && i < units.length - 1) (n /= 1024), i++;
  return <bdi dir="ltr" className="whitespace-nowrap tabular-nums">{`${n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)} ${units[i]}`}</bdi>;
}

const when = new Intl.DateTimeFormat("ar-LY-u-nu-latn", { timeZone: "Africa/Tripoli", dateStyle: "medium", timeStyle: "short" });
const day = new Intl.DateTimeFormat("ar-LY-u-nu-latn", { timeZone: "Africa/Tripoli", dateStyle: "medium" });
export const dateTime = (ms: number) => when.format(ms);
export const dateOnly = (ms: number) => day.format(ms);

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** طلب من مسارات الإدارة؛ يرمي رسالة الخادم. */
export async function api<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const token = await auth.currentUser?.getIdToken();
  let res: Response;
  try {
    res = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token ?? ""}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
      signal,
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError("تعذّر الاتصال. تحقّق من الإنترنت.", 0);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) throw new ApiError(json.error || "تعذّر التحميل. حاول مرة أخرى.", res.status);
  return json as T;
}

/** يحمّل `path`؛ الرد القديم لا يظهر تحت اختيار جديد. */
export function useLoad<T>(path: string) {
  const [state, setState] = useState<{ path: string; data?: T; error?: string } | null>(null);
  const running = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    running.current?.abort();
    const abort = (running.current = new AbortController());
    try {
      const data = await api<T>(path, undefined, abort.signal);
      if (!abort.signal.aborted) setState({ path, data });
    } catch (e) {
      if (!abort.signal.aborted) setState({ path, error: (e as Error).message });
    }
  }, [path]);
  useEffect(() => {
    void load();
    return () => running.current?.abort();
  }, [load]);
  const now = state?.path === path ? state : null;
  return { data: now?.data, error: now?.error, loading: !now, reload: load };
}

export const Skeleton = ({ className = "h-64" }: { className?: string }) => (
  <div aria-busy="true" aria-label="جارٍ التحميل" className={`animate-pulse rounded-3xl bg-slate-200 dark:bg-slate-800 ${className}`} />
);

export function Notice({ children, retry }: { children: ReactNode; retry?: () => void }) {
  return (
    <div role={retry ? "alert" : undefined} className={`${cardClass} p-8 text-center text-sm font-bold text-slate-600 dark:text-slate-300`}>
      <p className="leading-7">{children}</p>
      {retry && <button type="button" onClick={retry} className="btn-secondary mt-4">إعادة المحاولة</button>}
    </div>
  );
}

/** شريط فوق شريط التنقل في الجوال. القالب يمنع sticky، فهو ثابت على الشاشة ويظهر عند الحاجة فقط. */
export const ActionBar = ({ children }: { children: ReactNode }) => (
  <>
    <div aria-hidden className="h-20" />
    <div className={`${cardClass} fixed inset-x-3 bottom-24 z-30 mx-auto flex max-w-xl flex-wrap items-center gap-2 p-3 shadow-2xl lg:bottom-4`}>{children}</div>
  </>
);

export function Pages({ page, pages, go }: { page: number; pages: number; go: (page: number) => void }) {
  if (pages < 2) return null;
  return (
    <nav aria-label="الصفحات" className="flex items-center justify-center gap-3">
      <button type="button" disabled={page === 0} onClick={() => go(page - 1)} className="btn-secondary min-h-[44px]">السابق</button>
      <span className="text-sm font-bold tabular-nums text-slate-600 dark:text-slate-300">{num(page + 1)} من {num(pages)}</span>
      <button type="button" disabled={page >= pages - 1} onClick={() => go(page + 1)} className="btn-secondary min-h-[44px]">التالي</button>
    </nav>
  );
}
