"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { LogOut, ShieldAlert } from "lucide-react";
import { auth } from "@/lib/firebase";
import { useToast } from "@/contexts/ToastContext";
import { RECENT_LOGIN_MESSAGE, financeErrorOf } from "@/lib/wallet/admin-finance";

/**
 * Shows a callable error: the recent-login refusal opens a dialog with a sign-out button
 * (Q6: money actions need a fresh sign-in); any other error is an Arabic toast.
 * Render `dialog` once in the page.
 */
export function useFinanceError() {
  const toast = useToast();
  const [needsLogin, setNeedsLogin] = useState(false);

  const report = useCallback(
    (e: unknown) => {
      const fe = financeErrorOf(e);
      if (fe.needsRecentLogin) setNeedsLogin(true);
      else toast.error(fe.message);
    },
    [toast]
  );

  const dialog = needsLogin ? <RecentLoginDialog onClose={() => setNeedsLogin(false)} /> : null;
  return { report, dialog };
}

function RecentLoginDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOut(auth);
    } finally {
      router.replace("/login");
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm" onClick={busy ? undefined : onClose} />
      <div
        role="alertdialog"
        aria-modal="true"
        className="fixed inset-x-4 top-1/2 z-50 mx-auto max-w-sm -translate-y-1/2 rounded-3xl border border-slate-200 bg-white p-5 text-center shadow-2xl dark:border-slate-800 dark:bg-slate-950"
      >
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-300">
          <ShieldAlert size={22} />
        </div>
        <p className="text-sm font-black text-slate-900 dark:text-white">{RECENT_LOGIN_MESSAGE}</p>
        <div className="mt-4 flex justify-center gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-10 rounded-2xl border border-slate-200 px-4 text-xs font-black text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            لاحقاً
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={busy}
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-slate-900 px-4 text-xs font-black text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-slate-900"
          >
            <LogOut size={13} />
            تسجيل الخروج
          </button>
        </div>
      </div>
    </>
  );
}
