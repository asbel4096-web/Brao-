"use client";

import { useState } from "react";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { AdminDialog } from "@/components/admin/ui/admin-dialog";
import { useToast } from "@/contexts/ToastContext";
import { SCAN_VALID_MS } from "@/lib/media-admin/core";
import type { ActionResult, TrashAction } from "@/lib/media-admin/trash";
import { Notice, Pages, ActionBar, Size, Skeleton, api, num, useLoad } from "./bits";
import { FileGrid, type FilesReply } from "./file-grid";

const DONE: Record<TrashAction, string> = { trash: "نُقل إلى السلة", restore: "استُعيد", purge: "حُذف نهائياً" };

function FileList({ view, readTime, onChange }: { view: "unused" | "trash"; readTime: number; onChange: () => void }) {
  const toast = useToast();
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<TrashAction | null>(null);
  const trash = view === "trash";
  const { data, error, loading, reload } = useLoad<FilesReply>(
    `/api/admin/media?${trash ? "view=trash" : "state=unused&sort=big"}&page=${page}`
  );
  const stale = !trash && Date.now() - readTime > SCAN_VALID_MS;

  const run = async (action: TrashAction) => {
    setBusy(true);
    try {
      const r = await api<ActionResult>("/api/admin/media/trash", { action, names: [...picked] });
      if (r.done.length) toast.success(`${DONE[action]}: ${num(r.done.length)} ملف.`);
      if (r.refused.length) toast.warning(`بقي ${num(r.refused.length)} ملف كما هو. ${r.refused[0].why}`);
      setPicked(new Set());
      await reload();
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };
  const go = (p: number) => {
    setPicked(new Set());
    setPage(p);
  };

  if (error) return <Notice retry={reload}>{error}</Notice>;
  if (loading && !busy) return <Skeleton className="h-96" />;
  if (!data) return <Skeleton className="h-96" />;
  if (!data.items.length) return <Notice>{trash ? "السلة فارغة." : "لا توجد ملفات غير مستخدمة في آخر فحص."}</Notice>;

  const names = data.items.map((f) => f.name);
  const every = names.every((n) => picked.has(n));
  const size = data.items.filter((f) => picked.has(f.name)).reduce((n, f) => n + f.size, 0);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-bold text-slate-600 dark:text-slate-300">{num(data.total)} ملف · <Size bytes={data.size} /></p>
        <button type="button" disabled={busy} onClick={() => setPicked(every ? new Set() : new Set(names))} className="btn-ghost min-h-[44px]">
          {every ? "إلغاء التحديد" : "تحديد الصفحة"}
        </button>
      </div>
      {stale && (
        <p role="status" className="rounded-2xl bg-amber-50 p-3 text-sm font-bold leading-6 text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
          مرّت أكثر من ساعة على آخر فحص. أعد الفحص قبل نقل أي ملف إلى السلة.
        </p>
      )}
      <FileGrid items={data.items} picked={picked} onPick={(n) => {
        setPicked((now) => {
          const next = new Set(now);
          if (!next.delete(n)) next.add(n);
          return next;
        });
      }} />
      {picked.size > 0 && <ActionBar>
        <span aria-live="polite" className="flex-1 text-sm font-bold text-slate-600 dark:text-slate-300">
          {num(picked.size)} محدد · <Size bytes={size} />
        </span>
        {trash ? (
          <>
            <button type="button" disabled={busy} onClick={() => run("restore")} className="btn-primary min-h-[44px]">
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <RotateCcw size={16} aria-hidden />} استعادة
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirm("purge")} className="btn-ghost min-h-[44px] !text-rose-700 dark:!text-rose-300">حذف نهائي</button>
          </>
        ) : (
          <button type="button" disabled={busy || stale} onClick={() => setConfirm("trash")} className="btn-primary min-h-[44px]">
            <Trash2 size={16} aria-hidden /> نقل إلى السلة
          </button>
        )}
      </ActionBar>}
      <Pages page={data.page} pages={data.pages} go={go} />
      {confirm && (
        <AdminDialog alert busy={busy} onClose={() => setConfirm(null)}
          title={confirm === "purge" ? `حذف ${num(picked.size)} ملف نهائياً؟` : `نقل ${num(picked.size)} ملف إلى السلة؟`}>
          <p className="text-sm leading-7 text-slate-700 dark:text-slate-200">
            {confirm === "purge"
              ? "لا يمكن التراجع عن الحذف النهائي. يُحذف فقط ما أكّد فحصٌ بعد دخوله السلة أنه بلا ارتباط."
              : "تتوقف روابط هذه الملفات عن العمل، ويمكنك استعادتها من السلة في أي وقت."}
          </p>
          <div className="mt-5 flex gap-2">
            <button type="button" disabled={busy} onClick={() => run(confirm)} className={confirm === "purge" ? "btn-danger" : "btn-primary"}>
              {busy && <Loader2 size={16} className="animate-spin" aria-hidden />} {confirm === "purge" ? "حذف نهائي" : "نقل إلى السلة"}
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirm(null)} className="btn-ghost">إلغاء</button>
          </div>
        </AdminDialog>
      )}
    </div>
  );
}

export function UnusedTab({ readTime, trashed, onChange }: { readTime: number; trashed: number; onChange: () => void }) {
  const [view, setView] = useState<"unused" | "trash">("unused");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["unused", "trash"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
            className={`h-11 rounded-xl px-4 text-sm font-black ${view === v ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "border border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200"}`}>
            {v === "unused" ? "غير مستخدمة" : <>السلة{trashed > 0 && ` (${num(trashed)})`}</>}
          </button>
        ))}
        <p className="basis-full text-xs leading-6 text-slate-600 dark:text-slate-300 sm:flex-1 sm:basis-64">
          {view === "unused" ? "ملفات مرّ عليها 30 يوماً ولم يظهر لها أي ارتباط." : "لا يُحذف شيء من السلة تلقائياً."}
        </p>
      </div>
      <FileList key={view} view={view} readTime={readTime} onChange={onChange} />
    </div>
  );
}
