"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { SECTIONS, STATES, USES } from "@/lib/media-admin/core";
import { Notice, Pages, Size, Skeleton, fieldClass, num, useLoad } from "./bits";
import { FileGrid, type FilesReply } from "./file-grid";

export interface Filters {
  section: string;
  type: string;
  state: string;
  use: string;
  sort: string;
  repeated: string;
}
export const NO_FILTERS: Filters = { section: "", type: "", state: "", use: "", sort: "", repeated: "" };

const options = (all: string, map: Record<string, string>, skip: string[] = []) => [
  <option key="" value="">{all}</option>,
  ...Object.entries(map).filter(([k]) => !skip.includes(k)).map(([k, label]) => <option key={k} value={k}>{label}</option>),
];

export function FilesTab({ filters, setFilters }: { filters: Filters; setFilters: (f: Filters) => void }) {
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(typed.trim());
      setPage(0);
    }, 350);
    return () => clearTimeout(t);
  }, [typed]);

  const params = new URLSearchParams({ q, page: String(page), ...filters });
  const { data, error, loading, reload } = useLoad<FilesReply>(`/api/admin/media?${params}`);
  const set = (key: keyof Filters) => (e: { target: { value: string } }) => {
    setFilters({ ...filters, [key]: e.target.value });
    setPage(0);
  };
  const filtered = !!q || Object.values(filters).some(Boolean);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        <label className="relative col-span-2 md:col-span-3 xl:col-span-6">
          <Search size={17} aria-hidden className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="بحث في الوسائط"
            placeholder="اسم الملف، أو رقم المستخدم، أو رقم الإعلان" className={`${fieldClass} w-full !ps-10`} />
        </label>
        <select aria-label="القسم" value={filters.section} onChange={set("section")} className={fieldClass}>{options("كل الأقسام", SECTIONS, ["other"])}</select>
        <select aria-label="النوع" value={filters.type} onChange={set("type")} className={fieldClass}>{options("صور وفيديو", { image: "صور", video: "فيديو" })}</select>
        <select aria-label="الحالة" value={filters.state} onChange={set("state")} className={fieldClass}>{options("كل الحالات", STATES)}</select>
        <select aria-label="مرتبط بـ" value={filters.use} onChange={set("use")} className={fieldClass}>{options("مرتبط بأي شيء", USES)}</select>
        <select aria-label="التكرار" value={filters.repeated} onChange={set("repeated")} className={fieldClass}>{options("المكرر وغيره", { 1: "المكرر فقط" })}</select>
        <select aria-label="الترتيب" value={filters.sort} onChange={set("sort")} className={fieldClass}>{options("الترتيب المعتاد", { new: "الأحدث", old: "الأقدم", big: "الأكبر حجماً" })}</select>
      </div>

      {error ? <Notice retry={reload}>{error}</Notice> : loading || !data ? <Skeleton className="h-96" /> : data.items.length ? (
        <>
          <p aria-live="polite" className="text-sm font-bold text-slate-600 dark:text-slate-300">{num(data.total)} ملف · <Size bytes={data.size} /></p>
          <FileGrid items={data.items} />
          <Pages page={data.page} pages={data.pages} go={setPage} />
        </>
      ) : (
        <Notice>
          {filtered ? "لا توجد ملفات تطابق هذا البحث." : "لا توجد ملفات."}
          {filtered && <><br /><button type="button" className="btn-ghost mt-2" onClick={() => { setTyped(""); setFilters(NO_FILTERS); setPage(0); }}>مسح البحث والتصفية</button></>}
        </Notice>
      )}
    </div>
  );
}
