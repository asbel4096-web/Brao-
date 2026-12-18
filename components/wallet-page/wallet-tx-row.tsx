"use client";

import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  Crown,
  Gift,
  Lock,
  Rocket,
  ShieldCheck,
  Sparkles,
  Unlock,
  Wallet as WalletIcon,
  type LucideIcon,
} from "lucide-react";
import { counterpartText, describeTx } from "@/lib/wallet/user-wallet";

/**
 * Wallet Task 12: one walletTransactions entry, shared by «آخر العمليات» (/wallet) and
 * /wallet/transactions.
 *  - Label from kind / legacy type (never a raw type).
 *  - A transfer shows «إلى/من {public name}» (publicProfiles; «مستخدم» without one). Its ledger
 *    reason holds the counterpart uid, so it is never shown (R23/R24).
 *  - The sign comes from the stored amount.
 */
type Tone = "emerald" | "rose" | "brand" | "amber" | "action" | "slate" | "pink";

const TONE_CHIP: Record<Tone, string> = {
  emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
  rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
  brand: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300",
  amber: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
  action: "bg-action-50 text-action-600 dark:bg-action-500/15 dark:text-action-300",
  slate: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  pink: "bg-pink-50 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300",
};

const ICON_BY_KEY: Record<string, { icon: LucideIcon; tone: Tone }> = {
  topup: { icon: WalletIcon, tone: "emerald" },
  credit: { icon: WalletIcon, tone: "emerald" },
  transfer_out: { icon: ArrowUpRight, tone: "rose" },
  transfer_in: { icon: ArrowDownLeft, tone: "emerald" },
  verification: { icon: ShieldCheck, tone: "brand" },
  featured_listing: { icon: Sparkles, tone: "brand" },
  boost: { icon: Rocket, tone: "action" },
  friday_promo: { icon: Crown, tone: "amber" },
  referral: { icon: Gift, tone: "pink" },
  referral_reward: { icon: Gift, tone: "pink" },
  referral_bonus: { icon: Gift, tone: "pink" },
  refund: { icon: ArrowDownLeft, tone: "brand" },
  adjust: { icon: Award, tone: "amber" },
  admin_adjust: { icon: Award, tone: "amber" },
  hold: { icon: Lock, tone: "slate" },
  release: { icon: Unlock, tone: "slate" },
};

function iconFor(tx: Record<string, unknown>, isTransfer: boolean, amount: number) {
  if (isTransfer) return ICON_BY_KEY[amount < 0 ? "transfer_out" : "transfer_in"];
  const kind = typeof tx.kind === "string" ? tx.kind : "";
  const type = typeof tx.type === "string" ? tx.type : "";
  return (
    (kind !== "purchase" && ICON_BY_KEY[kind]) ||
    ICON_BY_KEY[type] || { icon: amount < 0 ? ArrowUpRight : WalletIcon, tone: (amount < 0 ? "slate" : "emerald") as Tone }
  );
}

export function WalletTxRow({
  tx,
  names,
  variant = "list",
}: {
  tx: Record<string, unknown> & { id: string };
  /** Public names by uid (usePublicNames). */
  names: Record<string, string | null>;
  /** "compact" for the /wallet preview, "list" for /wallet/transactions. */
  variant?: "compact" | "list";
}) {
  const v = describeTx(tx);
  const { icon: Icon, tone } = iconFor(tx, v.isTransfer, v.amount);
  const sub = v.isTransfer ? counterpartText(v, v.counterpartUid ? names[v.counterpartUid] : null) : v.detail;
  const created = tx.createdAt as { toMillis?: () => number } | null | undefined;
  const date = created?.toMillis?.()
    ? new Date(created.toMillis()).toLocaleDateString("ar-LY", {
        year: variant === "list" ? "numeric" : undefined,
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
  const balanceAfter = typeof tx.balanceAfter === "number" ? tx.balanceAfter : null;

  return (
    <div
      className={
        variant === "list"
          ? "flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
          : "flex items-center gap-3 py-3"
      }
    >
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${TONE_CHIP[tone]}`}>
        <Icon size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-black text-slate-900 dark:text-white">{v.label}</p>
        {sub && <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{sub}</p>}
        {date && <p className="mt-0.5 text-[10px] text-slate-400">{date}</p>}
      </div>
      <div className="shrink-0 text-end">
        <p
          dir="ltr"
          className={`text-sm font-black tabular-nums ${
            v.amount > 0
              ? "text-emerald-600 dark:text-emerald-400"
              : v.amount < 0
              ? "text-rose-600 dark:text-rose-400"
              : "text-slate-500"
          }`}
        >
          {v.signedAmount}
          <span className="ms-0.5 text-[10px] font-bold text-slate-400"> د.ل</span>
        </p>
        {variant === "list" && balanceAfter !== null && (
          <p className="mt-0.5 text-[9px] text-slate-400">الرصيد: {balanceAfter.toLocaleString("en-US")}</p>
        )}
      </div>
    </div>
  );
}
