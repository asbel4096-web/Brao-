"use client";

/** مركز الوسائط: الملفات وارتباطاتها، التخزين، غير المستخدم، الإعدادات، الأخطاء. */
import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Images } from "lucide-react";
import { AdminPermissionGate } from "@/components/admin/ui/admin-permission-gate";
import { Notice, Skeleton, useLoad } from "@/components/admin/modules/media/bits";
import { ErrorsTab } from "@/components/admin/modules/media/errors-tab";
import { FilesTab, NO_FILTERS, type Filters } from "@/components/admin/modules/media/files-tab";
import { ScanBar, type OverviewReply } from "@/components/admin/modules/media/scan-bar";
import { SettingsTab } from "@/components/admin/modules/media/settings-tab";
import { StorageTab } from "@/components/admin/modules/media/storage-tab";
import { UnusedTab } from "@/components/admin/modules/media/unused-tab";

const TABS = [["files", "الوسائط"], ["storage", "التخزين"], ["unused", "غير المستخدمة"], ["settings", "الإعدادات"], ["errors", "الأخطاء"]] as const;
type Tab = (typeof TABS)[number][0];

function MediaCenter() {
  const router = useRouter();
  const path = usePathname();
  const asked = useSearchParams().get("tab");
  const tab: Tab = TABS.find(([id]) => id === asked)?.[0] ?? "files";
  const go = (t: Tab) => router.replace(`${path}?tab=${t}`, { scroll: false });
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const { data, error, reload } = useLoad<OverviewReply>("/api/admin/media?view=overview");
  const scanned = tab === "files" || tab === "storage" || tab === "unused";
  const index = data?.index;

  return (
    <div className="space-y-4" dir="rtl">
      <h1 className="flex items-center gap-2 text-xl font-black text-slate-900 dark:text-white sm:text-2xl">
        <Images size={22} aria-hidden className="text-brand-600 dark:text-brand-300" /> مركز الوسائط
      </h1>
      <nav aria-label="أقسام مركز الوسائط" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => go(id)}
            className={`h-11 shrink-0 rounded-xl px-4 text-sm font-black ${tab === id
              ? "bg-gradient-to-l from-brand-700 to-brand-500 text-white"
              : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"}`}>
            {label}
          </button>
        ))}
      </nav>
      {tab === "settings" && <SettingsTab />}
      {tab === "errors" && <ErrorsTab />}
      {scanned && (error ? <Notice retry={reload}>{error}</Notice> : !data ? <Skeleton className="h-96" /> : (
        <>
          <ScanBar reply={data} onDone={reload} />
          {!index ? <Notice>ابدأ فحصاً لتظهر الملفات وأحجامها والأماكن التي تُستخدم فيها.</Notice>
            : tab === "files" ? <FilesTab key={index.finished} filters={filters} setFilters={setFilters} />
            : tab === "storage" ? <StorageTab overview={index.overview} show={(f) => { setFilters(f); go("files"); }} />
            : <UnusedTab key={index.finished} readTime={index.readTime} trashed={index.overview.trash.count} onChange={reload} />}
        </>
      ))}
    </div>
  );
}

export default function MediaCenterPage() {
  return (
    <AdminPermissionGate permission="content.edit" label="إدارة الوسائط">
      <Suspense><MediaCenter /></Suspense>
    </AdminPermissionGate>
  );
}
