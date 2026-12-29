"use client";

import { useState } from "react";
import { Tajawal } from "next/font/google";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { LiveTab } from "@/components/admin/bratsho-analytics/live-tab";
import { ListingsTab } from "@/components/admin/bratsho-analytics/listings-tab";
import { ServicesTab } from "@/components/admin/bratsho-analytics/services-tab";
import { UserListTab } from "@/components/admin/bratsho-analytics/user-list-tab";
import { UsersTab } from "@/components/admin/bratsho-analytics/users-tab";

const tajawal = Tajawal({ subsets: ["arabic", "latin"], weight: ["400", "500", "700", "800"], display: "swap" });

const TABS: { id: string; label: string; Tab: () => JSX.Element; needs?: string }[] = [
  { id: "live", label: "الآن", Tab: LiveTab },
  { id: "user-list", label: "قائمة المستخدمين", Tab: UserListTab, needs: "users.view" },
  { id: "listings", label: "الإعلانات", Tab: ListingsTab },
  { id: "services", label: "الخدمات", Tab: ServicesTab },
  { id: "users", label: "أعداد المستخدمين", Tab: UsersTab },
];

export default function BratshoAnalyticsPage() {
  const { can } = useAdminRole();
  const [active, setActive] = useState("live");
  const { Tab } = TABS.find((t) => t.id === active)!;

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
        <p className="text-sm text-slate-500">نشاط التطبيق والموقع</p>
      </header>
      <nav aria-label="أقسام التحليلات" className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {TABS.filter((t) => !t.needs || can(t.needs)).map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={active === t.id ? "page" : undefined}
            onClick={() => setActive(t.id)}
            className={`-mb-px h-11 shrink-0 border-b-2 px-3 text-sm font-extrabold sm:px-4 ${active === t.id
              ? "border-[#1D4ED8] text-[#1D4ED8] dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"}`}
          >
            {t.label}
          </button>
        ))}
      </nav>
      <Tab />
    </div>
  );
}
