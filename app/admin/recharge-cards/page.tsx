"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, WalletCards } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { FinanceGate } from "@/components/admin/modules/finance/finance-gate";
import { useFinanceError } from "@/components/admin/modules/finance/use-finance-error";
import { Batches } from "@/components/admin/modules/recharge/batches";
import { CardsTable } from "@/components/admin/modules/recharge/cards-table";
import { RechargeTotals } from "@/components/admin/modules/recharge/summary";
import { RechargeSwitchCard } from "@/components/admin/modules/recharge/switch-card";
import { LoadError } from "@/components/admin/modules/recharge/ui";
import { rechargeBatchCreate, rechargeCardsSummary, type RechargeCardFilters } from "@/lib/wallet/recharge-callables";
import { createBatchMaker, NO_FILTERS, type RechargeSummary } from "@/lib/wallet/recharge-admin";

/**
 * بطاقات الشحن (2026-12-27): totals, cards and batches of the prepaid wallet cards. Money staff only;
 * the callables (functions/src/rechargeCards) check the role and the recent sign-in themselves.
 * No PIN is ever shown, logged, stored or placed in an address here.
 */
export default function AdminRechargeCardsPage() {
  const uid = useAuth().user?.uid;
  return <FinanceGate>{uid && <Dashboard key={uid} uid={uid} />}</FinanceGate>;
}

type Tab = "cards" | "batches";
const TABS: { tab: Tab; label: string }[] = [
  { tab: "cards", label: "البطاقات" },
  { tab: "batches", label: "الدفعات" },
];

/** sessionStorage, read only when used: where storage is blocked, naming it already throws. */
const tabStorage = {
  getItem: (key: string) => window.sessionStorage.getItem(key),
  setItem: (key: string, value: string) => window.sessionStorage.setItem(key, value),
  removeItem: (key: string) => window.sessionStorage.removeItem(key),
};

function Dashboard({ uid }: { uid: string }) {
  const { report, dialog } = useFinanceError();
  const [maker] = useState(() => createBatchMaker({ uid, storage: tabStorage, create: rechargeBatchCreate }));
  // An unfinished creation, from before a new sign-in, is continued in «الدفعات».
  const [tab, setTab] = useState<Tab>(() => (maker.pending() ? "batches" : "cards"));
  const [filters, setFilters] = useState<RechargeCardFilters>(NO_FILTERS);
  /** Kept here, so that it outlives the dialog and the tab. */
  const [failedBacks, setFailedBacks] = useState<ReadonlySet<string>>(new Set());
  const markBack = (batchId: string, part: number, arrived: boolean) =>
    setFailedBacks((old) => {
      const next = new Set(old);
      if (arrived) next.delete(`${batchId} ${part}`);
      else next.add(`${batchId} ${part}`);
      return next;
    });
  /** Changes when «تحديث» is pressed: the open tab loads again. */
  const [round, setRound] = useState(0);
  const [listBusy, setListBusy] = useState(false);
  const [summary, setSummary] = useState<{ status: "loading" | "failed" | "ok"; data: RechargeSummary | null }>({ status: "loading", data: null });

  const turn = useRef(0);
  const loadSummary = useCallback(() => {
    const mine = ++turn.current;
    setSummary((s) => ({ status: "loading", data: s.data })); // the old totals stay until the new ones arrive
    rechargeCardsSummary({}).then(
      (data) => {
        if (mine === turn.current) setSummary({ status: "ok", data });
      },
      (e) => {
        if (mine !== turn.current) return;
        setSummary({ status: "failed", data: null });
        report(e);
      },
    );
  }, [report]);
  useEffect(() => loadSummary(), [loadSummary, round]);
  const refreshing = summary.status === "loading" || listBusy;

  return (
    <div className="space-y-4" dir="rtl">
      <header className="flex items-center gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300">
          <WalletCards size={20} strokeWidth={2.2} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-black text-slate-900 dark:text-white sm:text-xl">بطاقات الشحن</h1>
          <p className="mt-0.5 text-[13px] text-slate-600 dark:text-slate-300">إنشاء البطاقات المطبوعة وتفعيلها ومتابعتها</p>
        </div>
        <button
          type="button"
          onClick={() => setRound((n) => n + 1)}
          disabled={refreshing}
          aria-busy={refreshing}
          aria-label="تحديث"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <RefreshCw size={15} aria-hidden className={refreshing ? "animate-spin" : undefined} />
        </button>
      </header>

      <RechargeSwitchCard report={report} />

      {summary.status === "failed" ? (
        <LoadError text="تعذّر تحميل الإجماليات" onRetry={loadSummary} />
      ) : (
        <RechargeTotals summary={summary.data} />
      )}

      <div role="group" aria-label="القسم" className="flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.tab}
            type="button"
            aria-pressed={tab === t.tab}
            onClick={() => setTab(t.tab)}
            className={`min-h-[40px] rounded-full px-5 text-[13px] font-black transition ${
              tab === t.tab
                ? "bg-brand-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "cards" ? (
        <CardsTable round={round} onBusy={setListBusy} filters={filters} onFilters={setFilters} onChanged={loadSummary} report={report} />
      ) : (
        <Batches
          round={round}
          onBusy={setListBusy}
          failedBacks={failedBacks}
          onBack={markBack}
          maker={maker}
          onShowCards={(batchId) => {
            setFilters({ ...NO_FILTERS, batchId });
            setTab("cards");
          }}
          onChanged={loadSummary}
          report={report}
        />
      )}
      {dialog}
    </div>
  );
}
