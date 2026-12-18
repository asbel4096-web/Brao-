"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Coins, Plus, Minus, Wallet as WalletIcon } from "lucide-react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useUserWalletForAdmin } from "@/hooks/wallet/use-wallet";
import {
  formatBC,
  formatBCSigned,
  isCreditType,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/wallet/types";
import { FinanceGate } from "@/components/admin/modules/finance/finance-gate";
import { useFinanceError } from "@/components/admin/modules/finance/use-finance-error";
import { AdjustForm } from "@/components/admin/modules/finance/adjust-form";

/**
 * صفحة تفاصيل محفظة مستخدم.
 *
 * تعرض:
 *  - بطاقة الرصيد الحالي
 *  - نموذج تعديل الرصيد (walletAdjust، Task 10b) بمعرّف المستخدم مثبّتاً
 *  - قائمة كل المعاملات (realtime)
 */

interface UserDoc {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  balance?: number;
}

export default function AdminUserWalletPage() {
  return (
    <FinanceGate>
      <UserWallet />
    </FinanceGate>
  );
}

function UserWallet() {
  const params = useParams<{ uid: string }>();
  const uid = params?.uid;
  const { report, dialog } = useFinanceError();
  const { transactions, loading: loadingTx } = useUserWalletForAdmin(uid || null);
  const [user, setUser] = useState<UserDoc | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);

  useEffect(() => {
    if (!uid) return;
    const unsub = onSnapshot(
      doc(db, "users", uid),
      (snap) => {
        if (snap.exists()) {
          setUser({ id: snap.id, ...(snap.data() as any) } as UserDoc);
        }
        setLoadingUser(false);
      },
      () => setLoadingUser(false)
    );
    return () => unsub();
  }, [uid]);

  if (loadingUser) {
    return (
      <div className="space-y-3">
        <div className="h-12 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900" />
        <div className="h-32 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm font-black text-slate-700">المستخدم غير موجود</p>
        <Link
          href="/admin/wallet"
          className="mt-3 inline-flex items-center gap-1 text-xs font-black text-brand-700 hover:underline"
        >
          العودة <ArrowRight size={14} />
        </Link>
      </div>
    );
  }

  const balance = user.balance || 0;

  return (
    <div className="space-y-4">
      <Link
        href="/admin/wallet"
        className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-brand-700 dark:text-slate-400"
      >
        <ArrowRight size={12} />
        العودة للقائمة
      </Link>

      {/* User info */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-base font-black text-white">
            {(user.name || user.email || "?").charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-black text-slate-900 dark:text-white">
              {user.name || user.email || user.id}
            </h1>
            {user.email && (
              <p className="truncate text-[12px] text-slate-500 dark:text-slate-400" dir="ltr">
                {user.email}
              </p>
            )}
            <p className="mt-0.5 truncate font-mono text-[9px] text-slate-400" dir="ltr">
              {user.id}
            </p>
          </div>
        </div>
      </div>

      {/* Balance card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-blue-600 to-indigo-700 p-5 shadow-xl">
        <div className="absolute -right-4 -top-4 opacity-20">
          <Coins size={120} className="text-white" />
        </div>
        <p className="text-[11px] font-bold text-blue-100">الرصيد الحالي</p>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-4xl font-black tabular-nums text-white">
            {balance.toLocaleString("ar-LY")}
          </span>
          <span className="text-sm font-black text-blue-200">BC</span>
        </div>

      </div>

      {/* Adjust (walletAdjust) */}
      <section>
        <h2 className="mb-3 text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
          تعديل الرصيد
        </h2>
        <AdjustForm initialUid={user.id} lockUid report={report} />
      </section>

      {/* Transactions */}
      <section>
        <h2 className="mb-3 text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
          سجلّ المعاملات
        </h2>
        {loadingTx ? (
          <div className="space-y-2">
            {[...Array(3)].map((_, i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900"
              />
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
            <WalletIcon
              size={36}
              className="mx-auto mb-2 text-slate-300 dark:text-slate-600"
            />
            <p className="text-sm font-black text-slate-700 dark:text-slate-200">
              لا توجد معاملات بعد
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {transactions.map((tx) => {
              const credit = isCreditType(tx.type, tx.amount);
              const date = tx.createdAt?.toMillis?.()
                ? new Date(tx.createdAt.toMillis()).toLocaleString("ar-LY", {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "";
              return (
                <div
                  key={tx.id}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                      credit
                        ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300"
                        : "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-300"
                    }`}
                  >
                    {credit ? <Plus size={16} /> : <Minus size={16} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-black text-slate-900 dark:text-white">
                      {tx.reason || TRANSACTION_TYPE_LABELS[tx.type]}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                      <span>{TRANSACTION_TYPE_LABELS[tx.type]}</span>
                      <span>·</span>
                      <span>{date}</span>
                      {tx.createdByEmail && (
                        <>
                          <span>·</span>
                          <span dir="ltr">{tx.createdByEmail}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-end">
                    <p
                      className={`text-sm font-black tabular-nums ${
                        credit
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {formatBCSigned(tx.amount)}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      → {formatBC(tx.balanceAfter)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {dialog}
    </div>
  );
}
