"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { ArrowRight, ArrowDownLeft, ArrowUpRight, Wallet as WalletIcon, Loader2 } from "lucide-react";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { usePublicNames } from "@/hooks/wallet/use-public-names";
import { describeTx } from "@/lib/wallet/user-wallet";
import { WalletTxRow } from "@/components/wallet-page/wallet-tx-row";
import { WalletLoadError } from "@/components/wallet/wallet-sheet-frame";

/**
 * /wallet/transactions — سجلّ المعاملات الكامل.
 *
 *  - بطاقة ملخّص (إجمالي الوارد/الصادر للفترة المعروضة).
 *  - فلاتر: الكل / وارد / صادر / التحويلات.
 *  - Wallet Task 12: كل صف عبر WalletTxRow (التسمية من kind/type، التحويل باسم الطرف الآخر العام من
 *    publicProfiles ولا يُعرض معرّفه أبداً، والإشارة من المبلغ).
 */

const arNum = (v: number) => Math.abs(v).toLocaleString("en-US");

type Filter = "all" | "in" | "out" | "transfers";

export default function TransactionsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [txns, setTxns] = useState<any[] | null>(null);
  // Wallet Task 12: a failed read says so (with a retry) instead of «لا توجد معاملات».
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    if (!authLoading && !user) router.replace("/login?redirect=/wallet/transactions");
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!user?.uid) return;
    setFailed(false);
    const q = query(
      collection(db, "walletTransactions"),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(200)
    );
    const unsub = onSnapshot(
      q,
      (snap) => setTxns(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))),
      () => setFailed(true)
    );
    return () => unsub();
  }, [user?.uid, attempt]);

  const totals = useMemo(() => {
    const list = txns || [];
    let income = 0;
    let spent = 0;
    for (const t of list) {
      const a = Number(t.amount) || 0;
      if (a >= 0) income += a;
      else spent += Math.abs(a);
    }
    return { income, spent };
  }, [txns]);

  const filtered = useMemo(() => {
    const list = txns || [];
    if (filter === "in") return list.filter((t) => (Number(t.amount) || 0) >= 0);
    if (filter === "out") return list.filter((t) => (Number(t.amount) || 0) < 0);
    if (filter === "transfers") return list.filter((t) => describeTx(t).isTransfer);
    return list;
  }, [txns, filter]);

  const names = usePublicNames((txns || []).map((t) => describeTx(t).counterpartUid));

  if (failed) {
    return (
      <section className="container pb-28 pt-6" dir="rtl">
        <div className="mx-auto max-w-2xl">
          <WalletLoadError
            text="تعذّر تحميل المعاملات"
            onRetry={() => {
              setTxns(null);
              setAttempt((n) => n + 1);
            }}
          />
        </div>
      </section>
    );
  }

  if (authLoading || txns === null) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 size={28} className="animate-spin text-brand-500" />
      </div>
    );
  }

  return (
    <section className="container pb-28 pt-3 sm:pt-5" dir="rtl">
      <div className="mx-auto max-w-2xl">
        {/* رأس */}
        <div className="mb-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="رجوع"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowRight size={20} />
          </button>
          <h1 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl">
            سجلّ المعاملات
          </h1>
        </div>

        {/* بطاقة الملخّص */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#071133] via-[#0a1d55] to-[#1c389c] p-5 text-white shadow-blue">
          <div className="pointer-events-none absolute -left-8 -top-10 h-36 w-36 rounded-full bg-emerald-400/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-10 -right-6 h-36 w-36 rounded-full bg-action-500/20 blur-3xl" />
          <div className="relative grid grid-cols-2 gap-3">
            <SummaryTile
              icon={<ArrowDownLeft size={16} />}
              label="إجمالي الوارد"
              value={arNum(totals.income)}
              tint="text-emerald-300"
            />
            <SummaryTile
              icon={<ArrowUpRight size={16} />}
              label="إجمالي الصادر"
              value={arNum(totals.spent)}
              tint="text-action-300"
            />
          </div>
        </div>

        {/* فلاتر */}
        <div className="mt-4 flex gap-2">
          {([
            ["all", "الكل"],
            ["in", "وارد"],
            ["out", "صادر"],
            ["transfers", "التحويلات"],
          ] as [Filter, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full px-4 py-1.5 text-xs font-black transition ${
                filter === key
                  ? "bg-brand-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* القائمة */}
        <div className="mt-4 space-y-2">
          {filtered.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
              <WalletIcon size={36} className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-black text-slate-700 dark:text-white">
                لا توجد معاملات
              </p>
              <p className="mt-1 text-xs text-slate-400">
                ستظهر هنا كل عمليات الشحن والترقية والتحويل.
              </p>
            </div>
          ) : (
            filtered.map((t) => <WalletTxRow key={t.id} tx={t} names={names} />)
          )}
        </div>

        {txns.length >= 200 && (
          <p className="mt-4 text-center text-[11px] text-slate-400">
            يتم عرض آخر 200 عملية.
          </p>
        )}
      </div>
    </section>
  );
}

function SummaryTile({
  icon,
  label,
  value,
  tint,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  tint: string;
}) {
  return (
    <div className="rounded-2xl bg-white/10 p-3 backdrop-blur">
      <div className={`mb-1 flex items-center gap-1 ${tint}`}>
        {icon}
        <span className="text-[11px] font-bold text-white/60">{label}</span>
      </div>
      <div className="text-xl font-black tabular-nums">
        {value} <span className="text-xs font-bold text-white/50">د.ل</span>
      </div>
    </div>
  );
}
