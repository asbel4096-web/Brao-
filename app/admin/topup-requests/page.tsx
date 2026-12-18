"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { collection, limit, onSnapshot, query, where } from "firebase/firestore";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  Phone,
  RefreshCw,
  Send,
  X,
  XCircle,
} from "lucide-react";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/components/confirm-dialog";
import { useAdminTopupRequests } from "@/hooks/wallet/use-topup-requests";
import type { TopupRequest } from "@/lib/wallet/topup";
import { formatBC } from "@/lib/wallet/types";
import { approveTopup, rejectTopup } from "@/lib/wallet/admin-callables";
import { approveMessage, reasonError, sortTopupsNewestFirst, topupRow } from "@/lib/wallet/admin-finance";
import { FinanceGate } from "@/components/admin/modules/finance/finance-gate";
import { useFinanceError } from "@/components/admin/modules/finance/use-finance-error";
import { AwaitingBadge } from "@/components/admin/modules/finance/awaiting-badge";

/**
 * طلبات الشحن (Wallet Task 10b, 2026-12-18).
 *
 * «المفتوحة»: pending + awaiting_second, read directly from Firestore (the rules let money staff
 * read topupRequests). Approve / reject go through the approveTopup / rejectTopup callables
 * (money staff, recent sign-in, never one's own request). At or above the second-approval
 * threshold the first approval moves the request to awaiting_second: it shows
 * «بانتظار موافقة ثانية» and never a new balance; the first approver gets no second button.
 * «السجل»: the latest approved / rejected requests, read-only.
 * New docs carry methodLabel + senderRef; old docs keep paymentMethodLabel / contactNumber / note.
 */

const OPEN_LIMIT = 100;

export default function AdminTopupRequestsPage() {
  return (
    <FinanceGate>
      <TopupRequests />
    </FinanceGate>
  );
}

function useOpenTopupRequests() {
  const [requests, setRequests] = useState<TopupRequest[]>([]);
  const [loading, setLoading] = useState(true);
  // A denied or failed read is shown as an error with retry, never as «no open requests».
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setLoading(true);
    setFailed(false);
    // One equality-set filter, no orderBy: no composite index needed; sorted on the client.
    const q = query(
      collection(db, "topupRequests"),
      where("status", "in", ["pending", "awaiting_second"]),
      limit(OPEN_LIMIT)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setRequests(sortTopupsNewestFirst(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as TopupRequest[]));
        setLoading(false);
      },
      (err) => {
        // eslint-disable-next-line no-console
        console.warn("[admin-topups] error:", err?.code);
        setFailed(true);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [attempt]);

  return { requests, loading, failed, retry: () => setAttempt((n) => n + 1) };
}

function TopupRequests() {
  const { user } = useAuth();
  const myUid = user?.uid ?? null;
  const { report, dialog } = useFinanceError();
  const [tab, setTab] = useState<"open" | "history">("open");
  const open = useOpenTopupRequests();
  const history = useAdminTopupRequests("all");
  const [rejecting, setRejecting] = useState<TopupRequest | null>(null);

  const closed = useMemo(
    () => history.requests.filter((r) => r.status === "approved" || r.status === "rejected"),
    [history.requests]
  );
  const awaiting = open.requests.filter((r) => r.status === "awaiting_second").length;
  const list = tab === "open" ? open.requests : closed;
  const loading = tab === "open" ? open.loading : history.loading;
  const failed = tab === "open" ? open.failed : history.failed;
  const retry = tab === "open" ? open.retry : history.retry;

  return (
    <div className="space-y-4" dir="rtl">
      <header className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
          <CreditCard size={20} strokeWidth={2.2} />
        </div>
        <div>
          <h1 className="text-lg font-black text-slate-900 dark:text-white sm:text-xl">طلبات الشحن</h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
            {open.failed || open.loading
              ? "…"
              : `${open.requests.length - awaiting} قيد المراجعة · ${awaiting} بانتظار موافقة ثانية`}
          </p>
        </div>
      </header>

      <div className="flex gap-1.5">
        {(
          [
            { key: "open", label: "المفتوحة", Icon: Clock },
            { key: "history", label: "السجل", Icon: History },
          ] as const
        ).map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-black transition ${
              tab === key
                ? "bg-indigo-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            <Icon size={12} />
            {label}
          </button>
        ))}
      </div>

      {tab === "open" && open.requests.length >= OPEN_LIMIT && (
        <p className="rounded-xl bg-amber-50 p-2 text-center text-[11px] font-bold text-amber-700 dark:bg-amber-900/20 dark:text-amber-300">
          يوجد أكثر من {OPEN_LIMIT} طلب؛ تظهر أحدث {OPEN_LIMIT}.
        </p>
      )}

      {loading ? (
        <div className="space-y-2">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900" />
          ))}
        </div>
      ) : failed ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900/40 dark:bg-rose-900/20">
          <p className="text-sm font-black text-rose-700 dark:text-rose-300">تعذّر تحميل الطلبات</p>
          <button
            type="button"
            onClick={retry}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-[11px] font-black text-rose-700 shadow-sm hover:bg-rose-100 dark:bg-slate-900 dark:text-rose-300"
          >
            <RefreshCw size={12} />
            إعادة المحاولة
          </button>
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <CreditCard size={36} className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-black text-slate-700 dark:text-slate-200">
            {tab === "open" ? "لا توجد طلبات مفتوحة" : "لا توجد طلبات سابقة"}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((r) => (
            <RequestCard key={r.id} req={r} myUid={myUid} report={report} onReject={() => setRejecting(r)} />
          ))}
        </div>
      )}

      {rejecting && <RejectDialog request={rejecting} report={report} onClose={() => setRejecting(null)} />}
      {dialog}
    </div>
  );
}

// ============================================================
// Request Card
// ============================================================
function RequestCard({
  req,
  myUid,
  report,
  onReject,
}: {
  req: TopupRequest;
  myUid: string | null;
  report: (e: unknown) => void;
  onReject: () => void;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const [approving, setApproving] = useState(false);
  const row = topupRow(req, myUid);
  const isOpen = row.canReject;

  const handleApprove = async () => {
    const ok = await confirm({
      title: row.awaitingSecond ? `موافقة ثانية على شحن ${formatBC(req.amount)}؟` : `الموافقة على شحن ${formatBC(req.amount)}؟`,
      message: `لحساب ${req.userName || req.userEmail || req.userId}. المبالغ الكبيرة تحتاج موافقة موظف ثانٍ.`,
      confirmLabel: row.approveLabel,
      tone: "info",
    });
    if (!ok) return;
    setApproving(true);
    try {
      const res = await approveTopup({ requestId: req.id });
      toast.success(approveMessage(res));
    } catch (e) {
      report(e);
    } finally {
      setApproving(false);
    }
  };

  const date = req.createdAt?.toMillis?.()
    ? new Date(req.createdAt.toMillis()).toLocaleString("ar-LY", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : "";

  const tone =
    req.status === "approved"
      ? { box: "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300", pill: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" }
      : req.status === "rejected"
      ? { box: "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-300", pill: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300" }
      : { box: "bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-300", pill: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300" };

  return (
    <article
      className={`rounded-2xl border bg-white p-4 dark:bg-slate-900 ${
        isOpen ? "border-amber-200 dark:border-amber-900/40" : "border-slate-200 dark:border-slate-800"
      }`}
    >
      <div className="flex items-start gap-3">
        <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${tone.box}`}>
          {req.status === "approved" ? <CheckCircle2 size={20} /> : req.status === "rejected" ? <XCircle size={20} /> : <Clock size={20} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <p className="text-xl font-black tabular-nums text-slate-900 dark:text-white">{formatBC(req.amount)}</p>
            {row.awaitingSecond ? (
              <AwaitingBadge />
            ) : (
              <span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${tone.pill}`}>{row.statusLabel}</span>
            )}
          </div>
          <Link
            href={`/admin/wallet/${req.userId}`}
            className="mt-0.5 inline-flex items-center gap-1 truncate text-[12px] font-black text-brand-700 hover:underline dark:text-brand-300"
          >
            {req.userName || req.userEmail || req.userId.slice(0, 10)}
            <ArrowUpRight size={11} />
          </Link>
          <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">{date}</p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
        <Field label="طريقة الدفع">
          <span className="text-[12px] font-black text-slate-700 dark:text-slate-200">{row.methodLabel}</span>
        </Field>
        {row.senderRef ? (
          <Field label="مرجع التحويل">
            <span className="font-mono text-[12px] font-black text-slate-700 dark:text-slate-200" dir="ltr">
              {row.senderRef}
            </span>
          </Field>
        ) : row.contactNumber ? (
          <Field label="رقم التواصل">
            <a
              href={`tel:${row.contactNumber}`}
              className="inline-flex items-center gap-1 font-mono text-[12px] font-black text-brand-700 hover:underline dark:text-brand-300"
              dir="ltr"
            >
              <Phone size={10} />
              {row.contactNumber}
            </a>
          </Field>
        ) : null}
      </div>

      {row.note && (
        <div className="mt-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
          <p className="text-[10px] font-black text-slate-400">ملاحظة المستخدم</p>
          <p className="mt-0.5 text-[12px] leading-5 text-slate-700 dark:text-slate-200">«{row.note}»</p>
        </div>
      )}

      {!isOpen && (row.reviewedByEmail || row.reviewNote) && (
        <p className="mt-2 text-[10px] text-slate-400 dark:text-slate-500">
          {row.reviewedByEmail && (
            <>
              روجعت بواسطة <span dir="ltr">{row.reviewedByEmail}</span>
            </>
          )}
          {row.reviewNote && (
            <span className="mt-1 block rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
              {req.status === "rejected" ? "السبب: " : "ملاحظة: "}
              {row.reviewNote}
            </span>
          )}
        </p>
      )}

      {isOpen && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onReject}
            disabled={approving}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-black text-rose-700 transition hover:bg-rose-100 active:scale-95 disabled:opacity-50 dark:bg-rose-900/20 dark:text-rose-300"
          >
            <XCircle size={14} />
            رفض
          </button>
          {row.canApprove ? (
            <button
              type="button"
              onClick={handleApprove}
              disabled={approving}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-black text-white shadow-sm transition hover:bg-emerald-700 active:scale-95 disabled:opacity-50"
            >
              {approving ? (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
              ) : (
                <Check size={14} />
              )}
              {row.approveLabel}
            </button>
          ) : (
            <p className="self-center text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
              وافقتَ عليه؛ يلزم موافقة موظف آخر
            </p>
          )}
        </div>
      )}
    </article>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-black text-slate-400">{label}</p>
      <div className="mt-0.5 truncate">{children}</div>
    </div>
  );
}

// ============================================================
// Reject Dialog
// ============================================================
function RejectDialog({
  request,
  report,
  onClose,
}: {
  request: TopupRequest;
  report: (e: unknown) => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async () => {
    const err = reasonError(reason);
    if (err) {
      toast.warning(err);
      return;
    }
    setBusy(true);
    try {
      await rejectTopup({ requestId: request.id, reason: reason.trim() });
      toast.success("تم رفض الطلب وإشعار المستخدم");
      onClose();
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm" onClick={busy ? undefined : onClose} />
      <div className="fixed inset-x-4 top-1/2 z-40 mx-auto max-w-md -translate-y-1/2 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-950">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">رفض طلب الشحن؟</h2>
            <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">
              {formatBC(request.amount)} · {request.userName || request.userEmail || request.userId}
            </p>
          </div>
          {!busy && (
            <button type="button" onClick={onClose} className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
              <X size={14} />
            </button>
          )}
        </div>
        <label className="block text-xs font-black text-slate-700 dark:text-slate-300">سبب الرفض (يُرسَل للمستخدم)</label>
        <textarea
          rows={3}
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={busy}
          placeholder="مثلاً: لم يصل التحويل، مرجع غير صحيح، ..."
          className="mt-1.5 w-full resize-none rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-rose-400 dark:border-slate-700 dark:bg-slate-900"
        />
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-10 rounded-2xl border border-slate-200 px-4 text-xs font-black text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            تراجع
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={busy || !reason.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-rose-600 px-4 text-xs font-black text-white shadow-sm transition hover:bg-rose-700 active:scale-95 disabled:opacity-60"
          >
            {busy ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
            ) : (
              <Send size={12} />
            )}
            تأكيد الرفض
          </button>
        </div>
      </div>
    </>
  );
}
