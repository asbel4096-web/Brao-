"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, FileQuestion, Play } from "lucide-react";
import { AdminDialog } from "@/components/admin/ui/admin-dialog";
import type { ShownFile } from "@/app/api/admin/media/route";
import { SECTIONS, STATES, type FileState } from "@/lib/media-admin/core";
import { Size, cardClass, dateOnly, num } from "./bits";

export interface FilesReply {
  total: number;
  size: number;
  page: number;
  pages: number;
  items: ShownFile[];
}

const TONES: Record<FileState, string> = {
  used: "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  maybe: "bg-amber-50 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
  recent: "bg-brand-50 text-brand-800 dark:bg-brand-900/40 dark:text-brand-200",
  unused: "bg-rose-50 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200",
  kept: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
};
export const StateBadge = ({ state }: { state: FileState }) => (
  <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-black ${TONES[state]}`}>{STATES[state]}</span>
);

function Preview({ file, large = false }: { file: ShownFile; large?: boolean }) {
  const [broken, setBroken] = useState(false);
  const fit = large ? "max-h-[50dvh] w-full object-contain" : "h-full w-full object-cover";
  if (broken || file.media === "other")
    return <span className="grid h-full min-h-[120px] w-full place-items-center text-slate-400"><FileQuestion size={28} aria-label="لا معاينة" /></span>;
  if (file.media === "video")
    return large ? <video src={file.url} controls playsInline className={fit} onError={() => setBroken(true)} />
      : <span className="grid h-full w-full place-items-center bg-slate-800 text-white"><Play size={28} aria-label="فيديو" /></span>;
  // الأحجام متفاوتة والروابط موقّعة: لا يمر على محسّن الصور.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={file.url} alt="" loading="lazy" decoding="async" className={fit} onError={() => setBroken(true)} />;
}

/** شبكة الملفات. مع `picked` يمكن تحديدها. */
export function FileGrid({ items, picked, onPick }: {
  items: ShownFile[];
  picked?: Set<string>;
  onPick?: (name: string) => void;
}) {
  const [open, setOpen] = useState<ShownFile | null>(null);
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {items.map((f) => {
          const on = picked?.has(f.name) ?? false;
          return (
            <li key={f.name} className={`${cardClass} relative overflow-hidden ${on ? "ring-2 ring-action-500" : ""}`}>
              <button type="button" onClick={() => setOpen(f)} className="block w-full text-start" aria-label={`تفاصيل ${f.name.split("/").pop()}`}>
                <span className="block aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800"><Preview file={f} /></span>
                <span className="block space-y-1.5 p-2.5">
                  <span className="flex items-center justify-between gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                    <span className="truncate">{SECTIONS[f.section]}</span>
                    <Size bytes={f.size} />
                  </span>
                  {f.state && <StateBadge state={f.state} />}
                  {f.state === null && f.keep && <span className="block text-[11px] leading-5 text-slate-600 dark:text-slate-300">{f.keep}</span>}
                </span>
              </button>
              {onPick && (
                <button type="button" role="checkbox" aria-checked={on} aria-label="تحديد الملف" onClick={() => onPick(f.name)}
                  className="absolute start-1 top-1 grid h-11 w-11 place-items-center">
                  <span className={`grid h-6 w-6 place-items-center rounded-lg border-2 ${on ? "border-action-500 bg-action-500 text-white" : "border-white bg-slate-900/40"}`}>
                    {on && <Check size={15} strokeWidth={3} aria-hidden />}
                  </span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {open && (
        <AdminDialog title={SECTIONS[open.section]} subtitle={<>{dateOnly(open.created)} · <Size bytes={open.size} /></>} onClose={() => setOpen(null)}>
          <div className="overflow-hidden rounded-2xl bg-slate-100 dark:bg-slate-900"><Preview file={open} large /></div>
          <p dir="ltr" className="mt-3 select-all break-all rounded-xl bg-slate-50 p-2.5 text-start text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">{open.name}</p>
          <h3 className="mt-4 text-sm font-black text-slate-900 dark:text-white">أين يُستخدم</h3>
          {open.refs.length ? (
            <ul className="mt-2 space-y-1.5">
              {open.refs.map((r, i) => (
                <li key={i} className="flex items-center gap-2 text-sm">
                  <span className="shrink-0 font-bold text-slate-800 dark:text-slate-100">{r.label}</span>
                  {r.href ? <Link href={r.href} target="_blank" prefetch={false} dir="ltr" className="truncate font-bold text-brand-700 underline dark:text-brand-300">{r.id}</Link>
                    : r.id && <span dir="ltr" className="select-all truncate text-slate-500">{r.id}</span>}
                </li>
              ))}
              {open.refCount > open.refs.length && <li className="text-xs text-slate-500">و{num(open.refCount - open.refs.length)} سجل آخر</li>}
            </ul>
          ) : (
            <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
              {open.state === "maybe" ? "يوجد سجل يذكر اسم الملف دون مساره، لذلك لا يُحذف." : "لم يظهر له أي ارتباط في آخر فحص."}
            </p>
          )}
        </AdminDialog>
      )}
    </>
  );
}
