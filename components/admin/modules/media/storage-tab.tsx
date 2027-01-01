"use client";

import { Copy, EyeOff, HardDrive, ImageOff, type LucideIcon } from "lucide-react";
import { SECTIONS, type Overview, type Section } from "@/lib/media-admin/core";
import { Size, cardClass, num } from "./bits";
import { NO_FILTERS, type Filters } from "./files-tab";

export function StorageTab({ overview: o, show }: { overview: Overview; show: (f: Filters) => void }) {
  const all = o.total.size + o.hidden.size + o.trash.size;
  const biggest = Math.max(1, ...o.sections.map((s) => s.files.size + s.hidden.size));
  const tiles: { label: string; icon: LucideIcon; count: number; size: number; go?: Filters }[] = [
    { label: "التخزين كله", icon: HardDrive, count: o.total.count + o.hidden.count + o.trash.count, size: all },
    { label: "غير مستخدم", icon: ImageOff, ...o.states.unused, go: { ...NO_FILTERS, state: "unused", sort: "big" } },
    { label: "نسخ مكررة زائدة", icon: Copy, ...o.repeated, go: { ...NO_FILTERS, repeated: "1" } },
    { label: "ملفات خاصة", icon: EyeOff, ...o.hidden },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {tiles.map(({ label, icon: Icon, count, size, go }) => {
          const inside = (
            <>
              <span className="flex items-center gap-2 text-[13px] font-bold text-slate-600 dark:text-slate-300"><Icon size={16} aria-hidden className="text-action-600" />{label}</span>
              <span className="mt-2 block text-2xl font-black text-slate-900 dark:text-white"><Size bytes={size} /></span>
              <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-300">{num(count)} ملف</span>
            </>
          );
          return go && count ? (
            <button key={label} type="button" onClick={() => show(go)} className={`${cardClass} p-4 text-start transition hover:border-brand-400`}>{inside}</button>
          ) : <div key={label} className={`${cardClass} p-4`}>{inside}</div>;
        })}
      </div>

      <section className={`${cardClass} p-4 sm:p-5`}>
        <h2 className="text-base font-black text-slate-900 dark:text-white">الحجم حسب القسم</h2>
        <ul className="mt-3 space-y-1">
          {o.sections.map(({ section, files, hidden, unused }) => {
            const size = files.size + hidden.size;
            const row = (
              <>
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-bold text-slate-800 dark:text-slate-100">{SECTIONS[section as Section]}</span>
                  <span className="shrink-0 text-xs text-slate-600 dark:text-slate-300">{num(files.count + hidden.count)} ملف · <b className="text-slate-900 dark:text-white"><Size bytes={size} /></b></span>
                </span>
                <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.max(1, (size / biggest) * 100)}%` }} />
                </span>
                {(unused.count > 0 || hidden.count > 0) && (
                  <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">
                    {unused.count > 0 && <>غير مستخدم: <Size bytes={unused.size} /></>}
                    {unused.count > 0 && hidden.count > 0 && " · "}
                    {hidden.count > 0 && <>خاص: <Size bytes={hidden.size} /></>}
                  </span>
                )}
              </>
            );
            return (
              <li key={section}>
                {files.count ? (
                  <button type="button" onClick={() => show({ ...NO_FILTERS, section, sort: "big" })} className="block w-full rounded-xl p-2 text-start hover:bg-slate-50 dark:hover:bg-slate-800/60">{row}</button>
                ) : <div className="p-2">{row}</div>}
              </li>
            );
          })}
        </ul>
      </section>
      <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
        الملفات الخاصة هي الوثائق والمحادثات وصور البلاغات: يُحسب حجمها ولا تُعرض. مقاطع الريلز محفوظة خارج هذا التخزين (Cloudflare) فلا تدخل في الأرقام.
      </p>
    </div>
  );
}
