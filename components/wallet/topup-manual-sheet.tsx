"use client";

import { useState } from "react";
import { Copy, Loader2, Send } from "lucide-react";
import { auth } from "@/lib/firebase";
import { useToast } from "@/contexts/ToastContext";
import {
  attemptKey,
  attemptSignature,
  cleanSenderRef,
  keyAfter,
  parseTopupAmount,
  senderRefError,
  topupRequestBody,
  type KeptKey,
  type UserTopupMethod,
} from "@/lib/wallet/user-wallet";
import { WalletField, walletInputClass, walletPrimaryButtonClass } from "./wallet-sheet-frame";

/**
 * Wallet Task 12: the manual top-up form for one method (shown inside TopupMethodsSheet).
 * The user transfers to the method's account outside the site, then sends the amount and a
 * sender reference here. POST /api/wallet/topup/request (a proxy to requestTopup). Money staff
 * approve it later, so success says «تم إرسال طلبك وسيُراجع» and never shows a balance.
 *
 * Idempotency key: kept after a failure while method, amount and reference are unchanged (a lost
 * reply never makes a second request), cleared on success or on any edit. It lives at module level
 * so closing and reopening the sheet keeps it too.
 */
let keptTopupKey: KeptKey | null = null;

export function TopupManualForm({
  method,
  minTopup,
  maxTopup,
  onBusy,
  onSent,
}: {
  method: UserTopupMethod;
  minTopup: number;
  maxTopup: number;
  onBusy: (busy: boolean) => void;
  onSent: () => void;
}) {
  const toast = useToast();
  const [amount, setAmount] = useState("");
  const [senderRef, setSenderRef] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const edit = (set: (v: string) => void) => (v: string) => {
    keptTopupKey = keyAfter(keptTopupKey, "edit");
    setError(null);
    set(v);
  };

  const copyAccount = async () => {
    try {
      await navigator.clipboard.writeText(method.account);
      toast.success("تم النسخ");
    } catch {
      toast.error("تعذّر النسخ، انسخه يدوياً");
    }
  };

  const submit = async () => {
    const parsed = parseTopupAmount(amount, minTopup, maxTopup);
    if ("error" in parsed) return setError(parsed.error);
    const refError = senderRefError(senderRef);
    if (refError) return setError(refError);

    const sig = attemptSignature(method.id, parsed.amount, cleanSenderRef(senderRef));
    const kept = attemptKey(keptTopupKey, sig);
    keptTopupKey = kept;
    setSubmitting(true);
    onBusy(true);
    setError(null);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch("/api/wallet/topup/request", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken || ""}` },
        body: JSON.stringify(topupRequestBody(method.id, parsed.amount, senderRef, kept.key)),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        keptTopupKey = keyAfter(keptTopupKey, "failure");
        setError(typeof data?.error === "string" && data.error ? data.error : "تعذّر إرسال الطلب، حاول مجدداً");
        return;
      }
      keptTopupKey = keyAfter(keptTopupKey, "success");
      onSent();
    } catch {
      keptTopupKey = keyAfter(keptTopupKey, "failure");
      setError("تعذّر الاتصال. أعد المحاولة.");
    } finally {
      setSubmitting(false);
      onBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* The receiving account */}
      <div className="rounded-2xl bg-gradient-to-br from-[#071133] to-[#1c389c] p-4 text-white">
        <p className="text-[11px] font-bold text-white/60">حوّل المبلغ إلى</p>
        <div className="mt-1 flex items-center justify-between gap-3">
          <p dir="ltr" className="min-w-0 break-all text-start font-mono text-lg font-black tracking-wide">
            {method.account}
          </p>
          <button
            type="button"
            onClick={copyAccount}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white/15 px-3 py-2 text-[12px] font-black ring-1 ring-white/20 transition hover:bg-white/25"
          >
            <Copy size={13} /> نسخ
          </button>
        </div>
        {method.instructions && <p className="mt-2 text-[11px] leading-5 text-white/75">{method.instructions}</p>}
      </div>

      <WalletField label="المبلغ (د.ل)" hint={`من ${minTopup} إلى ${maxTopup} د.ل، عدد صحيح`}>
        <input
          type="text"
          inputMode="numeric"
          dir="ltr"
          value={amount}
          onChange={(e) => edit(setAmount)(e.target.value)}
          disabled={submitting}
          placeholder={`${minTopup} - ${maxTopup}`}
          className={`${walletInputClass} text-center text-xl tabular-nums`}
        />
      </WalletField>

      <WalletField label="مرجع التحويل" hint="رقم العملية أو اسم المحوِّل كما يظهر في الإيصال (3–64 حرفاً)">
        <input
          type="text"
          maxLength={80}
          value={senderRef}
          onChange={(e) => edit(setSenderRef)(e.target.value)}
          disabled={submitting}
          placeholder="مثال: 552013 أو محمد علي"
          className={walletInputClass}
        />
      </WalletField>

      {error && (
        <p role="alert" className="rounded-xl bg-rose-50 p-2.5 text-[12px] font-bold text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </p>
      )}

      <button type="button" onClick={submit} disabled={submitting || !amount || !senderRef} className={walletPrimaryButtonClass}>
        {submitting ? (
          <>
            <Loader2 size={15} className="animate-spin" /> جارٍ الإرسال...
          </>
        ) : (
          <>
            <Send size={14} /> {error ? "إعادة المحاولة" : "إرسال الطلب"}
          </>
        )}
      </button>
      <p className="text-center text-[10px] text-slate-500 dark:text-slate-400">
        لا يُضاف الرصيد إلا بعد مراجعة الإدارة للطلب.
      </p>
    </div>
  );
}
