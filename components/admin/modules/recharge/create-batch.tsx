"use client";

import { useState, type FormEvent } from "react";
import { useToast } from "@/contexts/ToastContext";
import type { RechargeBatchStatus } from "@/lib/wallet/recharge-callables";
import {
  DENOMINATIONS, ltr, MAX_BATCH, MAX_NOTE, money, num, parseCount, type BatchAttempt, type BatchInput,
} from "@/lib/wallet/recharge-admin";
import { AdminDialog } from "@/components/admin/ui/admin-dialog";
import { inputClass, labelClass, Note, plainButton, primaryButton, Spinner, useAction, type Report } from "./ui";

export interface BatchMaker {
  pending(): BatchAttempt | null;
  submit(input: BatchInput): Promise<{ batchId: string; status: RechargeBatchStatus; createdCount: number }>;
  forget(): void;
}

/** «دفعة جديدة»: the inputs, then count × value to confirm. `maker` keeps an unfinished attempt and its key. */
export function CreateBatchDialog({
  maker,
  onSettled,
  onClose,
  report,
}: {
  maker: BatchMaker;
  /** After every answer or failure: the batch may exist now. */
  onSettled: () => void;
  onClose: () => void;
  report: Report;
}) {
  const toast = useToast();
  const { busy, run } = useAction(report);
  const [left] = useState(() => maker.pending());
  const [denomination, setDenomination] = useState<number | null>(left?.denomination ?? null);
  const [countText, setCountText] = useState(left ? String(left.count) : "");
  const [note, setNote] = useState(left?.note ?? "");
  const [confirming, setConfirming] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(left?.unconfirmed ?? false);
  const count = parseCount(countText);
  const countProblem = countText.trim() !== "" && count === null;

  const next = (e: FormEvent) => {
    e.preventDefault();
    if (denomination !== null && count !== null) setConfirming(true);
  };

  const startOver = () => {
    maker.forget();
    setUnconfirmed(false);
    setDenomination(null);
    setCountText("");
    setNote("");
    setConfirming(false);
  };

  const create = () =>
    run(async () => {
      if (denomination === null || count === null) return;
      try {
        const batch = await maker.submit({ denomination, count, note: note.trim() });
        toast.success(`تم إنشاء الدفعة ${ltr(batch.batchId)} وفيها ${num(batch.createdCount)} بطاقة`);
        onClose();
      } finally {
        setUnconfirmed(maker.pending()?.unconfirmed ?? false);
        onSettled();
      }
    });

  return (
    <AdminDialog title="دفعة بطاقات جديدة" onClose={onClose} busy={busy}>
      <div className="space-y-4">
        {unconfirmed && !busy && (
          <div className="space-y-2">
            <Note>
              لم تتأكد نتيجة طلبك السابق. أعد المحاولة بالبيانات نفسها ولن تُنشأ دفعة ثانية، أو راجع قائمة الدفعات قبل أن تغيّرها.
            </Note>
            <button type="button" onClick={startOver} className={plainButton}>بدء طلب جديد</button>
          </div>
        )}

        {confirming && denomination !== null && count !== null ? (
          <>
            <div className="rounded-2xl bg-slate-50 p-4 text-center dark:bg-slate-900">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{num(count)} بطاقة × {money(denomination)}</p>
              <p className="mt-1 text-3xl font-black tabular-nums text-slate-900 dark:text-white">{money(count * denomination)}</p>
              {note.trim() && <p className="mt-2 break-words text-[13px] text-slate-600 dark:text-slate-300">{note.trim()}</p>}
            </div>
            <p role="status" className="text-[13px] leading-6 text-slate-700 dark:text-slate-200">
              {busy
                ? "جارٍ إنشاء البطاقات. قد يستغرق ذلك دقائق، فأبقِ الصفحة مفتوحة."
                : "تُنشأ البطاقات غير مفعّلة. من ينشئ الدفعة لا يستطيع تفعيلها، ويفعّلها مدير آخر بعد الطباعة."}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={plainButton}>تعديل</button>
              <button type="button" onClick={() => void create()} disabled={busy} className={primaryButton}>
                {busy && <Spinner />}
                {busy ? "جارٍ الإنشاء..." : "تأكيد الإنشاء"}
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={next} className="space-y-4">
            <fieldset>
              <legend className={labelClass}>قيمة البطاقة</legend>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {DENOMINATIONS.map((d) => (
                  <label
                    key={d}
                    className="flex min-h-[44px] cursor-pointer items-center justify-center rounded-2xl border border-slate-200 text-sm font-black tabular-nums text-slate-800 transition has-[:checked]:border-brand-600 has-[:checked]:bg-brand-600 has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500 has-[:focus-visible]:ring-offset-2 dark:border-slate-700 dark:text-slate-100 dark:ring-offset-slate-950"
                  >
                    <input type="radio" name="denomination" value={d} checked={denomination === d} onChange={() => setDenomination(d)} className="sr-only" />
                    {money(d)}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className={labelClass}>
              عدد البطاقات (من 1 إلى {num(MAX_BATCH)})
              <input
                type="text" inputMode="numeric" autoComplete="off" maxLength={6}
                value={countText} onChange={(e) => setCountText(e.target.value)}
                aria-invalid={countProblem} aria-describedby={countProblem ? "batch-count-problem" : undefined}
                className={`${inputClass} mt-1.5 tabular-nums`}
              />
            </label>
            {countProblem && (
              <p id="batch-count-problem" role="alert" className="!mt-1.5 text-[13px] font-bold text-rose-700 dark:text-rose-300">
                اكتب عدداً صحيحاً من 1 إلى {num(MAX_BATCH)}
              </p>
            )}
            <label className={labelClass}>
              ملاحظة (اختيارية)
              <input
                type="text" autoComplete="off" maxLength={MAX_NOTE} value={note} onChange={(e) => setNote(e.target.value)}
                placeholder="مثلاً: بطاقات معرض طرابلس" className={`${inputClass} mt-1.5 font-normal`}
              />
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={onClose} className={plainButton}>تراجع</button>
              <button type="submit" disabled={denomination === null || count === null} className={primaryButton}>متابعة</button>
            </div>
          </form>
        )}
      </div>
    </AdminDialog>
  );
}
