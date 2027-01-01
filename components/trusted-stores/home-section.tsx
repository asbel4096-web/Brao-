"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { fetchHomeStores, homeWasEmpty } from "@/lib/trusted-stores/client";
import type { Activity, TrustedStore } from "@/lib/trusted-stores/core";
import { TrustedStoreCard } from "./card";

const SLOT = "w-64 shrink-0 snap-start sm:w-72";

/** `stores` null: still reading, its place is kept. */
export function TrustedStoresRow({ stores }: { stores: TrustedStore[] | null }) {
  if (stores && !stores.length) return null;
  return (
    <section aria-labelledby="trusted-stores-home" dir="rtl" className="container py-5 sm:py-8">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 id="trusted-stores-home" className="text-lg font-black text-slate-950 dark:text-white sm:text-2xl">المتاجر الموثوقة</h2>
          <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300 sm:text-sm">تصفح أفضل المعارض والمكاتب والمحلات المعتمدة لدى براتشو</p>
        </div>
        <Link href="/trusted-stores" className="inline-flex min-h-10 shrink-0 items-center gap-0.5 text-sm font-bold text-brand-700 hover:underline dark:text-brand-300">
          عرض الجميع <ChevronLeft size={16} aria-hidden="true" />
        </Link>
      </div>
      <div role={stores ? undefined : "status"} aria-label={stores ? undefined : "جارٍ التحميل"}
        className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 pt-1 sm:mx-0 sm:scroll-px-0 sm:gap-4 sm:px-0">
        {stores ? stores.map((s) => <TrustedStoreCard key={s.id} store={s} className={SLOT} />)
          : [0, 1, 2, 3].map((i) => <div key={i} className={SLOT}><div className="skeleton h-80 rounded-3xl" /></div>)}
      </div>
    </section>
  );
}

/** «المتاجر الموثوقة» on the home page. Nothing when there are none or they cannot be read. */
export function TrustedStoresHomeSection({ activities }: { activities: Activity[] }) {
  const [stores, setStores] = useState<TrustedStore[] | null>(null);
  const key = activities.join(",");
  useEffect(() => {
    let alive = true;
    fetchHomeStores(key ? (key.split(",") as Activity[]) : []).catch((e) => {
      console.error("[trusted-stores] home failed:", (e as { code?: string })?.code ?? "offline");
      return [];
    }).then((s) => alive && setStores(s));
    return () => void (alive = false);
  }, [key]);
  // Drawn in the browser only (home-page.tsx), so what it remembers can be read here.
  return !stores && homeWasEmpty(activities) ? null : <TrustedStoresRow stores={stores} />;
}
