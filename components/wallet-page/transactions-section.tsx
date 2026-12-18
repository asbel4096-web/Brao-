"use client";

import { useEffect, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { motion } from "framer-motion";
import { ChevronLeft, Wallet as WalletIcon } from "lucide-react";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { usePublicNames } from "@/hooks/wallet/use-public-names";
import { describeTx } from "@/lib/wallet/user-wallet";
import { WalletLoadError } from "@/components/wallet/wallet-sheet-frame";
import { WalletTxRow } from "./wallet-tx-row";

/**
 * قسم آخر العمليات - يعرض آخر 5 معاملات (WalletTxRow: التسمية من kind/type، التحويل باسم الطرف
 * الآخر العام لا بمعرّفه، والإشارة من المبلغ — Wallet Task 12).
 */

interface Props {
  onViewAll?: () => void;
}

// Inline hook (self-contained لتجنّب dependency على hook خارجي)
function useRecentTransactions(count: number = 5) {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  // Wallet Task 12: a failed read says so (with a retry) instead of «لا توجد عمليات بعد».
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setFailed(false);
    if (!user?.uid) {
      setTransactions([]);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, "walletTransactions"),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(count)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        setTransactions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))
        );
        setLoading(false);
      },
      () => {
        setFailed(true);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [user?.uid, count, attempt]);

  const retry = () => {
    setLoading(true);
    setAttempt((n) => n + 1);
  };

  return { transactions, loading, failed, retry };
}

export function TransactionsSection({ onViewAll }: Props) {
  const { transactions, loading, failed, retry } = useRecentTransactions(5);
  const names = usePublicNames(transactions.map((t) => describeTx(t).counterpartUid));

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.2 }}
      className="rounded-[24px] bg-white p-4 shadow-sm ring-1 ring-slate-100 dark:bg-slate-900 dark:ring-slate-800"
      dir="rtl"
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-black text-slate-900 dark:text-white">
          آخر العمليات
        </h2>
        {transactions.length > 0 && (
          <button
            type="button"
            onClick={onViewAll}
            className="
              inline-flex items-center gap-0.5 text-[12px] font-black
              text-brand-600 hover:text-brand-700 dark:text-brand-300
            "
          >
            عرض الكل
            <ChevronLeft size={12} />
          </button>
        )}
      </div>

      {failed ? (
        <WalletLoadError text="تعذّر تحميل العمليات" onRetry={retry} />
      ) : loading ? (
        <div className="space-y-2">
          {[...Array(3)].map((_, i) => (
            <div
              key={i}
              className="h-14 animate-pulse rounded-2xl bg-slate-50 dark:bg-slate-800/60"
            />
          ))}
        </div>
      ) : transactions.length === 0 ? (
        <div className="rounded-2xl bg-slate-50 p-8 text-center dark:bg-slate-800/40">
          <WalletIcon size={28} className="mx-auto mb-2 text-slate-300" />
          <p className="text-[12px] font-bold text-slate-500">
            لا توجد عمليات بعد
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {transactions.map((tx) => (
            <WalletTxRow key={tx.id} tx={tx} names={names} variant="compact" />
          ))}
        </div>
      )}

      {/* See all bottom button */}
      {transactions.length >= 5 && (
        <button
          type="button"
          onClick={onViewAll}
          className="
            mt-3 inline-flex w-full items-center justify-center gap-1
            rounded-2xl border border-slate-200 bg-slate-50 py-2.5
            text-[12px] font-black text-slate-600 transition
            hover:bg-slate-100
          "
        >
          عرض جميع العمليات
          <ChevronLeft size={12} />
        </button>
      )}
    </motion.section>
  );
}
