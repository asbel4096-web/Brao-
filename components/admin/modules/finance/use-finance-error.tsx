"use client";

import { useCallback, useState } from "react";
import { signOut } from "firebase/auth";
import { LogOut, ShieldAlert } from "lucide-react";
import { auth } from "@/lib/firebase";
import { useToast } from "@/contexts/ToastContext";
import { AdminDialog } from "@/components/admin/ui/admin-dialog";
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
  const [busy, setBusy] = useState(false);

  const handleSignOut = async () => {
    setBusy(true);
    const back = window.location.pathname + window.location.search;
    try {
      await signOut(auth);
    } finally {
      // Back to this page after signing in, to continue what was refused. A full load, not the router:
      // GuestGate also sends a signed-out person to /login, but without the query (the report's filters).
      window.location.replace(`/login?redirect=${encodeURIComponent(back)}`);
    }
  };

  return (
    <AdminDialog title="تسجيل الدخول من جديد" onClose={onClose} busy={busy} alert>
      <p className="flex items-center gap-3 text-sm font-bold leading-7 text-slate-800 dark:text-slate-100">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-300">
          <ShieldAlert size={20} aria-hidden />
        </span>
        {RECENT_LOGIN_MESSAGE}
      </p>
      <div className="mt-4 flex justify-end gap-2">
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
          <LogOut size={13} aria-hidden />
          تسجيل الخروج
        </button>
      </div>
    </AdminDialog>
  );
}
