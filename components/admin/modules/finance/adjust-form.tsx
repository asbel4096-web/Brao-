"use client";

import { useRef, useState } from "react";
import { Minus, Plus, Send } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { walletAdjust } from "@/lib/wallet/admin-callables";
import {
  type KeptKey,
  adjustAttemptKey,
  adjustKeyAfter,
  adjustMessage,
  adjustSignature,
  parseAdjustAmount,
  reasonError,
} from "@/lib/wallet/admin-finance";

/**
 * Manual balance adjust through walletAdjust (money staff, recent sign-in, never one's own wallet).
 * Integer amounts only, reason 3–300 characters. The idempotency key is kept while the inputs are
 * unchanged after a failure (a lost reply is not posted twice) and cleared on success or any edit,
 * the same rule as the app panel. At or above the second-approval threshold the server answers
 * awaiting_second; that shows «بانتظار موافقة ثانية» and no balance.
 */
export function AdjustForm({
  initialUid = "",
  lockUid = false,
  onDone,
  report,
}: {
  initialUid?: string;
  lockUid?: boolean;
  onDone?: () => void;
  report: (e: unknown) => void;
}) {
  const toast = useToast();
  const [uid, setUid] = useState(initialUid);
  const [direction, setDirection] = useState<"credit" | "debit">("credit");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const kept = useRef<KeptKey | null>(null);

  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    kept.current = adjustKeyAfter(kept.current, "edit");
    set(v);
  };

  const handleSubmit = async () => {
    if (busy) return;
    const target = uid.trim();
    if (!target) {
      toast.warning("اكتب معرّف المستخدم");
      return;
    }
    const n = parseAdjustAmount(amount);
    if (n === null) {
      toast.warning("المبلغ عدد صحيح من 1 إلى 100000");
      return;
    }
    const rErr = reasonError(reason);
    if (rErr) {
      toast.warning(rErr);
      return;
    }
    const signed = direction === "credit" ? n : -n;
    const r = reason.trim();
    kept.current = adjustAttemptKey(kept.current, adjustSignature(target, signed, r));
    setBusy(true);
    try {
      const res = await walletAdjust({ uid: target, amount: signed, reason: r, idempotencyKey: kept.current.key });
      kept.current = adjustKeyAfter(kept.current, "success");
      toast.success(adjustMessage(res));
      setAmount("");
      setReason("");
      onDone?.();
    } catch (e) {
      kept.current = adjustKeyAfter(kept.current, "failure");
      report(e);
    } finally {
      setBusy(false);
    }
  };

  const input =
    "mt-1.5 w-full rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-400 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900";

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div>
        <label className="block text-xs font-black text-slate-700 dark:text-slate-300">معرّف المستخدم</label>
        <input
          value={uid}
          onChange={(e) => edit(setUid)(e.target.value)}
          disabled={busy || lockUid}
          dir="ltr"
          placeholder="uid"
          className={`${input} font-mono text-xs`}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        {(["credit", "debit"] as const).map((d) => {
          const active = direction === d;
          const Icon = d === "credit" ? Plus : Minus;
          return (
            <button
              key={d}
              type="button"
              onClick={() => edit(setDirection)(d)}
              disabled={busy}
              aria-pressed={active}
              className={`inline-flex items-center justify-center gap-1.5 rounded-2xl py-2 text-xs font-black transition ${
                active
                  ? d === "credit"
                    ? "bg-emerald-600 text-white"
                    : "bg-rose-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              <Icon size={13} />
              {d === "credit" ? "إضافة رصيد" : "خصم رصيد"}
            </button>
          );
        })}
      </div>

      <div>
        <label className="block text-xs font-black text-slate-700 dark:text-slate-300">المبلغ (د.ل، عدد صحيح)</label>
        <input
          inputMode="numeric"
          value={amount}
          onChange={(e) => edit(setAmount)(e.target.value)}
          disabled={busy}
          dir="ltr"
          placeholder="100"
          className={`${input} text-base font-black tabular-nums`}
        />
      </div>

      <div>
        <label className="block text-xs font-black text-slate-700 dark:text-slate-300">السبب</label>
        <textarea
          rows={2}
          maxLength={300}
          value={reason}
          onChange={(e) => edit(setReason)(e.target.value)}
          disabled={busy}
          placeholder="مثلاً: تصحيح خطأ في شحنة سابقة"
          className={`${input} resize-none`}
        />
        <p className="mt-1 text-end text-[10px] text-slate-400">{reason.trim().length}/300</p>
      </div>

      <button
        type="button"
        onClick={handleSubmit}
        disabled={busy || !amount || !reason.trim() || !uid.trim()}
        className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-brand-600 px-4 text-xs font-black text-white shadow-sm transition hover:bg-brand-700 active:scale-95 disabled:opacity-60"
      >
        {busy ? (
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
        ) : (
          <Send size={12} />
        )}
        تنفيذ التعديل
      </button>
    </div>
  );
}
