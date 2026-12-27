"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ChevronLeft, Clock, CreditCard, Landmark, XCircle } from "lucide-react";
import { useRechargeStatus } from "@/hooks/wallet/use-recharge-status";
import type { RechargeStatus } from "@/lib/wallet/recharge";
import { useMyTopupRequests } from "@/hooks/wallet/use-topup-requests";
import { walletGetTopupMethods } from "@/lib/wallet/user-callables";
import {
  parseTopupOptions,
  topupRejectReason,
  TOPUP_UNAVAILABLE,
  userTopupStatus,
  type TopupOptions,
  type UserTopupMethod,
} from "@/lib/wallet/user-wallet";
import { formatBC } from "@/lib/wallet/types";
import type { TopupRequest } from "@/lib/wallet/topup";
import { RechargeCardLink } from "./recharge-card-link";
import { WalletLoadError, WalletSheetFrame } from "./wallet-sheet-frame";
import { TopupManualForm } from "./topup-manual-sheet";

/**
 * Wallet Task 12 (Q1/Q2): «شحن الرصيد».
 *  - The methods come from walletGetTopupMethods (set in the control center). None → «الشحن غير متاح حالياً».
 *    Card methods are hidden while cards.enabled is false (always, in this plan).
 *  - Choosing a method opens the manual form (TopupManualForm): its account with «نسخ», an amount,
 *    the sender reference. The request is reviewed by money staff; no balance is shown here.
 *  - «شحن ببطاقة» comes first while recharge cards are on, even with no other method.
 *  - Below: the user's own requests (pending and awaiting_second both read «قيد المراجعة»).
 */
interface Props {
  open: boolean;
  onClose: () => void;
}

type Load = { state: "loading" } | { state: "failed" } | { state: "ok"; options: TopupOptions };

/** How long an empty list waits for the answer about cards before it says "unavailable"; a later "on" still adds them. */
const CARDS_WAIT_MS = 3000;

export function TopupMethodsSheet({ open, onClose }: Props) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [method, setMethod] = useState<UserTopupMethod | null>(null);
  const [sent, setSent] = useState(false);

  const fetchMethods = useCallback(() => {
    setLoad({ state: "loading" });
    walletGetTopupMethods({})
      .then((resp) => setLoad({ state: "ok", options: parseTopupOptions(resp) }))
      .catch(() => setLoad({ state: "failed" }));
  }, []);

  useEffect(() => {
    if (!open) return;
    setMethod(null);
    setSent(false);
    fetchMethods();
  }, [open, fetchMethods]);

  const [busy, setBusy] = useState(false);
  const cards = useRechargeStatus(open);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (!open) return;
    setWaited(false);
    const timer = setTimeout(() => setWaited(true), CARDS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [open]);
  const title = sent ? "تم الإرسال" : method ? method.label : "شحن الرصيد";

  return (
    <WalletSheetFrame
      open={open}
      title={title}
      onClose={onClose}
      busy={busy}
      onBack={method && !sent ? () => setMethod(null) : undefined}
    >
      {sent ? (
        <SentView onDone={onClose} onMore={() => { setSent(false); setMethod(null); }} />
      ) : method && load.state === "ok" ? (
        <TopupManualForm
          method={method}
          minTopup={load.options.minTopup}
          maxTopup={load.options.maxTopup}
          onBusy={setBusy}
          onSent={() => setSent(true)}
        />
      ) : (
        <div className="space-y-4">
          {cards === "on" && <RechargeCardLink onClick={onClose} />}
          <MethodsList load={load} cards={cards ?? (waited ? "unknown" : null)} onRetry={fetchMethods} onPick={setMethod} />
          <MyRequests />
        </div>
      )}
    </WalletSheetFrame>
  );
}

function MethodsList({
  load,
  cards,
  onRetry,
  onPick,
}: {
  load: Load;
  /** While "on", «شحن ببطاقة» is shown above. Null while waiting for the answer: an empty list is not yet "unavailable". */
  cards: RechargeStatus | null;
  onRetry: () => void;
  onPick: (m: UserTopupMethod) => void;
}) {
  if (load.state === "loading" || (load.state === "ok" && load.options.methods.length === 0 && cards === null)) {
    return (
      <div className="space-y-2">
        {[0, 1].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/60" />
        ))}
      </div>
    );
  }
  if (load.state === "failed") {
    return <WalletLoadError text="تعذّر تحميل طرق الشحن" onRetry={onRetry} />;
  }
  const { methods } = load.options;
  if (methods.length === 0) {
    if (cards === "on") return null;
    return (
      <div className="rounded-2xl bg-slate-50 p-8 text-center dark:bg-slate-900">
        <CreditCard size={32} className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
        <p className="text-sm font-black text-slate-700 dark:text-white">{TOPUP_UNAVAILABLE}</p>
      </div>
    );
  }
  return (
    <div>
      <p className="mb-2 text-xs font-black text-slate-700 dark:text-slate-300">اختر طريقة الدفع</p>
      <div className="space-y-2">
        {methods.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onPick(m)}
            className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-right transition hover:border-brand-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-500/60"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
              <Landmark size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-black text-slate-900 dark:text-white">{m.label}</span>
              {m.instructions && (
                <span className="mt-0.5 block truncate text-[11px] text-slate-500 dark:text-slate-400">{m.instructions}</span>
              )}
            </span>
            <ChevronLeft size={16} className="shrink-0 text-slate-400" />
          </button>
        ))}
      </div>
    </div>
  );
}

function SentView({ onDone, onMore }: { onDone: () => void; onMore: () => void }) {
  return (
    <div className="py-6 text-center">
      <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-emerald-100 dark:bg-emerald-500/15">
        <CheckCircle2 size={32} className="text-emerald-600 dark:text-emerald-300" />
      </div>
      <p className="text-base font-black text-slate-900 dark:text-white">تم إرسال طلبك وسيُراجع</p>
      <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">يُضاف الرصيد بعد موافقة الإدارة على الطلب.</p>
      <div className="mt-6 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onMore}
          className="rounded-2xl border border-slate-200 py-3 text-sm font-black text-slate-700 dark:border-slate-700 dark:text-slate-200"
        >
          طلب آخر
        </button>
        <button type="button" onClick={onDone} className="rounded-2xl bg-brand-600 py-3 text-sm font-black text-white">
          تم
        </button>
      </div>
    </div>
  );
}

function MyRequests() {
  const { requests, loading, failed, retry } = useMyTopupRequests();
  if (failed) {
    return (
      <div>
        <p className="mb-2 text-xs font-black text-slate-700 dark:text-slate-300">طلباتي</p>
        <WalletLoadError text="تعذّر تحميل طلباتك" onRetry={retry} />
      </div>
    );
  }
  if (loading || requests.length === 0) return null;
  return (
    <div>
      <p className="mb-2 text-xs font-black text-slate-700 dark:text-slate-300">طلباتي</p>
      <div className="space-y-2">
        {requests.map((r) => (
          <RequestRow key={r.id} req={r} />
        ))}
      </div>
    </div>
  );
}

const TONE: Record<string, { chip: string; icon: string }> = {
  amber: {
    chip: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    icon: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
  },
  emerald: {
    chip: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    icon: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  rose: {
    chip: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
    icon: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
  },
};

function RequestRow({ req }: { req: TopupRequest }) {
  const status = userTopupStatus(req.status);
  const reason = topupRejectReason(req);
  const tone = TONE[status.tone];
  const Icon = req.status === "approved" ? CheckCircle2 : req.status === "rejected" ? XCircle : Clock;
  const date = req.createdAt?.toMillis?.()
    ? new Date(req.createdAt.toMillis()).toLocaleDateString("ar-LY", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone.icon}`}>
          <Icon size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-sm font-black tabular-nums text-slate-900 dark:text-white">{formatBC(Number(req.amount) || 0)}</p>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${tone.chip}`}>{status.label}</span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
            {req.methodLabel || req.paymentMethodLabel || ""}
            {date ? ` · ${date}` : ""}
          </p>
        </div>
      </div>
      {reason && (
        <p className="mt-2 rounded-xl bg-rose-50 p-2 text-[11px] leading-5 text-rose-700 dark:bg-rose-500/10 dark:text-rose-200">
          <span className="font-black">سبب الرفض: </span>
          {reason}
        </p>
      )}
    </div>
  );
}
