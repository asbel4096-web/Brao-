"use client";

import { Tajawal } from "next/font/google";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { LiveTab } from "@/components/admin/bratsho-analytics/live-tab";

const tajawal = Tajawal({ subsets: ["arabic", "latin"], weight: ["400", "500", "700", "800"], display: "swap" });

export default function BratshoAnalyticsPage() {
  const { can } = useAdminRole();

  if (!can("analytics.view")) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-bold text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-300">
        ليس لديك صلاحية عرض التحليلات.
      </div>
    );
  }

  return (
    <div dir="rtl" className={`${tajawal.className} mx-auto max-w-6xl space-y-4`}>
      <header>
        <h1 dir="ltr" className="text-right text-2xl font-extrabold tracking-tight text-[#1D4ED8] dark:text-blue-400">BRATSHO ANALYTICS</h1>
        <p className="text-sm text-slate-500">النظرة الحيّة على التطبيق والموقع</p>
      </header>
      <LiveTab />
    </div>
  );
}
