"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Wrench } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useRead } from "@/hooks/electronics/use-electronics";
import { usePartsOpen } from "@/hooks/parts-stores/use-parts";
import { useTrustedStores } from "@/hooks/use-trusted-stores";
import { readShop } from "@/lib/parts-stores/client";
import { ACTIVITIES, ACTIVITY_IDS, dashboardPath, type Activity, type TrustedStore } from "@/lib/trusted-stores/core";
import { watchMyStores } from "@/lib/trusted-stores/staff-client";
import { ACTIVITY_ICONS } from "./card";

const STATUS: Record<string, [string, string]> = {
  pending: ["قيد المراجعة", "bg-amber-500"],
  verified: ["موثّق", "bg-emerald-500"],
  rejected: ["مرفوض", "bg-rose-500"],
  suspended: ["موقوف", "bg-rose-500"],
};
const DESK: Record<Activity, string> = { cars: "إعلاناتي", real_estate: "إعلاناتي العقارية", electronics: "متجر الإلكترونيات", parts: "إدارة المحل" };

/** «أنشطتي التجارية»: every activity of the account with its status and the way to its own desk. Nothing without one. */
export function MyActivities() {
  const uid = useAuth().user?.uid;
  const { open } = useTrustedStores();
  const [stores, setStores] = useState<TrustedStore[]>([]);
  useEffect(() => {
    setStores([]);
    return uid && open ? watchMyStores(uid, setStores) : undefined;
  }, [uid, open]);
  return uid ? <WithParts uid={uid} stores={open ? stores : []} /> : null;
}

/** An account without a parts shop can open one here, while that section is open to it. */
function WithParts({ uid, stores }: { uid: string; stores: TrustedStore[] }) {
  const parts = usePartsOpen() === true && !stores.some((s) => s.activity === "parts");
  const shop = useRead(parts ? `parts shop of ${uid}` : null, () => readShop(uid));
  const link = parts && !shop.loading && !shop.failed ? (shop.value ? DESK.parts : "افتح محل قطع غيار") : null;
  return stores.length || link ? <ActivitiesCard stores={stores} partsLink={link} /> : null;
}

export function ActivitiesCard({ stores, partsLink = null }: { stores: TrustedStore[]; partsLink?: string | null }) {
  const mine = [...stores].sort((a, b) => ACTIVITY_IDS.indexOf(a.activity) - ACTIVITY_IDS.indexOf(b.activity));
  return (
    <section aria-labelledby="my-activities" className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <h2 id="my-activities" className="text-sm font-black text-slate-950 dark:text-white">أنشطتي التجارية</h2>
      <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">
        {mine.map((s) => {
          const Icon = ACTIVITY_ICONS[s.activity];
          const [label, dot] = STATUS[s.status];
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
              <Icon size={20} aria-hidden="true" className="shrink-0 text-brand-700 dark:text-brand-300" />
              <div className="min-w-0 flex-1 basis-40">
                <bdi className="block break-words text-sm font-black text-slate-900 dark:text-white">{s.name}</bdi>
                <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-600 dark:text-slate-300">
                  {ACTIVITIES[s.activity].label}
                  <span className="inline-flex items-center gap-1.5 font-bold"><span aria-hidden="true" className={`h-2 w-2 rounded-full ${dot}`} />{label}</span>
                </p>
                {s.incomplete && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">أكمل بطاقة مكتبك ليظهر في الرئيسية</p>}
              </div>
              <Link href={dashboardPath(s.activity)} className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-800 transition hover:border-brand-300 dark:border-slate-700 dark:text-slate-100">{DESK[s.activity]}</Link>
            </li>
          );
        })}
      </ul>
      {partsLink && (
        <Link href={dashboardPath("parts")} className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-brand-700 hover:underline dark:text-brand-300"><Wrench size={18} aria-hidden="true" /> {partsLink}</Link>
      )}
    </section>
  );
}
