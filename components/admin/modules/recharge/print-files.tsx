"use client";

import { useState } from "react";
import { Check, Download, TriangleAlert } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { rechargeBatchPdf, type RechargeBatchRow } from "@/lib/wallet/recharge-callables";
import { backFileNote, CARDS_PER_FILE, FILE_STARTED, money, num, PDF_TYPE, saveFile } from "@/lib/wallet/recharge-admin";
import { AdminDialog } from "@/components/admin/ui/admin-dialog";
import { cardClass, ConfirmDialog, Note, plainButton, quietDangerButton, Spinner, useAction, type Report } from "./ui";

type Kind = "front" | "back" | "scratch";
type Layout = "a4" | "single";

const KINDS: { kind: Kind; label: string }[] = [
  { kind: "front", label: "الوجه" },
  { kind: "back", label: "الظهر" },
  { kind: "scratch", label: "طبقة الكشط" },
];
const LAYOUTS: { layout: Layout; label: string }[] = [
  { layout: "single", label: "بطاقة في كل صفحة (للمطبعة)" },
  { layout: "a4", label: "ورق A4، ثماني بطاقات" },
];

const BACK_COLORS = {
  missing: "text-amber-800 dark:text-amber-300",
  recorded: "text-slate-600 dark:text-slate-300",
  failed: "text-rose-700 dark:text-rose-300",
};

/** «ملفات الطباعة» of a batch. A back file goes straight to the browser's download: no state keeps it. */
export function PrintFilesDialog({
  batch,
  failedParts,
  onBack,
  onClose,
  report,
}: {
  batch: RechargeBatchRow;
  /** Parts whose last back download failed here. */
  failedParts: number[];
  /** After every back download, also a failed one: the server records it before it answers. */
  onBack: (part: number, arrived: boolean) => void;
  onClose: () => void;
  report: Report;
}) {
  const toast = useToast();
  const { busy, run } = useAction(report);
  const [layout, setLayout] = useState<Layout>("single");
  /** The part whose back is about to be downloaded, behind the warning. */
  const [warning, setWarning] = useState<number | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  /** Fronts and scratch layers are not recorded by the server: marked here, while this dialog is open. */
  const [taken, setTaken] = useState<ReadonlySet<string>>(new Set());
  const idOf = (part: number, kind: Kind) => `${part} ${kind} ${layout}`;

  const download = (part: number, kind: Kind) =>
    run(async () => {
      const id = idOf(part, kind);
      setCurrent(id);
      let arrived = false;
      try {
        saveFile(await rechargeBatchPdf({ batchId: batch.batchId, part, kind, layout }), PDF_TYPE);
        arrived = true;
        setTaken((t) => new Set(t).add(id));
        setWarning(null);
        toast.success(FILE_STARTED);
      } finally {
        setCurrent(null);
        if (kind === "back") onBack(part, arrived);
      }
    });

  const parts = Array.from({ length: batch.parts }, (_, i) => i + 1);

  return (
    <AdminDialog
      title="ملفات الطباعة"
      subtitle={<><bdi dir="ltr">{batch.batchId}</bdi>، {num(batch.count)} بطاقة × {money(batch.denomination)}</>}
      onClose={onClose}
      busy={busy}
    >
      <div className="space-y-4">
        <Note>ملف الظهر يحتوي رموزاً صالحة. من ينزّله لا يستطيع تفعيل هذه الدفعة.</Note>
        <fieldset>
          <legend className="text-xs font-black text-slate-700 dark:text-slate-300">مقاس الصفحة</legend>
          <div className="mt-1 flex flex-wrap gap-x-5">
            {LAYOUTS.map((l) => (
              <label key={l.layout} className="flex min-h-[40px] items-center gap-2 text-[13px] font-bold text-slate-800 dark:text-slate-100">
                <input type="radio" name="layout" checked={layout === l.layout} onChange={() => setLayout(l.layout)} disabled={busy} className="h-4 w-4 accent-brand-600" />
                {l.label}
              </label>
            ))}
          </div>
        </fieldset>
        <ul className="space-y-2">
          {parts.map((part) => {
            const last = Math.min(part * CARDS_PER_FILE, batch.count);
            const back = backFileNote(batch.downloadedParts.includes(part), failedParts.includes(part));
            return (
              <li key={part} className={`${cardClass} p-3`}>
                <p className="flex flex-wrap items-center justify-between gap-2 text-[13px] font-black text-slate-900 dark:text-white">
                  <span>
                    الجزء {part} من {batch.parts}
                    <span className="ms-2 font-bold text-slate-600 dark:text-slate-300">
                      البطاقات {num((part - 1) * CARDS_PER_FILE + 1)} إلى {num(last)}
                    </span>
                  </span>
                  <span role="status" className={`flex items-center gap-1 text-[12px] ${BACK_COLORS[back.state]}`}>
                    {back.state === "failed" && <TriangleAlert size={14} aria-hidden className="shrink-0" />}
                    {back.text}
                  </span>
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {KINDS.map(({ kind, label }) => {
                    const id = idOf(part, kind);
                    const done = taken.has(id) && !(kind === "back" && back.state === "failed");
                    return (
                      <button
                        key={kind}
                        type="button"
                        disabled={busy}
                        onClick={() => (kind === "back" ? setWarning(part) : void download(part, kind))}
                        aria-label={`تنزيل ${label}، الجزء ${part}${done ? "، نُزّل" : ""}`}
                        className={`${kind === "back" ? quietDangerButton : plainButton} !px-2 !text-[12px]`}
                      >
                        {current === id ? <Spinner /> : done ? <Check size={14} aria-hidden /> : kind === "back" ? <TriangleAlert size={14} aria-hidden /> : <Download size={14} aria-hidden />}
                        {label}
                      </button>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      {warning !== null && (
        <ConfirmDialog
          title="تنزيل ملف الظهر؟"
          subtitle={`الجزء ${warning} من ${batch.parts}`}
          confirmLabel="تنزيل"
          busyLabel="جارٍ التنزيل..."
          danger
          busy={busy}
          onConfirm={() => void download(warning, "back")}
          onClose={() => setWarning(null)}
        >
          <Note tone="rose">هذا الملف يحتوي رموزاً صالحة. احذفه بعد الطباعة، ولن تستطيع تفعيل هذه الدفعة بنفسك.</Note>
        </ConfirmDialog>
      )}
    </AdminDialog>
  );
}
