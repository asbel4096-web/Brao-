"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { batchActions, type BatchAction } from "@/lib/wallet/recharge";
import {
  rechargeBatchActivate,
  rechargeBatchConfirmPrinted,
  rechargeBatchCreate,
  rechargeBatchDisable,
  rechargeCardsList,
  type RechargeBatchRow,
  type RechargeBatchStatus,
} from "@/lib/wallet/recharge-callables";
import {
  activationNote, BATCH_STATUS_LABELS, canFinishActivation, libyaDay, libyaMinute, money, num,
} from "@/lib/wallet/recharge-admin";
import { CreateBatchDialog, type BatchMaker } from "./create-batch";
import { DisableDialog } from "./disable-dialog";
import { PrintFilesDialog } from "./print-files";
import {
  cardClass, ConfirmDialog, Empty, LoadError, MoreButton, Note, Pill, plainButton, primaryButton, quietDangerButton, Skeleton, Spinner, useAction,
  usePagedList, type Report,
} from "./ui";

const TONES: Record<RechargeBatchStatus, "slate" | "emerald" | "amber" | "rose" | "brand"> = {
  generating: "amber", generated: "brand", printed: "amber", active: "emerald", disabled: "rose",
};

type Dialog = { kind: "print" | "confirm" | "activate" | "disable" | "redisable"; row: RechargeBatchRow };

/** The batches: create, print files, confirm printing, activate, disable, and finishing what was interrupted. */
export function Batches({
  maker,
  onShowCards,
  onChanged,
  failedBacks,
  onBack,
  round,
  onBusy,
  report,
}: {
  maker: BatchMaker;
  onShowCards: (batchId: string) => void;
  /** Cards were made or changed: the totals are out of date. */
  onChanged: () => void;
  /** «batchId part» of the back files that may not have arrived, while the page is open. */
  failedBacks: ReadonlySet<string>;
  onBack: (batchId: string, part: number, arrived: boolean) => void;
  round: number;
  onBusy: (busy: boolean) => void;
  report: Report;
}) {
  const toast = useToast();
  const uid = useAuth().user?.uid ?? null;
  const [creating, setCreating] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  /** The batch whose row button runs an action without a dialog. */
  const [working, setWorking] = useState<string | null>(null);
  const { busy, run } = useAction(report);
  const { list, state } = usePagedList<null, RechargeBatchRow>(
    (_, cursor) => rechargeCardsList({ kind: "batches", cursor }), report, (b) => b.batchId, round, onBusy,
  );
  useEffect(() => void list.load(null), [list]);

  const changed = () => {
    void list.refresh();
    onChanged();
  };
  /** Runs an action and shows what it left, also after an error: the server may have done part of it. */
  const act = (action: () => Promise<void>) =>
    run(async () => {
      try {
        await action();
        setDialog(null);
      } finally {
        changed();
      }
    });

  const resume = (row: RechargeBatchRow) => {
    setWorking(row.batchId);
    void act(async () => {
      const batch = await rechargeBatchCreate({ batchId: row.batchId });
      toast.success(`اكتملت الدفعة وفيها ${num(batch.createdCount)} بطاقة`);
    }).finally(() => setWorking(null));
  };
  const movedOn = () => toast.warning("تغيّرت حالة الدفعة أثناء العملية. راجع حالتها.");
  const confirmPrinted = (row: RechargeBatchRow) =>
    act(async () => {
      const { status, pinsErased } = await rechargeBatchConfirmPrinted({ batchId: row.batchId });
      if (status !== "printed" || !pinsErased) return movedOn();
      toast.success("تم تأكيد الطباعة وحذف الرموز");
    });
  const activate = (row: RechargeBatchRow) =>
    act(async () => {
      const { status } = await rechargeBatchActivate({ batchId: row.batchId });
      if (status !== "active") return movedOn();
      toast.success("تم تفعيل الدفعة");
    });
  const disable = async (row: RechargeBatchRow, reason: string) => {
    try {
      await rechargeBatchDisable({ batchId: row.batchId, reason });
      setDialog(null);
      toast.success("تم إيقاف الدفعة");
    } finally {
      changed();
    }
  };

  const nowMs = Date.now();
  const pending = maker.pending();
  /** The open dialog's batch, as the list has it now. */
  const row = dialog && (state.items.find((b) => b.batchId === dialog.row.batchId) ?? dialog.row);
  const failedParts = row ? Array.from({ length: row.parts }, (_, i) => i + 1).filter((p) => failedBacks.has(`${row.batchId} ${p}`)) : [];
  const title = row && <><bdi dir="ltr">{row.batchId}</bdi>، {num(row.count)} بطاقة × {money(row.denomination)}</>;

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button type="button" onClick={() => setCreating(true)} className={primaryButton}>
          <Plus size={15} aria-hidden />
          دفعة جديدة
        </button>
      </div>

      {pending && !creating && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-3.5 dark:bg-amber-500/10">
          <p className="min-w-0 flex-1 basis-48 text-[13px] font-bold leading-6 text-amber-900 dark:text-amber-200">
            {pending.unconfirmed ? "لم تتأكد نتيجة طلب إنشاء سابق" : "لديك طلب إنشاء لم يُنفَّذ"}: {num(pending.count)} بطاقة × {money(pending.denomination)}
          </p>
          <button type="button" onClick={() => setCreating(true)} className={plainButton}>متابعة الطلب</button>
        </div>
      )}

      {state.status === "loading" ? (
        <Skeleton />
      ) : state.status === "failed" ? (
        <LoadError text="تعذّر تحميل الدفعات" onRetry={() => void list.load(null)} />
      ) : state.items.length === 0 ? (
        <Empty text="لا توجد دفعات بعد" />
      ) : (
        <>
          <ul className="space-y-3">
            {state.items.map((b) => (
              <BatchCard
                key={b.batchId}
                row={b}
                uid={uid}
                finishing={canFinishActivation(b, uid, nowMs)}
                nowMs={nowMs}
                busy={busy}
                working={working === b.batchId}
                onShowCards={() => onShowCards(b.batchId)}
                onResume={() => resume(b)}
                onOpen={(kind) => setDialog({ kind, row: b })}
              />
            ))}
          </ul>
          {state.hasMore && <MoreButton busy={state.loadingMore || state.refreshing} onClick={() => void list.more()} />}
        </>
      )}

      {creating && <CreateBatchDialog maker={maker} onSettled={changed} onClose={() => setCreating(false)} report={report} />}
      {dialog?.kind === "print" && row && (
        <PrintFilesDialog
          batch={row}
          failedParts={failedParts}
          onBack={(part, arrived) => {
            onBack(row.batchId, part, arrived);
            void list.refresh();
          }}
          onClose={() => setDialog(null)}
          report={report}
        />
      )}
      {dialog?.kind === "confirm" && row && (
        <ConfirmPrintedDialog title={title} failedParts={failedParts} finishing={row.status === "printed"} busy={busy} onConfirm={() => void confirmPrinted(row)} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "activate" && row && (
        <ConfirmDialog
          title={row.status === "active" ? "استكمال التفعيل؟" : "تفعيل هذه الدفعة؟"}
          subtitle={title}
          confirmLabel={row.status === "active" ? "استكمال التفعيل" : "تفعيل"}
          busyLabel="جارٍ التفعيل..."
          busy={busy}
          onConfirm={() => void activate(row)}
          onClose={() => setDialog(null)}
        >
          <p className="text-sm leading-7 text-slate-700 dark:text-slate-200">
            تصبح البطاقات صالحة للشحن فوراً. القيمة الأصلية للدفعة {money(row.value)}، وتشمل أي بطاقات أُوقفت من قبل. فعّلها فقط بعد أن تستلم البطاقات المطبوعة.
          </p>
        </ConfirmDialog>
      )}
      {dialog?.kind === "disable" && row && (
        <DisableDialog
          title="إيقاف هذه الدفعة؟"
          subtitle={title}
          text="الإيقاف نهائي ولا يمكن التراجع عنه. تتوقف كل البطاقات غير المستخدمة، ولا تتأثر البطاقات المستخدمة."
          onSubmit={(reason) => disable(row, reason)}
          onClose={() => setDialog(null)}
          report={report}
        />
      )}
      {dialog?.kind === "redisable" && row && (
        <ConfirmDialog
          title="إعادة تنفيذ الإيقاف؟"
          subtitle={title}
          confirmLabel="إعادة تنفيذ الإيقاف"
          busyLabel="جارٍ الإيقاف..."
          busy={busy}
          // The first reason is kept by the server; this one is not stored.
          onConfirm={() => void act(() => disableAgain(row.batchId).then((n) => void toast.success(n > 0 ? `تم إيقاف ${num(n)} بطاقة` : "كل البطاقات موقوفة")))}
          onClose={() => setDialog(null)}
        >
          <p className="text-sm leading-7 text-slate-700 dark:text-slate-200">
            الدفعة موقوفة ولا تُقبل بطاقاتها. استعمل هذا فقط إذا ظهرت بعض بطاقاتها «غير مستخدمة» أو «غير مفعّلة» لأن الإيقاف انقطع.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

const disableAgain = async (batchId: string): Promise<number> =>
  (await rechargeBatchDisable({ batchId, reason: "إعادة تنفيذ الإيقاف" })).updated;

function BatchCard({
  row, uid, finishing, nowMs, busy, working, onShowCards, onResume, onOpen,
}: {
  row: RechargeBatchRow;
  uid: string | null;
  finishing: boolean;
  nowMs: number;
  busy: boolean;
  working: boolean;
  onShowCards: () => void;
  onResume: () => void;
  onOpen: (kind: Dialog["kind"]) => void;
}) {
  const actions = batchActions(row);
  const note = activationNote(row, nowMs, uid);
  const stuck = row.status === "active" && row.cardsActivated === false;
  const buttons: Record<BatchAction, { label: string; className: string; onClick: () => void }> = {
    resume: { label: "استكمال", className: primaryButton, onClick: onResume },
    print: { label: "ملفات الطباعة", className: actions.includes("confirm") ? plainButton : primaryButton, onClick: () => onOpen("print") },
    confirm: { label: row.status === "printed" ? "استكمال حذف الرموز" : "تأكيد الطباعة", className: primaryButton, onClick: () => onOpen("confirm") },
    activate: { label: "تفعيل", className: primaryButton, onClick: () => onOpen("activate") },
    disable:
      row.status === "disabled"
        ? { label: "إعادة تنفيذ الإيقاف", className: plainButton, onClick: () => onOpen("redisable") }
        : { label: "إيقاف", className: quietDangerButton, onClick: () => onOpen("disable") },
  };

  return (
    <li className={`${cardClass} p-4`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <bdi dir="ltr" className="font-mono text-[15px] font-black text-slate-900 dark:text-white">{row.batchId}</bdi>
        <Pill tone={TONES[row.status]}>{BATCH_STATUS_LABELS[row.status]}</Pill>
        {stuck && <Pill tone="amber">التفعيل لم يكتمل</Pill>}
        <p className="text-lg font-black tabular-nums text-slate-900 dark:text-white sm:ms-auto">{money(row.value)}</p>
      </div>
      <p className="mt-1.5 text-[13px] font-bold text-slate-700 dark:text-slate-200">
        {num(row.count)} بطاقة × {money(row.denomination)}
        {row.createdCount < row.count && `، أُنشئ منها ${num(row.createdCount)}`}
      </p>
      {row.note && <p className="mt-1 break-words text-[13px] text-slate-600 dark:text-slate-300">{row.note}</p>}
      <p className="mt-1 text-[12px] leading-6 text-slate-600 dark:text-slate-400">
        أُنشئت <bdi dir="ltr">{libyaMinute(row.createdAtMs)}</bdi>{row.createdBy === uid && " بحسابك"}، صالحة حتى <bdi dir="ltr">{libyaDay(row.expiresAtMs)}</bdi>
        {row.status === "generated" && `، سُجّل تنزيل ${row.downloadedParts.length} من ${row.parts} من ملفات الظهر`}
      </p>
      {row.status === "generated" && !actions.includes("confirm") && (
        <p className="mt-1 text-[12px] font-bold text-slate-700 dark:text-slate-200">نزّل كل ملفات الظهر ليظهر تأكيد الطباعة.</p>
      )}
      {note && <p className="mt-1 text-[13px] font-bold text-amber-800 dark:text-amber-300">{note}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {finishing && (
          <button type="button" disabled={busy} onClick={() => onOpen("activate")} className={primaryButton}>استكمال التفعيل</button>
        )}
        {actions.map((a) => (
          <button key={a} type="button" disabled={busy} onClick={buttons[a].onClick} className={buttons[a].className}>
            {a === "resume" && working && <Spinner />}
            {a === "resume" && working ? "جارٍ الاستكمال..." : buttons[a].label}
          </button>
        ))}
        <button type="button" onClick={onShowCards} className={`${plainButton} sm:ms-auto`}>عرض البطاقات</button>
      </div>
    </li>
  );
}

/** Erases the PINs for good, so the person says first that every back file is there and opens. */
function ConfirmPrintedDialog({
  title, failedParts, finishing, busy, onConfirm, onClose,
}: {
  title: React.ReactNode;
  failedParts: number[];
  /** The confirmation was made already, but the erasing stopped half way. */
  finishing: boolean;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [checked, setChecked] = useState(false);
  // As it was when opened: the row may change while the call runs.
  const [resuming] = useState(finishing);
  return (
    <ConfirmDialog
      title={resuming ? "استكمال حذف الرموز؟" : "تأكيد الطباعة؟"}
      subtitle={title}
      confirmLabel={resuming ? "استكمال الحذف" : "تأكيد الطباعة"}
      busyLabel="جارٍ حذف الرموز..."
      danger
      ready={resuming || checked}
      busy={busy}
      onConfirm={onConfirm}
      onClose={onClose}
    >
      <Note tone="rose">سيُحذف الرمز السري نهائياً ولا يمكن إعادة الطباعة.</Note>
      {!resuming && (
        <p className="text-[13px] leading-6 text-slate-700 dark:text-slate-200">ولن يمكن بعد التأكيد تنزيل ملفات الوجه وطبقة الكشط أيضاً.</p>
      )}
      {!resuming && failedParts.length > 0 && (
        <Note>قد لا تكون ملفات الظهر وصلت إليك للأجزاء: {failedParts.join("، ")}. نزّلها من جديد قبل التأكيد.</Note>
      )}
      {resuming ? (
        <p className="text-sm leading-7 text-slate-700 dark:text-slate-200">تأكدت الطباعة من قبل، لكن الحذف انقطع. أكمله ليمكن تفعيل الدفعة.</p>
      ) : (
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-bold leading-6 text-slate-900 dark:text-white">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} disabled={busy} className="h-5 w-5 shrink-0 accent-brand-600" />
          تأكدت من وجود كل ملفات الظهر لدي وأنها تفتح
        </label>
      )}
    </ConfirmDialog>
  );
}
