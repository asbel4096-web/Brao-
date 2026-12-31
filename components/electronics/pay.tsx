"use client";

/** Charges the wallet for a service. On the website only: the app sells nothing. */
import { useRef, useState } from "react";
import { Loader2, Wallet } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { TopupMethodsSheet } from "@/components/wallet/topup-methods-sheet";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAllFeatureFlags } from "@/hooks/features/use-feature-flag";
import type { Doc } from "@/lib/electronics/core";
import type { PurchaseService } from "@/lib/electronics/deals";
import { purchase, type Bought } from "@/lib/electronics/deals-client";
import { formatBC } from "@/lib/wallet/types";
import { attemptKey, attemptSignature, keyAfter, type KeptKey } from "@/lib/wallet/user-wallet";

/** Kept outside the page: leaving it and coming back after a lost answer must not charge twice. */
let kept: KeptKey | null = null;

/** `onRefused`: it may be the price that changed, so the page reads it again. */
export function usePurchase(onRefused: () => void) {
  const { user } = useAuth();
  const toast = useToast(), confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  /** Null when it was not bought. `price` null uses one of the plan's free uses. */
  const buy = async (service: PurchaseService, data: Doc, price: number | null, title: string, note: string): Promise<Bought | null> => {
    if (!user || locked.current) return null;
    locked.current = true;
    try {
      const cost = price === null ? "تُستخدم واحدة من حصة اشتراكك، ولا يُخصم من رصيدك." : `سيُخصم ${formatBC(price)} من رصيدك.`;
      if (!(await confirm({ title, message: `${cost} ${note}`, confirmLabel: "تأكيد" }))) return null;
      setBusy(true);
      const order = { ...data, ...(price === null ? { usePlan: true } : { price }) };
      kept = attemptKey(kept, attemptSignature("electronics", user.uid, service, JSON.stringify(order)));
      const r = await purchase(service, order, kept.key);
      kept = keyAfter(kept, r.ok ? "success" : "failure");
      if (r.ok) return r.bought;
      toast.error(r.message);
      onRefused();
    } catch {
      kept = keyAfter(kept, "failure");
      toast.error("تعذّر الاتصال. أعد المحاولة، ولن يُخصم المبلغ مرتين.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
    return null;
  };
  return { busy, buy };
}

export const useBalance = () => Number((useAuth().profile as { balance?: unknown } | null)?.balance) || 0;

/** The price, the balance and the ways to pay. `left`: free uses of the plan. */
export function PayBox({ price, left = 0, busy, disabled, label, onPay }: {
  price: number; left?: number; busy: boolean; disabled?: boolean; label: string; onPay: (price: number | null) => void;
}) {
  const balance = useBalance();
  const { flags } = useAllFeatureFlags();
  const [topup, setTopup] = useState(false);
  const walletOn = flags.get("wallet")?.enabled === true;
  return (
    <div className="space-y-3">
      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between"><dt className="text-slate-500 dark:text-slate-400">السعر</dt><dd className="font-black">{price ? formatBC(price) : "بلا مقابل"}</dd></div>
        <div className="flex justify-between"><dt className="text-slate-500 dark:text-slate-400">رصيدك</dt><dd className="font-black">{formatBC(balance)}</dd></div>
      </dl>
      {left > 0 && (
        <button type="button" className="btn-action w-full" disabled={busy || disabled} onClick={() => onPay(null)}>
          {busy ? <Loader2 className="animate-spin" size={18} /> : `مجاناً من اشتراكك (بقي ${left})`}
        </button>
      )}
      {price > 0 && !walletOn ? <p className="text-sm font-bold text-slate-600 dark:text-slate-300">المحفظة غير متاحة حالياً</p>
        : balance < price ? (
          <>
            <p className="text-sm font-bold text-rose-600">الرصيد غير كافٍ</p>
            <button type="button" onClick={() => setTopup(true)} className="btn-primary w-full"><Wallet size={17} /> شحن الرصيد</button>
          </>
        ) : (
          <button type="button" className={left > 0 ? "btn-secondary w-full" : "btn-action w-full"} disabled={busy || disabled} onClick={() => onPay(price)}>
            {busy && left <= 0 ? <Loader2 className="animate-spin" size={18} /> : label}
          </button>
        )}
      <TopupMethodsSheet open={topup} onClose={() => setTopup(false)} />
    </div>
  );
}
