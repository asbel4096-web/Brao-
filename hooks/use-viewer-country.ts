"use client";

import { useEffect, useState } from "react";
import { DEFAULT_MARKET } from "@/lib/banners/banner-model";

/**
 * دولة الزائر للبانرات (B3): من /api/geo مرة في الجلسة، محفوظة في sessionStorage.
 *  - display: للعرض؛ غير المعروفة = ليبيا (DEFAULT_MARKET).
 *  - stats: للإحصائيات؛ null إن لم تُعرف (يسجّلها الخادم XX).
 * أول رندر (والخادم) دائماً null → ليبيا، ثم تُحدَّث بعد الـhydration.
 */

const STORAGE_KEY = "bratsho:viewer-country:v1";

const codeOf = (v: unknown): string | null =>
  typeof v === "string" && /^[A-Z]{2}$/.test(v) && v !== "XX" ? v : null;

/** undefined = لم تُحفظ بعد (أو التخزين غير متاح). */
function readStored(): string | null | undefined {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (raw === null) return undefined;
    return codeOf((JSON.parse(raw) as { country?: unknown } | null)?.country);
  } catch {
    return undefined;
  }
}

function store(country: string | null): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ country }));
  } catch {
    /* sessionStorage ممتلئ أو معطّل */
  }
}

/** طلب واحد لكل تحميل صفحة مهما تعدّد المستخدمون؛ الفشل لا يُحفظ فيُعاد لاحقاً. */
let pending: Promise<string | null> | null = null;

function fetchCountry(): Promise<string | null> {
  pending ??= fetch("/api/geo", { cache: "no-store" })
    .then((res) => (res.ok ? (res.json() as Promise<{ country?: unknown }>) : Promise.reject(new Error("geo"))))
    .then((body) => {
      const country = codeOf(body?.country);
      store(country);
      return country;
    })
    .catch(() => {
      pending = null;
      return null;
    });
  return pending;
}

export function useViewerCountry(): { display: string; stats: string | null } {
  const [stats, setStats] = useState<string | null>(null);

  useEffect(() => {
    const stored = readStored();
    if (stored !== undefined) {
      setStats(stored);
      return;
    }
    let cancelled = false;
    void fetchCountry().then((country) => {
      if (!cancelled) setStats(country);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return { display: stats ?? DEFAULT_MARKET, stats };
}
