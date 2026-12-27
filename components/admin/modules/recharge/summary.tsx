"use client";

import type { RechargeBucket, RechargeCardStatus } from "@/lib/wallet/recharge-callables";
import { statusLabel } from "@/lib/wallet/recharge";
import { CARD_STATUSES, DENOMINATIONS, money, num, type RechargeSummary } from "@/lib/wallet/recharge-admin";
import { cardClass } from "./ui";

const ACCENTS: Record<"generated" | RechargeCardStatus, string> = {
  generated: "bg-brand-500",
  inactive: "bg-slate-400",
  unused: "bg-emerald-500",
  redeemed: "bg-indigo-500",
  disabled: "bg-rose-500",
  expired: "bg-amber-500",
};
const STATES = ["generated", ...CARD_STATUSES] as const;
const stateLabel = (s: (typeof STATES)[number]): string => (s === "generated" ? "كل البطاقات" : statusLabel(s));

/** «بطاقات الشحن» totals: how many cards are in each state and their value, then the same by denomination. */
export function RechargeTotals({ summary }: { summary: RechargeSummary | null }) {
  if (!summary) {
    return (
      <div role="status" aria-label="جارٍ تحميل الإجماليات" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {STATES.map((s) => (
          <div key={s} className="h-[92px] animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900" />
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {STATES.map((s) => (
          <div key={s} className={`${cardClass} p-3.5`}>
            <dt className="flex items-center gap-1.5 text-xs font-black text-slate-600 dark:text-slate-300">
              <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${ACCENTS[s]}`} />
              {stateLabel(s)}
            </dt>
            <dd className="mt-1 text-xl font-black tabular-nums text-slate-900 dark:text-white">{num(summary.total[s].count)}</dd>
            <dd className="text-[12px] font-bold tabular-nums text-slate-600 dark:text-slate-300">{money(summary.total[s].value)}</dd>
          </div>
        ))}
      </dl>
      <details className={cardClass}>
        <summary className="cursor-pointer rounded-2xl px-4 py-3 text-[13px] font-black text-slate-800 dark:text-slate-100">
          الإجماليات حسب القيمة
        </summary>
        <div className="overflow-x-auto px-2 pb-2">
          <DenominationTable summary={summary} className="min-w-[640px] text-[13px] text-slate-800 dark:text-slate-100" />
        </div>
      </details>
    </div>
  );
}

/** One row per denomination that has cards, and the total. Also printed in the report. */
export function DenominationTable({
  summary,
  states = STATES,
  className = "",
}: {
  summary: RechargeSummary;
  states?: readonly (typeof STATES)[number][];
  className?: string;
}) {
  const shown = DENOMINATIONS.filter((d) => summary.byDenomination[d]?.generated.count > 0);
  const cells = (b: RechargeBucket) =>
    states.map((s) => (
      <td key={s} className="px-2 py-1.5">
        {num(b[s].count)}
        <span className="block text-[0.85em] opacity-75">{money(b[s].value)}</span>
      </td>
    ));
  return (
    <table className={`w-full border-collapse text-right tabular-nums ${className}`}>
      <thead>
        <tr className="border-b border-slate-400/60">
          <th scope="col" className="px-2 py-2 font-black">القيمة</th>
          {states.map((s) => (
            <th key={s} scope="col" className="px-2 py-2 font-black">{stateLabel(s)}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {shown.map((d) => (
          <tr key={d} className="border-b border-slate-400/30">
            <th scope="row" className="whitespace-nowrap px-2 py-1.5 font-black">{money(d)}</th>
            {cells(summary.byDenomination[d])}
          </tr>
        ))}
        <tr className="font-black">
          <th scope="row" className="px-2 py-1.5">الإجمالي</th>
          {cells(summary.total)}
        </tr>
      </tbody>
    </table>
  );
}
