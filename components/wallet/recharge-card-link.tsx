import Link from "next/link";
import { ChevronLeft, CreditCard } from "lucide-react";

/** «شحن ببطاقة»: opens /wallet/recharge. Show it only while useRechargeStatus says "on". */
export function RechargeCardLink({ onClick }: { onClick?: () => void }) {
  return (
    <Link
      href="/wallet/recharge"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-right transition hover:border-brand-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-500/60"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-action-50 text-action-600 dark:bg-action-500/15 dark:text-action-300">
        <CreditCard size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-black text-slate-900 dark:text-white">شحن ببطاقة</span>
        <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">أدخل رمز البطاقة المكوّن من 16 رقماً</span>
      </span>
      <ChevronLeft size={16} className="shrink-0 text-slate-400" />
    </Link>
  );
}
