"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, Check, Loader2, Phone, Search, User } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useP2pLimits } from "@/hooks/wallet/use-p2p-limits";
import { usePublicNames } from "@/hooks/wallet/use-public-names";
import { findWalletRecipient, transferBalance, type WalletRecipientCard } from "@/lib/wallet/user-callables";
import { isValidLibyanPhone, recipientPhoneVariants } from "@/lib/wallet/transfer";
import {
  attemptKey,
  attemptSignature,
  keyAfter,
  lookupErrorMessage,
  NO_RECIPIENT,
  P2P_OFF,
  transferAmountError,
  walletErrorMessage,
  type KeptKey,
  type P2pLimits,
} from "@/lib/wallet/user-wallet";
import { WalletField, WalletLoadError, WalletSheetFrame, walletInputClass, walletPrimaryButtonClass } from "./wallet-sheet-frame";

/**
 * Wallet Task 12 (Q4): «تحويل» to another user, with limits.
 *  1. Phone + amount (+ note) → the recipient is looked up with findWalletRecipient (the site's
 *     existing lookup: verified Auth phone first, then a unique profile phone).
 *  2. Confirm: the recipient's public name, the amount and the configured P2P limits
 *     (config/wallet.p2p). P2P off → «التحويل متوقف مؤقتاً» and no confirm.
 *  3. transferBalance({toUid, amount, note, idempotencyKey}) → the result.
 *
 * Idempotency: one key per confirm, reused by every retry of it; after a failure it is also kept for
 * the next confirm while the recipient and amount are unchanged (a lost reply never moves money
 * twice); cleared on success. Same rule as the app (R62).
 */
interface Props {
  open: boolean;
  onClose: () => void;
  currentBalance: number;
  onSuccess?: () => void;
}

type Step = "form" | "confirm" | "success";

let keptTransferKey: KeptKey | null = null;

export function TransferSheet({ open, onClose, currentBalance, onSuccess }: Props) {
  const { user } = useAuth();
  const { limits, loading: limitsLoading, failed: limitsFailed, retry: retryLimits } = useP2pLimits();
  // Confirm needs the real config: never assume the defaults after a failed read.
  const limitsReady = !limitsLoading && !limitsFailed;

  const [step, setStep] = useState<Step>("form");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [recipient, setRecipient] = useState<WalletRecipientCard | null>(null);
  const [looking, setLooking] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const names = usePublicNames([recipient?.uid]);
  const recipientName = (recipient && (names[recipient.uid] || recipient.name)) || "مستخدم";

  useEffect(() => {
    if (!open) return;
    setStep("form");
    setRecipient(null);
    setError(null);
  }, [open]);

  const reset = () => {
    setStep("form");
    setPhone("");
    setAmount("");
    setNote("");
    setRecipient(null);
    setError(null);
  };

  const close = () => {
    if (sending || looking) return;
    if (step === "success") reset();
    onClose();
  };

  const next = async () => {
    setError(null);
    if (!isValidLibyanPhone(phone)) return setError("رقم هاتف غير صحيح (مثال: 0912345678)");
    const amountError = transferAmountError(amount, currentBalance, limits);
    if (amountError) return setError(amountError);
    const phones = recipientPhoneVariants(phone);
    setLooking(true);
    try {
      const card = await findWalletRecipient({ phones });
      if (!card?.uid) return setError(NO_RECIPIENT);
      if (card.uid === user?.uid) return setError("لا يمكنك التحويل إلى نفسك");
      setRecipient(card);
      setStep("confirm");
    } catch (e) {
      setError(lookupErrorMessage(e));
    } finally {
      setLooking(false);
    }
  };

  const confirm = async () => {
    if (!recipient || !limitsReady || !limits.enabled) return;
    const value = Number(amount.trim());
    const kept = attemptKey(keptTransferKey, attemptSignature(recipient.uid, value));
    keptTransferKey = kept;
    setSending(true);
    setError(null);
    try {
      await transferBalance({
        toUid: recipient.uid,
        amount: value,
        ...(note.trim() ? { note: note.trim() } : {}),
        idempotencyKey: kept.key,
      });
      keptTransferKey = keyAfter(keptTransferKey, "success");
      setStep("success");
      onSuccess?.();
    } catch (e) {
      keptTransferKey = keyAfter(keptTransferKey, "failure");
      setError(walletErrorMessage(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <WalletSheetFrame
      open={open}
      title={step === "success" ? "تم التحويل" : "تحويل"}
      onClose={close}
      busy={sending || looking}
      onBack={step === "confirm" ? () => { setError(null); setStep("form"); } : undefined}
    >
      {step === "form" && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-brand-50 px-4 py-3 text-center dark:bg-brand-500/10">
            <p className="text-[11px] text-brand-600 dark:text-brand-300">رصيدك المتاح</p>
            <p className="text-xl font-black tabular-nums text-brand-700 dark:text-brand-200">
              {currentBalance.toLocaleString("en-US")} د.ل
            </p>
          </div>
          {limitsFailed && <WalletLoadError text="تعذّر تحميل حدود التحويل" onRetry={retryLimits} />}
          {limitsReady && !limits.enabled && <OffNotice />}
          <WalletField label="رقم هاتف المستلم">
            <input
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => { setError(null); setPhone(e.target.value); }}
              disabled={looking}
              placeholder="0912345678"
              className={`${walletInputClass} text-center tracking-wider`}
            />
          </WalletField>
          <WalletField label="المبلغ (د.ل)" hint={limitsReady ? `حتى ${limits.maxAmountPerTransfer} د.ل للتحويل الواحد` : undefined}>
            <input
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={amount}
              onChange={(e) => { setError(null); setAmount(e.target.value); }}
              disabled={looking}
              placeholder="0"
              className={`${walletInputClass} text-center text-2xl tabular-nums`}
            />
          </WalletField>
          <WalletField label="ملاحظة (اختياري)">
            <input
              type="text"
              maxLength={140}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={looking}
              placeholder="سبب التحويل..."
              className={walletInputClass}
            />
          </WalletField>
          <ErrorLine error={error} />
          <button
            type="button"
            onClick={next}
            disabled={looking || !limitsReady || !limits.enabled || !phone || !amount}
            className={walletPrimaryButtonClass}
          >
            {looking ? <Loader2 size={15} className="animate-spin" /> : <Search size={14} />}
            متابعة
          </button>
        </div>
      )}

      {step === "confirm" && recipient && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-gradient-to-br from-[#071133] to-[#1c389c] p-6 text-center text-white">
            <p className="text-[12px] text-white/70">المبلغ المحوَّل</p>
            <p className="mt-1 text-4xl font-black tabular-nums">
              {Number(amount.trim()).toLocaleString("en-US")} <span className="text-lg">د.ل</span>
            </p>
          </div>
          <div className="space-y-2 rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
            <Row icon={User} label="المستلم" value={recipientName} />
            {recipient.maskedPhone && <Row icon={Phone} label="الرقم" value={recipient.maskedPhone} ltr />}
            {note.trim() && <Row icon={User} label="ملاحظة" value={note.trim()} />}
          </div>
          {limitsFailed ? (
            <WalletLoadError text="تعذّر تحميل حدود التحويل" onRetry={retryLimits} />
          ) : (
            limitsReady && <LimitsLine limits={limits} />
          )}
          {limitsReady && !limits.enabled && <OffNotice />}
          <div className="rounded-2xl bg-amber-50 p-3 text-[11px] leading-5 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
            تأكّد من اسم المستلم. لا يمكن التراجع عن التحويل بعد تنفيذه.
          </div>
          <ErrorLine error={error} />
          <motion.button
            type="button"
            onClick={confirm}
            disabled={sending || !limitsReady || !limits.enabled}
            whileTap={{ scale: 0.97 }}
            className={walletPrimaryButtonClass}
          >
            {sending ? (
              <>
                <Loader2 size={15} className="animate-spin" /> جارٍ التحويل...
              </>
            ) : (
              <>
                <Check size={15} /> {error ? "إعادة المحاولة" : "تأكيد التحويل"}
              </>
            )}
          </motion.button>
        </div>
      )}

      {step === "success" && (
        <div className="py-4 text-center">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", damping: 12 }}
            className="mx-auto mb-4 grid h-20 w-20 place-items-center rounded-full bg-emerald-100 dark:bg-emerald-500/15"
          >
            <Check size={40} className="text-emerald-600 dark:text-emerald-300" strokeWidth={3} />
          </motion.div>
          <h3 className="text-lg font-black text-slate-900 dark:text-white">تم التحويل بنجاح</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            أرسلت <span className="font-black text-emerald-600 dark:text-emerald-300">{Number(amount.trim()).toLocaleString("en-US")} د.ل</span>{" "}
            إلى <span className="font-black text-slate-900 dark:text-white">{recipientName}</span>
          </p>
          <button type="button" onClick={close} className={`${walletPrimaryButtonClass} mt-6`}>
            تم
          </button>
        </div>
      )}
    </WalletSheetFrame>
  );
}

function OffNotice() {
  return (
    <p className="flex items-center gap-2 rounded-xl bg-amber-50 p-2.5 text-[12px] font-black text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
      <AlertTriangle size={14} /> {P2P_OFF}
    </p>
  );
}

function LimitsLine({ limits }: { limits: P2pLimits }) {
  return (
    <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
      الحد اليومي للتحويل: {limits.maxPerDay} تحويلات بقيمة {limits.maxAmountPerDay.toLocaleString("en-US")} د.ل · حتى{" "}
      {limits.maxAmountPerTransfer.toLocaleString("en-US")} د.ل للتحويل الواحد
    </p>
  );
}

function ErrorLine({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-xl bg-rose-50 p-2.5 text-[12px] font-bold text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
      {error}
    </p>
  );
}

function Row({ icon: Icon, label, value, ltr }: { icon: typeof User; label: string; value: string; ltr?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400">
        <Icon size={12} />
        {label}
      </span>
      <span className="truncate text-[13px] font-black text-slate-900 dark:text-white" dir={ltr ? "ltr" : undefined}>
        {value}
      </span>
    </div>
  );
}
